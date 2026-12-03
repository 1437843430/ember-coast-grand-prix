# ember-coast-grand-prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/1437843430/ember-coast-grand-prix/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/1437843430/ember-coast-grand-prix/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Ember Coast Grand Prix

A top-down racing game built with vanilla HTML5 Canvas, ES modules, and
synthesised WebAudio — zero external libraries and zero network requests.

## Story

Three laps around a sunset cliff circuit above a golden sea. Five cars on
the grid, first across the line after 3 laps wins. Brake early for the
hairpin, drift the S-bends, ride the boost pads on the long straight.

> **One rule:** stay on the asphalt, hit every checkpoint, beat the four
> rivals to the line.

## Controls

| Input | Action |
| --- | --- |
| `↑` / `W` | Accelerate |
| `↓` / `S` | Brake / reverse |
| `←` `→` / `A` `D` | Steer |
| `Space` | Drift (keeps speed through corners, leaves skid marks) |
| Click / `Space` / `Enter` | Start from the title screen |
| `P` / `Esc` | Pause / resume (leaving the tab also pauses) |
| `M` | Toggle synthesised audio mute |
| `R` (or click) | Instant restart from pause or the results screen |

## Cars

| # | Driver | Character |
| --- | --- | --- |
| 7 | YOU (amber) | Balanced — the car you drive |
| 3 | MARLOWE (teal) | Fastest top speed, slow off the line |
| 11 | VEX (violet) | Quickest acceleration, shaky in corners |
| 22 | JUNO (green) | Steady, best cornering of the field |
| 5 | BRICK (red) | Aggressive, weaves, drifts wide |

Rivals rubber-band gently toward your pace, so the field stays close for
the whole race instead of spreading out.

## Track

A closed coastal loop you can read in one screenshot: a long start/finish
straight along the sea cliffs, a tight hairpin top-left, a fast S-bend
through the pine forest top-right, and a sweeping downhill right-hander
back to the straight. Red/white kerbs mark the tight corners, a checkered
line and an "EMBER COAST" gantry mark the finish, and two glowing boost
pads sit on the straights.

Off the asphalt (sand and scrub) a car slows hard; the racing line is
always the fast way round. Eight checkpoint gates guard the lap: crossing
the line only counts after all eight, so cutting a corner cannot skip a
lap. Driving the wrong way raises a WRONG WAY warning.

## Scoring

- 3 laps, positions live from lap + distance along the circuit.
- Best lap is saved on your machine and shown on the title screen.
- Drift through a corner to bank a drift bonus (shown beside the lap time).
- The results table lists all five cars in finishing order with total
  times; unfinished rivals are placed by their remaining distance.

## Screenshots

Four deterministic scenes, staged by playing the real rules forward with
the autopilot (`?seed=1`):

1. `1-start.jpg` — the grid under the gantry, GO lights just out.
2. `2-play.jpg` — lap 2, drifting through the hairpin with skid marks.
3. `3-duel.jpg` — final lap, side by side with the teal rival on the
   long straight, boost pad glowing ahead.
4. `4-end.jpg` — the results table after the finish.

## Run it

```sh
node serve.ts            # serves game/ at http://localhost:8080
```

Open the page in desktop Chrome and drive with the keyboard. No build
step, no network request: every file the game loads lives under `game/`.
Sound is synthesised with WebAudio on the first key press; `M` mutes.

---

<sub>Entered on [make.fun](https://make.fun/?ref=6yj4kajf&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
