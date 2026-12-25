# Thousand Hills

A 3D racing game in Rwanda with two circuits: 6.1 km on the real streets of Kigali, and 5.8 km on a mountain road above Lake Kivu. It runs in the browser with WebGL 2, on computers and phones.

- A career of 15 events with three stars each, tuning and paints to unlock, all saved in the browser
- Six event types: race, rush hour through checkpoints, drift, elimination, duel and time trial with your own ghost
- Ordinary traffic that keeps to the right: motos, bicycles, cars, buses that stop, trucks. Motos and bicycles always get out of the way
- Skill points for drifts, near misses, overtakes, slipstreaming, clean corners and a well-timed start. Different skills in a row multiply the points, a hard knock ends the chain
- Named rivals with their own habits, who block, attack and make mistakes
- Dusk turns to night, or rain arrives, during some events
- Four conditions: golden hour, midday, evening rain and night
- Four cameras: chase, far chase, cockpit and bonnet
- Keyboard, gamepad and touch controls

## Run it

Any static file server works:

```
python3 -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` directly from disk does not work, because browsers block module loading from `file://`.

## Controls

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Accelerate, brake | Up, Down or W, S | Right and left trigger |
| Steer | Left, Right or A, D | Left stick |
| Handbrake | Space | B |
| Boost | Shift or N | A |
| Camera | C | Y |
| Look back | B | |
| Return to road | R | |
| Pause | P or Esc | Start |

On a phone the car accelerates by itself. Slide the left pad to steer and use the pedals on the right.
Skills fill the boost bar. To drift, pull the handbrake as you turn in, then stay on the throttle.
For a flying start, press the throttle (Boost on a phone) as the ring closes.
Driving help, in the options, brakes for corners that are too fast and guides the steering. It is on by default on phones.

## Code

| File | Contents |
| --- | --- |
| `js/main.js` | Start-up, menu, input, cameras, frame loop |
| `js/race.js`, `js/physics.js`, `js/track.js` | Race rules, rivals, car physics, circuit. No rendering, tested in Node |
| `js/events.js`, `js/score.js`, `js/career.js` | Event types and goals, skill points, career with stars, coins and tuning. No rendering |
| `js/pilot.js` | Steering through traffic, driving help, and the driver that the tests use |
| `js/gates.js` | Checkpoint flags and drift markers |
| `js/world.js`, `js/road.js`, `js/flora.js` | Terrain, sky, lake, road, buildings, trees, grass |
| `js/weather.js`, `js/nature_life.js` | Mist, cloud shadows, rain, lightning, smooth change of the weather; birds, insects, dust |
| `js/city.js` | Kigali: buildings, Convention Centre, street lamps, palms, roundabouts, city lights |
| `js/traffic.js`, `js/street.js`, `js/signs.js` | Ordinary traffic (no rendering), street life, signs and street furniture |
| `js/car-mesh.js` | Reads the packed car model |
| `js/cars.js`, `js/post.js`, `js/audio.js` | Cars and particles, film-style image processing, synthesised sound |
| `js/core.js`, `js/core-math.js` | Shared lighting, quality levels, file loading, maths |
| `tools/` | Scripts that generated everything in `assets/`; `tools/kigali/` for the Kigali map. `build_car.py` makes the car, `build_leaves.py` draws the leaves and `build_flora.mjs` grows the plants (they replace the plant part of `build_meshes.mjs` and `to_json.mjs`), `euca_bark.py` paints the eucalyptus bark, `bake_sky.c`, `encode_sky.py` and `night_sky.py` make the skies |

## Tests

```
node tests/physics.test.mjs kigali   # or kivu
node tests/race.test.mjs kigali      # or kivu
node tests/events.test.mjs kigali    # or kivu: traffic, scoring, every event type, driving help
node tests/career.test.mjs kigali    # or kivu: every star can be reached, progress is saved
node tests/assets.test.mjs
node tests/play.test.mjs desktop   # also: trial, phone, landscape. Needs Playwright
```

`tools/shot.mjs` takes screenshots with Playwright.

## Credits

- Car: [CarConcept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) by Eric Chadwick, Darmstadt Graphics Group, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), based on a CC0 model by Unity Fan. Changed here: logos removed, new nose, tail, lamps, wheels, plates and driver, materials rewritten.
- Tree bark: textures from [EZ-Tree](https://github.com/dgreenheck/ez-tree) by Daniel Greenheck, MIT (`vendor/ez-tree.LICENSE.txt`), which come from Poly Haven and TextureCan. The plants themselves are made by the scripts in `tools/`.
- Ground textures: [Babylon.js Assets](https://github.com/BabylonJS/Assets), CC BY 4.0, recoloured and repacked.
- Engine, water normals and grass texture: [three.js](https://threejs.org), MIT (`vendor/three.LICENSE.txt`).
- Kigali map: streets and buildings from [Overture Maps](https://overturemaps.org), which contains data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL), Microsoft ML Buildings (ODbL) and [Google Open Buildings](https://sites.research.google/gr/open-buildings/) (CC BY 4.0). Building heights: Google Open Buildings 2.5D Temporal (CC BY 4.0). `assets/kigali/` is derived from these databases and is available under the ODbL.
- Kigali elevation: Copernicus DEM GLO-30, © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA; all rights reserved.
- People: bodies, clothes and textures from [MakeHuman](https://github.com/makehumancommunity/makehuman) (Data Collection AB, Joel Palmius, Jonas Hauquier), CC0 1.0.
- Fonts: Saira and Saira Condensed, SIL Open Font License (`vendor/saira.OFL.txt`).

The Lake Kivu terrain and circuit, the skies, building models, code and sound were made for this game. The Kigali circuit follows real streets, joined into one lap and widened to 12 m for racing.
