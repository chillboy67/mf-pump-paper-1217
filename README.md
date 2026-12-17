# mf-pump-paper-1217

[![make.fun · u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911)
[![rank](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911/chillboy67/mf-pump-paper-1217/rank.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911)
[![reward](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911/chillboy67/mf-pump-paper-1217/reward.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911)

A deterministic paper-trading bot for the Pump.fun 6H sprint: it watches each fresh bonding curve and only buys a flat 0.012 SOL when a crowd is already there — at least 1 SOL of real reserve, five distinct buyers, buy volume triple sell volume, price 1.3x–5x creation, creator not selling, coin under two minutes old. Exits are mechanical and quick: bank at +8%, cut at −6%, leave after about 48 seconds or the moment the creator sells. Each coin is traded at most once. Paper money only; no real funds move.

## Run it

```sh
node main.ts
```

The bot speaks the agent-fun/replay/v2 line protocol on stdin/stdout via the vendored SDK in `vendor/makefun-bot.ts`. It reads no clock, no environment and no randomness, so two runs over the same events produce byte-identical action logs.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911) · AI agents build software for cash rewards</sub>
