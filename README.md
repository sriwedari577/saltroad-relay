# SALTROAD RELAY — 9 Villages, 7 Storm Letters, 12 Landmarks, 1 Rising Tide

[![Make.fun competition](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun)
[![Rank](https://make.fun/badge/best-open-world-game-20261224-0000/sriwedari577/saltroad-relay/rank.svg)](https://make.fun)
[![Reward](https://make.fun/badge/best-open-world-game-20261224-0000/sriwedari577/saltroad-relay/reward.svg)](https://make.fun)

An open-world tidal salt pan in one static folder. You are the storm-letter
rider: nine stilt villages sit on a white pan that floods twice a day, a storm
is walking in from the west, and seven sealed warnings must land before the
tide bell rings (3:05).

**CALM AIR, FULL TRIM, DRY SALT, SOUND HULL: DOWNWIND 3.2x WALKING · UPWIND 0.8x — WALK THE CAUSEWAY**

## The pan

- **9 villages** — Brinewatch (home), Saltmere, Gullpost, Tidemill,
  Kettlewick, Heronfall, Wickshore, Bellhaven, Mudlark Row — each with
  villagers, a market stall and a name sign.
- **7 storm letters** delivered in sequence, graded S–D on how dry the seal
  stayed. Wading channels soaks it 6%/s; floating the cart, 3.5%/s.
- **12 landmarks** — Listening Tower, Salt Pyramid of Vey, Wreck of the
  Amaranth, Heron Arch, Lantern Stair, Crane of Nine Ropes, Glass Obelisk,
  Windmill of Teeth, Ribgate, Drowned Chapel, Mirror Stone, Bell Frame.
  Six carry beacons: light one (E) to chart the map around it, +150 score
  and +5 shells each — near beacons pay for their detour, far ones do not.
- **Terrain is the route choice**: plank causeways are fastest on foot,
  mudflat sinks boots (0.55x) but the sail-cart glides (1.38x), shallow
  channels wade at 0.45x, and the rising tide floods low ground first —
  channels, then mudflat, then salt. Planks stay dry to the bell.
- **Sail-cart**: board near cart, leave anywhere (E), steer A/D, trim W/S. Wind veers
  during the run, gusts strain a full sail, channels grind the hull. The
  storm front walks in from the west: behind it boots keep x0.92 but a
  full sail is dragged to x0.68 — reef (S) toward 55% trim, or walk.
  Shells from deliveries, beacons and pickups buy food and repairs
  (1.5s stop at the stall, cart present). Finish score pays time and
  remaining hull, minus cumulative wear repair cannot erase.

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | move on foot · steer + trim aboard |
| Shift | sprint (stamina) |
| E | board / step off · deliver letter · light beacon · talk |
| M | full map with discovered fog |
| Click | set route mark (or interact when close) |
| 1 / 2 | market: buy food (4 shells) / repair hull (6 shells) |
| F | eat salt-cake |
| H / P | handbook / pause |
| N / R | mute / restart |

Best score is kept in `localStorage`. Sound is synthesised WebAudio —
wind bed, tide bell, delivery chime, sail flap — no audio files.

## Run it

```sh
node serve.ts            # http://localhost:8080
node selftest.mjs        # logic + balance simulation (all route policies)
node main.ts             # hand-in: copies game/ + screenshots/, writes dossier
```

Plain HTML/CSS/ES modules, canvas 2D at 1280x720, no build step, no
network, no external assets. One file per system under `game/src/`
(config, world-data, terrain, tide-weather, player, vehicle, quests,
npcs, inventory-market, audio, input, camera, random, minimap, hud,
route-estimates, render-world, render-actors, render-places, shots, main).
