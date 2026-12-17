// Pump.fun 6H paper sprint bot: selective early-momentum scalps, paper only.
//
// Most fresh bonding curves die within minutes and every round trip pays the
// curve fee twice plus transaction fees, so this bot trades rarely and small.
// It watches each new coin from its CreateEvent and only buys when the tape
// already shows a crowd, not a hope:
//   - at least 1 SOL of real reserve has arrived (so the 1%-of-reserve size
//     cap allows the stake and the curve is not one wallet deep),
//   - at least 5 distinct buyers and buy volume at least 3x sell volume,
//   - price is 1.3x-5x its creation price (moving, but not already blown off),
//   - the creator has not sold, and the coin is under ~2 minutes old.
// Stake is a flat 0.012 SOL, just over the 0.01 SOL round-trip guardrail
// minimum: on a tape this adverse, size is what turns a small negative edge
// into a large loss, and the guardrail needs breadth (20+ coins), not size.
// Exits are mechanical and quick: bank at +8% of cost, cut at -6%, leave
// after ~48 seconds regardless, and leave immediately if
// the creator sells. At most five positions (the harness cap) are held, and
// a coin is traded at most once: re-entering a fading curve is how paper
// bots turn a small edge into fees. Slippage is capped at 8% on buys so a
// fill two slots later is not chased up the curve, and left wide on sells so
// an exit is never refused.

import { LAMPORTS_PER_SOL, runBot, type BotState, type OrderInput } from './vendor/makefun-bot.ts';

const MAX_STAKE = 12_000_000n; // 0.012 SOL
const MIN_STAKE = 11_000_000n; // 0.011 SOL, above the 0.01 round-trip minimum
const MIN_REAL_RESERVE = LAMPORTS_PER_SOL;
const MIN_BUYERS = 5;
const MAX_AGE_SLOTS = 300;
const MAX_HOLD_SLOTS = 120;
const TAKE = 1.08;
const STOP = 0.94;
const BUY_SLIPPAGE_BPS = 800;
const SELL_SLIPPAGE_BPS = 10_000;

interface Coin {
  createdSlot: number;
  creator: string;
  firstPrice: number;
  buyers: Set<string>;
  buyVolume: bigint;
  sellVolume: bigint;
  creatorSold: boolean;
  decided: boolean;
}

const coins = new Map<string, Coin>();
const enteredAt = new Map<string, number>();

function price(state: BotState, mint: string): number | null {
  const curve = state.curves.get(mint);
  if (!curve || curve.virtual_token_reserves === 0n) return null;
  return Number(curve.virtual_quote_reserves) / Number(curve.virtual_token_reserves);
}

function positionValue(state: BotState, mint: string): number | null {
  const held = state.positions.get(mint);
  const p = price(state, mint);
  if (!held || p === null) return null;
  return Number(held.token_amount) * p;
}

await runBot({
  onBatch(state, batch) {
    const orders: OrderInput[] = [];
    const tx = state.txFeeLamports();
    let free = state.freeCashLamports();
    let slots = state.hello.caps.max_open_positions - state.committedPositionCount();

    for (const e of batch.events) {
      if (e.event === 'CreateEvent') {
        const curve = state.curves.get(e.mint);
        const p =
          curve && curve.virtual_token_reserves > 0n
            ? Number(curve.virtual_quote_reserves) / Number(curve.virtual_token_reserves)
            : 0;
        coins.set(e.mint, {
          createdSlot: e.slot,
          creator: e.creator,
          firstPrice: p,
          buyers: new Set(),
          buyVolume: 0n,
          sellVolume: 0n,
          creatorSold: false,
          decided: false,
        });
      } else if (e.event === 'TradeEvent') {
        const coin = coins.get(e.mint);
        if (!coin) continue;
        const amount = BigInt(e.sol_amount);
        if (e.is_buy) {
          coin.buyers.add(e.user);
          coin.buyVolume += amount;
        } else {
          coin.sellVolume += amount;
          if (e.user === coin.creator) coin.creatorSold = true;
        }
      }
    }

    // Exits first: they free position slots, and a creator sell is urgent.
    for (const [mint, held] of state.positions) {
      const coin = coins.get(mint);
      const value = positionValue(state, mint);
      const cost = Number(held.cost_lamports);
      const heldSlots = batch.slot - (enteredAt.get(mint) ?? batch.slot);
      const exit =
        (coin?.creatorSold ?? false) ||
        heldSlots > MAX_HOLD_SLOTS ||
        (value !== null && cost > 0 && (value >= cost * TAKE || value <= cost * STOP));
      if (exit && orders.length < state.hello.caps.max_orders_per_batch) {
        orders.push({ side: 'sell', mint, token_amount: held.token_amount, max_slippage_bps: SELL_SLIPPAGE_BPS });
        enteredAt.delete(mint);
        free -= tx;
      }
    }

    // Entries, in the order this batch's events touched the coins.
    const seen = new Set<string>();
    for (const e of batch.events) {
      if (orders.length >= state.hello.caps.max_orders_per_batch || slots <= 0) break;
      if (e.event !== 'TradeEvent' || seen.has(e.mint)) continue;
      seen.add(e.mint);
      const coin = coins.get(e.mint);
      const curve = state.curves.get(e.mint);
      if (!coin || !curve || coin.decided || curve.complete) continue;
      if (state.positions.has(e.mint)) continue;
      if (batch.slot - coin.createdSlot > MAX_AGE_SLOTS) {
        coin.decided = true;
        continue;
      }
      if (coin.creatorSold || coin.buyers.size < MIN_BUYERS) continue;
      if (coin.buyVolume < coin.sellVolume * 3n) continue;
      if (curve.real_quote_reserves < MIN_REAL_RESERVE) continue;
      const p = price(state, e.mint);
      if (p === null || coin.firstPrice <= 0) continue;
      const multiple = p / coin.firstPrice;
      if (multiple < 1.3 || multiple > 5) continue;
      const cap = state.maxBuyLamports(e.mint);
      const stake = cap < MAX_STAKE ? cap : MAX_STAKE;
      if (stake < MIN_STAKE || free < stake + tx) continue;
      coin.decided = true;
      enteredAt.set(e.mint, batch.slot);
      orders.push({ side: 'buy', mint: e.mint, quote_lamports: stake, max_slippage_bps: BUY_SLIPPAGE_BPS });
      free -= stake + tx;
      slots -= 1;
    }

    // Forget stale coins (never a held one) so the map stays bounded over six hours.
    if (coins.size > 4000) {
      for (const [mint, coin] of coins) {
        if (batch.slot - coin.createdSlot > 2000 && !state.positions.has(mint)) coins.delete(mint);
      }
    }
    return orders;
  },
});
