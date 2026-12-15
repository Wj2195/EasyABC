# Updraft

An original single-player 3D browser game set in Utropolis, from EasyABC Games.

[Play Updraft](https://wj2195.github.io/EasyABC/games/updraft/)

## Start

Serve this folder with a static HTTP server and open its index. Use a current browser with DecompressionStream, Web Audio and ES modules. WebGL 2 gives the best results. If it is unavailable, the game switches to a lower-resolution software renderer with reduced visual effects. The game includes Three.js r180 and both typefaces locally. Audio is generated during play. Auto quality adapts to frame rate. Phones open in landscape. The game requests fullscreen and orientation lock when you enter the city. It rotates the game view itself if your browser keeps the display in portrait.

## Controls

|Action|Desktop|
|---|---|
|Look and zoom|Mouse, scroll wheel|
|Walk or fly|W A S D or arrows|
|Take off, hover or land|F|
|Ascend and descend|Space and C|
|Boost along the camera direction|Shift + W|
|Face current marker|T|
|Quick blast|Click or tap J|
|Charged blast|Hold the left mouse button or J and release|
|Protective field|Hold Q or right click|
|Pick up or throw a street crate or moving vehicle|G|
|Hand combat and heavy impact|K and R|
|Join police or crew|1 or 2|
|Enter, use, drive, leave|E|
|Taxi brake|Space|
|Map, controls and pause|M, H and P|
|Cursor capture|V|

On touch screens, move with the stick and drag the scene to turn. Tap Boost once to turn it on or off. Tap Blast for a quick shot, or hold it and slide your thumb to aim. Release at 1.25 seconds for a full shockwave using 30 focus. The wave hits opponents and pushes loose objects in front of you. Tap the mission panel to face your destination. Tap the map to select a destination. Travel now jumps to the selected location. The map also lets you try a rare event immediately.

## World

The first incident is at the bank. Approach a pedestrian and stand still to talk. Local reactions change with your reputation. Help officers stop the crew in red, or take the crew's job and fight officers in blue. Reputation and police attention respond to your choices. Taxi trips pay when you stop in the marked zone. A yellow taxi is parked near the bank and another near Volt Station. Approach a marked entrance on foot and use the interaction button. Rest at Cloud Nine, eat at Daylight Market and keep money safe at Meridian Bank. Changing weather and the day cycle run automatically. Pause to change the time or weather. Look for a friendly apparition in Central Park after 9 pm.

Completed progress, wallet, bank, stats and location are stored in localStorage on this device. Unfinished events and fares do not carry over. This release has a bounded island, procedural scenery, simulated traffic and four accessible interiors. The bridge and far mountains are scenery. Impact cracks are visual.

## Production

Run Blender 4.3 in background mode from this folder with the script source/kai.py to rebuild the compressed, indexed 14-part character mesh. Cities, sky, vehicles, NPCs, effects and audio are generated at runtime. The original title illustration is encoded as WebP. Three.js, DM Mono and Space Grotesk retain their licenses in vendor. The open-source [Storm Passage](https://github.com/heldeneye/storm-passage) project was a reference for chase cameras, weather and encounters.
