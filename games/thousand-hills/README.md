# Thousand Hills

A 3D racing game on a 5.8 km mountain circuit above Lake Kivu, Rwanda. It runs in the browser with WebGL 2, on computers and phones.

- Race five rivals over two laps, or chase your own ghost lap in time trial
- Three conditions: golden hour, midday and evening rain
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
Drifting and following another car closely fill the boost bar.

## Code

| File | Contents |
| --- | --- |
| `js/main.js` | Start-up, menu, input, cameras, frame loop |
| `js/race.js`, `js/physics.js`, `js/track.js` | Race rules, rivals, car physics, circuit. No rendering, tested in Node |
| `js/world.js`, `js/road.js`, `js/flora.js` | Terrain, sky, lake, road, buildings, trees, grass |
| `js/cars.js`, `js/post.js`, `js/audio.js` | Cars and particles, film-style image processing, synthesised sound |
| `js/core.js`, `js/core-math.js` | Shared lighting, quality levels, file loading, maths |
| `tools/` | Scripts that generated everything in `assets/`. `to_json.mjs` turns the binary models into the JSON the game loads |

## Tests

```
node tests/physics.test.mjs
node tests/race.test.mjs
node tests/assets.test.mjs
node tests/play.test.mjs desktop   # also: trial, phone, landscape. Needs Playwright
```

`tools/shot.mjs` takes screenshots with Playwright.

## Credits

- Car: [CarConcept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) by Eric Chadwick, Darmstadt Graphics Group, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), based on a CC0 model by Unity Fan. Changed here: logos removed, geometry reduced, materials rewritten.
- Trees: generated with [EZ-Tree](https://github.com/dgreenheck/ez-tree) by Daniel Greenheck, MIT (`vendor/ez-tree.LICENSE.txt`), with textures from Poly Haven and TextureCan.
- Ground textures: [Babylon.js Assets](https://github.com/BabylonJS/Assets), CC BY 4.0, recoloured and repacked.
- Engine, water normals and grass texture: [three.js](https://threejs.org), MIT (`vendor/three.LICENSE.txt`).
- Fonts: Saira and Saira Condensed, SIL Open Font License (`vendor/saira.OFL.txt`).

The terrain, circuit, skies, buildings, code and sound were made for this game.
