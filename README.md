# Emberline — Canyon Firebomber

A complete flight game in static files: pilot a twin-engine water bomber
over a red-rock canyon at dusk. Skim the river or the southern lake low to
scoop a belly tank full, climb to the burning benches, line up the predicted
impact reticle and rain the load onto wildfires before they spread to the
town of Cinder Flats.

Entry for the make.fun bounty **best-flight-game-20261219-1200**
("Make the best flight game").

## Play

Serve this folder with any static server and open `game/index.html`, or:

```sh
node serve.ts   # then open http://localhost:8080
```

No build step, no network requests, no assets — terrain, aircraft, fire,
smoke and sound are all procedural.

## Controls

| Input | Action |
|---|---|
| W / S or ↑ / ↓ | climb / descend |
| A / D or ← / → | bank and turn |
| SHIFT / CTRL | throttle up / down |
| SPACE or quick click | drop the water load |
| Hold mouse | steer toward pointer |
| Skim river low | scoop — tank fills |
| Land on Strip 09 | refuel and repair |
| P / R / 1–3 / M | pause / restart / choose shift / mute |

## The game

- **Three shifts** — First Smoke, The Wall Is Burning, Emberline — with
  3, 5 and 7 starting fires, rising wind and faster fire growth.
- **Fires grow and spread**: big fires throw spot fires downwind; a fire
  near town drains Cinder Flats' health; heat and thermals punish low,
  slow passes over the flames.
- **Scoop-and-drop loop**: tank, fuel, hull, stall, ground effect on the
  step, runway servicing, ballistic impact prediction, accuracy scoring.
- **Chase view** with the bomber in frame, lit speed/altitude tapes,
  compass strip, gauges, canyon chart minimap, and procedural engine /
  wind / spray / fire audio.

## Layout

- `game/` — the playable game (`index.html` + `src/` ES modules)
- `screenshots/` — real renders of the game
- `main.ts` + `vendor/makefun-game.ts` — hands the entry in (copies
  `game/` and `screenshots/` to `/output`, writes `dossier.json`)

MIT licensed — see `LICENSE`.
