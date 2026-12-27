# Project Smash: The Backrooms

An endless backrooms for the browser. You start outside a furniture shop, go down to its basement, step through a taped-up wall, and keep walking for as long as you like. It runs on desktop, phones and VR headsets (WebXR).

![The lobby](docs/lobby.jpg)

| | |
| --- | --- |
| ![Poolrooms](docs/pools.jpg) | ![Garage](docs/garage.jpg) |
| ![Party](docs/party.jpg) | ![Hotel](docs/hotel.jpg) |

| Zone | What's there |
| --- | --- |
| The Shop | Where you start: a showroom that is still lit, a basement, and a wall marked with blue tape. Walk into the wall |
| The endless part | Generated around you as you walk, and the same for everybody. Other taped walls lead into the places below |
| Level 0, The Lobby | Yellow wallpaper maze with an 11 m atrium and a staircase to nowhere |
| Poolrooms | Hall of columns, six flooded colour rooms, a 7 m deep lit canal |
| The Garage | Concrete bays, puddles, crates, a loading dock |
| Pipeworks | Steam pipes and a boiler room |
| The Hotel | Endless corridors, wall sconces, a lounge |
| The Party | Balloons, cake, coloured bulbs, nobody |
| The Blackout | Mostly dead lights. Look for the exit sign |
| The Exit | Is it? |

## Escape

Pick **Escape** on the title board, or press `E`. Find five fuses, plug them into the box beside the shutter in the Blackout, then get out. One fuse is at the bottom of the canal, so you have to dive for it. Your best time is saved in the browser. The map and number keys don't teleport you while you are escaping.

## Playing together

Press **Play together** on the title board (or R in the map), open a room, and send the 5-letter code or the invite link to your friends. Up to 8 people fit in a room, on desktop, phone and VR at the same time. In a headset, join the room on the page first, then press Enter VR.

- **Escape together:** find the five fuses as a team.
- **Monster Hunt:** one of you is the monster. Everybody else has to last four minutes. Scores and titles come up at the end.
- **Voice:** off until you press Mic (`Y`). Voices come from where people are standing, echo in big rooms, sound muffled through walls and underwater, and fade with distance. You can mute anyone in the room list. Sound goes straight to the others and is never recorded.
- **Finding each other:** the map (`M`) shows everyone's name, which way they face, how they are moving and where they have just been. **Outlines** (`B`) draws a red line round every player, through walls. Both are in the VR menu too.
- Wave, point and dance with `J`, `K` and `U`.
- Everyone has a full body in their own suit colour: it walks, runs, swims, loses its legs in gorilla mode, and follows your real head, hands and fingers in VR. Look down and you will see yours.
- Shared: positions, torches, the power switch, the pool balls, and the whole escape. Fuses belong to the team, and the Ballast goes for whoever it notices first.
- One player hosts. If they leave or crash, the next player takes over and the run carries on.
- There is no game server. [PeerJS](https://peerjs.com) introduces the browsers to each other through its free public service, then they talk directly over WebRTC. That means people in your room could see your IP address, so share codes with people you know. Some strict networks block it: `check.html` tests yours.

The code is in `src/net.js` (rooms), `src/party.js` (what is shared) and `src/avatar.js` (bodies). The body is sculpted and rigged by `tools/avatar/`.

## Dying

If the Ballast catches you, it picks you up by the hips, holds you at eye level and bites. The others see it happen. You wake up alone in a copy of the Backrooms for 30 seconds. While you are gone, something with your face, your name and your habits walks up to your friends and keeps them company, until it stops pretending. The **Blood** button swaps the blood for yellow stuffing.

## The Ballast

It grew out of the wallpaper and it hums like the lights. It shows up about half a minute into an escape, or as soon as you hold two fuses, and it can appear in any part of the map. From then on it wanders wherever it likes and has no idea where you are until it sees you or hears you walking or running. Usually it doesn't charge straight away. It stalks: it leans out from corners with its claws on the edge, hangs upside down from doorways, ducks away when you stare at it, freezes if you catch it in the open, and creeps up behind you while you look elsewhere. It moves almost silently while it does this. When it loses patience it screams and runs you down on all fours. It lives in Wander too, not just in an escape. Break its line of sight, or get into deep water where it can't follow. If it catches you, you keep your fuses. Its footsteps come from where it really is, so listen.

**Meet the monster** on the title board lets you look at it safely. The model is sculpted, painted and rigged by the scripts in `tools/monster/`. The animation is in `src/monster.js`, its decisions are in `src/hunter.js` and `src/stalk.js`, and the copies are in `src/copy.js`.

## Water

Deep water is swimmable. The surface swells and ripples around you, gets darker with depth and drags at your legs when you wade, things splash, beach balls float and can be pushed, and you have about 24 seconds of air.

- **Desktop:** WASD swims where you look, `Space` rises, `C` dives. Swim at the edge to climb out.
- **Phone:** use the Up and Dive buttons that appear.
- **VR:** pull your hands back through the water to swim, or use the left stick. Hands reaching forward slice through with little drag. Swim at the edge to climb out.

## Controls

| | Desktop | VR controllers | VR hands |
| --- | --- | --- | --- |
| Move | WASD, Shift to run, `X` to keep running (stamina drains during Escape) | Left stick, hold the left grip to run | |
| Gorilla arms | | Click the left stick, or pick it in the menu | Pick it in the menu |
| Teleport | Map (M) or 1 to 0 | Push right stick forward, release | Hold right pinch, release |
| Turn | Mouse | Right stick, 30° snaps | Turn your body |
| Torch | F | A or B | Menu |
| Menu | M | X or Y | Left pinch |

Desktop only: `E` escape, `T` tour, `L` cut the power, `G` lighting only, `V` free camera, `N` sound, `H` hide the interface.
On a phone, drag the left side to walk and the right side to look.

### Gorilla arms

There are no legs in this mode. Push off floors, walls, pillars and crates with your hands to run, climb and leap. Whatever speed your arms had when you let go launches you. Your body bounces off everything, and balloons work like trampolines. Tuning values are at the top of `src/gorilla.js`.

## Run it

It is a static site with no build step, but it needs a web server because browsers block modules on `file://`:

    python3 -m http.server 8000

Then open http://localhost:8000. VR needs https (or localhost), so host it on GitHub Pages or similar to use a headset.
Add `?q=lite` or `?q=high` to force a quality level.

## How the endless part works

`src/worldgen.js` decides what is in every half-metre square from its position alone, so everyone in a room gets the same maze without sending it. `src/worldwork.js` runs in a worker: it lights each 10 m block with direct light and a bounce pass, then builds the mesh. `src/world.js` keeps a 120 m window of it around you. Each monster has its own window, so they can be anywhere.

## How the lighting works

- `tools/bake.c` traces soft-shadowed light from every lamp plus five bounces into a 4096-wide lightmap at 16 texels per metre. A second map stores the main light direction, so bumps and highlights react to it. A third holds flickering lamps and exit signs, so those can change live.
- Shiny floors and water ray-march the level grid in the shader, so lamps and walls reflect where they should.
- Only the 10 m chunks visible from where you stand are drawn.

`tools/build.sh` regenerates everything. The layout is in `tools/gen_map.mjs` and the surfaces are in `tools/make_textures.py`.

The menus were designed in [Figma](https://www.figma.com/design/CYWFtnGIsan5dHcAdioifO): a letterboard directory, light-switch plates, label tape and an evacuation plan. The lettering is Archivo Narrow, bundled in `assets/fonts/` under the Open Font License.

three.js is bundled in `vendor/` under the MIT licence.
