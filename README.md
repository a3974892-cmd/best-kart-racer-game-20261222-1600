# Lantern Grand Prix

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/a3974892-cmd/best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/a3974892-cmd/best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Lantern Grand Prix** is an original arcade pseudo-3D kart racer built from scratch in vanilla HTML, CSS, and ES modules on Canvas 2D with synthesized WebAudio sound and music. Race against 7 named AI rivals across two atmospheric circuits with drift boosts, slipstreaming, shortcut paths, item boxes, and dynamic comeback items.

## How to Run

Play in a desktop browser via the local static server:

```bash
node serve.ts
# Then open http://localhost:8080
```

Build the submission bundle and `dossier.json`:

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Controls

| Input | Action |
| --- | --- |
| `W` / `Up Arrow` | Accelerate |
| `S` / `Down Arrow` | Brake / Reverse |
| `A` `D` / `Left` `Right` | Steer |
| `Shift` (hold while steering) | Power-Drift (charge blue/gold sparks, release for boost) |
| `Space` / `E` / Click Item | Use Held Item |
| `P` / `Esc` | Pause / Resume |
| `R` | Restart Race |
| `M` | Toggle Audio Mute |
| `Enter` | Start Race / Confirm Menu |

On-screen touch and pointer controls (`LEFT`, `RIGHT`, `GAS`, `BRAKE`, `DRIFT`, `ITEM`) are also built in.

## Features

- **Two Distinct Circuits with Shortcuts**:
  - **Canyon Sunset**: Desert mesa dusk circuit with sweeping hairpins, elevation crests, glowing paper lanterns, saguaro cacti, and a high-speed dirt canyon shortcut.
  - **Neon Harbor**: Midnight waterfront circuit with neon crane arches, shipping containers, boardwalk lamps, S-bends, and a dockside pier shortcut.
- **8-Kart Starting Grid & Countdown**: Start alongside 7 distinct AI racers (*Kiko Blaze*, *Vex Volt*, *Sora Drift*, *Mako Tide*, *Zia Spark*, *Taro Gale*, *Nyx Nova*), complete with overhead starting gantry lights (3-2-1-GO) and engine revving.
- **Deep Arcade Driving Physics**: Speed-scaled steering, centrifugal curve push, two-tier drift spark charge & release boost, slipstream drafting behind rivals, off-road rumble slowdown, shortcut boost pads, and kart-vs-kart bumping.
- **4 Original Items & Item Roulette**:
  - **Turbo Pepper**: Ignites twin afterburners for a massive top-speed burst.
  - **Bubble Shield**: Surrounds your kart in an energy dome that blocks one hazard or lightning strike.
  - **Oil Slick**: Drops a glistening hazard pool on the road behind you that spins out karts on contact.
  - **Thunder Bell**: Calls down golden lightning on all rivals ahead of you, briefly jolting and slowing the leaders.
- **Complete Race HUD & Results**: Live 1st-8th position badge, `LAP X/3` counter, total and best lap timers, item roulette slot, live 8-kart standings board, 2D circuit minimap with all 8 kart dots, analog/digital speedometer, and checkered-flag podium results table.
- **100% Procedural WebAudio**: Synthesized engine hum pitched to RPM, countdown beeps, item roulette ticks, boost whoosh, collision thud, spin whistle, victory fanfare, and looping bass + arpeggio soundtrack.

---

<sub>Built for the [make.fun](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) **Make the best kart racer game** bounty.</sub>
