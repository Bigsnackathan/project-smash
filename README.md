# Project Smash: The Backrooms

A walkable 120 × 120 m backrooms map for the browser. It runs on desktop, phones and VR headsets (WebXR).

![The lobby](docs/lobby.jpg)

| | |
| --- | --- |
| ![Poolrooms](docs/pools.jpg) | ![Garage](docs/garage.jpg) |
| ![Party](docs/party.jpg) | ![Hotel](docs/hotel.jpg) |

| Zone | What's there |
| --- | --- |
| Level 0, The Lobby | Yellow wallpaper maze with an 11 m atrium and a staircase to nowhere |
| Poolrooms | Hall of columns, six flooded colour rooms, a 7 m deep lit canal |
| The Garage | Concrete bays, puddles, crates, a loading dock |
| Pipeworks | Steam pipes and a boiler room |
| The Hotel | Endless corridors, wall sconces, a lounge |
| The Party | Balloons, cake, coloured bulbs, nobody |
| The Blackout | Mostly dead lights. Look for the exit sign |
| The Exit | Is it? |

## Controls

| | Desktop | VR controllers | VR hands |
| --- | --- | --- | --- |
| Move | WASD, Shift to run | Left stick | |
| Gorilla arms | | Click the left stick, or pick it in the menu | Pick it in the menu |
| Teleport | Map (M) or 1 to 0 | Push right stick forward, release | Hold right pinch, release |
| Turn | Mouse | Right stick, 30° snaps | Turn your body |
| Torch | F | A or B | Menu |
| Menu | M | X or Y | Left pinch |

Desktop only: `T` tour, `L` cut the power, `G` lighting only, `V` free camera, `N` sound, `H` hide the interface.
On a phone, drag the left side to walk and the right side to look.

### Gorilla arms

There are no legs in this mode. Push off floors, walls, pillars and crates with your hands to run, climb and leap. Whatever speed your arms had when you let go launches you. Your body bounces off everything, and water and balloons work like trampolines. Tuning values are at the top of `src/gorilla.js`.

## Run it

It is a static site with no build step, but it needs a web server because browsers block modules on `file://`:

    python3 -m http.server 8000

Then open http://localhost:8000. VR needs https (or localhost), so host it on GitHub Pages or similar to use a headset.
Add `?q=lite` or `?q=high` to force a quality level.

## How the lighting works

- `tools/bake.c` traces soft-shadowed light from every lamp plus five bounces into a 4096-wide lightmap at 16 texels per metre. A second map stores the main light direction, so bumps and highlights react to it. A third holds flickering lamps and exit signs, so those can change live.
- Shiny floors and water ray-march the level grid in the shader, so lamps and walls reflect where they should.
- Only the 10 m chunks visible from where you stand are drawn.

`tools/build.sh` regenerates everything. The layout is in `tools/gen_map.mjs` and the surfaces are in `tools/make_textures.py`.

The menus were designed in [Figma](https://www.figma.com/design/CYWFtnGIsan5dHcAdioifO): a letterboard directory, light-switch plates, label tape and an evacuation plan. The lettering is Archivo Narrow, bundled in `assets/fonts/` under the Open Font License.

three.js is bundled in `vendor/` under the MIT licence.
