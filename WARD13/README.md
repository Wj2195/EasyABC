# WARD 13 · The Awakening

[Play at Saint Mercy Hospital](https://wj2195.github.io/EasyABC/WARD13/play.html?v=5.0)

A solo or 2–4 player online co-op, first-person survival horror game for WebGL 2 browsers. Patient 013 wakes in a shuttered hospital. Retrieve the wristband and floor plans, find the security card, descend to Records, restore power and get out through the ambulance bay. Three optional case files change the ending.

## Play together

1. Open **Play together** and choose **Create room**. A name is optional.
2. Give friends the eight-character key. They choose **Play together**, enter the key and choose **Join room**. The hyphen is optional.
3. The host selects the difficulty and presses **Start together** once at least two people are in the room. Friends can also join an active run while a place is open. The team menu shows the key.

Everyone explores the same floor. You share team health, objectives, doors, carts, patient files and a hunter. Each patient carries their own supplies, light and stamina. A captured patient respawns while their team has health left. Using first aid helps everyone. Going through the stair doors moves the group. One player can open the exit and escape for the team.

Keep the host tab open in the foreground. The team menu leaves the game running. Closing or reloading the host ends the room. Brief network interruptions reconnect automatically. If a player leaves, a friend can take that place with the same key. Co-op runs are temporary and separate from solo saves.

Only share a room key with people you trust. Participants can see the player names and gameplay information. The game tries a WebRTC data connection to the host, so peers may see network addresses. It uses no microphone, camera or player accounts. An encrypted Supabase Realtime channel on EasyABC handles signalling and carries gameplay if a direct connection is unavailable. This uses the project's existing Realtime quota. No room data is written to database tables.

## Controls

| Action | Desktop | Touch |
| --- | --- | --- |
| Move and look | WASD or arrow keys, mouse or drag | Left stick and swipe |
| Sprint or crouch | Shift, Ctrl or C | Running or crouching figure |
| Use a door, examine, collect or push | E | Hand |
| Toggle flashlight | F | Torch |
| Throw a distraction | G | Bottle |
| Hide by a bed, cart or locker | H | Crossed eye |
| Hold breath while hidden | Space | Hold breath |
| Map, inventory or pause | M, I, P or Esc | Upper right controls |

On phones, the game fills a landscape stage as soon as it opens. Entering the ward requests fullscreen and landscape orientation where available. When the browser keeps the screen upright, the game rotates its own view and corrects joystick and swipe directions. Hold the left stick and tap the labelled actions with the other thumb.

All doors start shut. Face either side and use the interaction control to slide a door open or closed. Keep the opening clear. A shut door blocks sight and delays the hunter. Find the card for the north stairwell and restore power for the south ambulance shutter. Walk through the opening to change floors or finish. The stair door shuts after crossing. Checkpoints preserve open doors and moved furniture.

The ward is quiet between occasional drips, footsteps and interactions. Moving or turning can reveal a brief, motionless shadow with a sharp cry. It cannot hurt you. A lower wail warns that the hunter is nearby.

Pause to save, change difficulty while safe or export a checkpoint. Use Settings on the title screen to import it. Saves stay in this browser unless exported. The first run can bring forward v0.3 objectives and supplies. The new layout uses a safe entrance in place of the old coordinates.

The game contains sudden sounds, horror imagery and light changes. Settings include subtitles, volume, steady lighting, camera motion, sensitivity and three graphics levels. Ultra renders higher-resolution reflections and enables multisampling where available. Balanced uses smaller buffers. Low skips secondary views and shadow maps. Resolution adapts to rendering speed.

## Development

Serve the repository over HTTP and open the play page. For example, from the EasyABC root run `python3 -m http.server 8000` and open [the local game](http://localhost:8000/WARD13/play.html). Service worker caching requires HTTPS or localhost. Browser retention determines offline availability.

Run `node --test WARD13/test/*.test.mjs` with Node 24 for navigation, saves, pursuit, escape routes and asset validation. The commands `node WARD13/test/startup.mjs` and `node WARD13/test/startup.mjs mobile` check the first frame and input paths with a renderer test double. Add `coop` to exercise the room UI, local WebSocket relay and solo checkpoint isolation. No installation or build is required.

- `plan.js` contains both floor layouts, the navigation graph, object positions and occlusion tests.
- `hauntings.js` handles simulation, progression, stealth, stamina, sound events, patrols and apparitions.
- `ward.js`, `monsters.js` and `film.js` build the ward, animate the characters, bake room lighting and render reflections, soft flashlight shadows, wet tile, rain, dust and film effects.
- `game.js` handles interaction, map, settings, saves, rendering and input. `audio.js` mixes a local sound bank with directional panning, distance filtering and room reverb.
- `source/sculpt.py` recreates the evaluated character and bedding meshes with Blender 4.3. From WARD13 run `blender -b -t 4 -P source/sculpt.py`. Set the WARD_BLEND environment variable to an output path to save an editable scene too. The packed runtime file stores positions, normals, UVs and indices.
- `source/sound.py` renders the one-shot effects with NumPy, SciPy and FFmpeg. The shipped MP3 contains 19 synthesized cues, with distinct door, shutter and apparition sounds.
- `room.js` handles room membership and transport. `party.js` runs the host simulation and reconciles guest input. `companions.js` animates teammates.
- `sw.js` only handles this game directory. Keep the two HTML entry points identical and bump the cache key for releases.

## Credits

WARD 13 uses Three.js r180 (MIT), Bebas Neue and DM Mono (SIL Open Font License). License texts are included in the vendor folder. New character art, the title image and plaster texture were generated for this game. The [Storm Passage project](https://github.com/heldeneye/storm-passage) was a technical reference for multi-pass lighting, layered sound and camera damping. Its game assets are not included.
