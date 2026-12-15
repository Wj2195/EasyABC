# Updraft

An original solo and four-player co-op 3D browser game set in Utropolis, from EasyABC Games.

[Play Updraft 1.6](https://wj2195.github.io/EasyABC/games/updraft/?v=16)

## Start

Serve this folder over HTTPS or localhost and open its index. Use a current browser with DecompressionStream, Web Audio and ES modules. WebGL 2 gives the best results. If it is unavailable, the game switches to a lower-resolution software renderer with reduced visual effects. The game includes Three.js r180 and both typefaces locally. Audio is generated during play. Auto quality adapts to frame rate. Phones open in landscape. The game requests fullscreen and orientation lock when you enter the city. It rotates the game view itself if your browser keeps the display in portrait.

## Accounts and squads

Choose **Sign in** and then **Create ID** the first time. Choose a public player ID and a private password you can remember. No email is collected, so there is no password reset. Each browser tab has its own sign-in. Use the same ID on another device. If a previous local game exists, you can transfer it to a new account when prompted. Choose **Save & exit** and wait for the title before switching devices. If an older device tries to overwrite a newer save, reload to use the latest cloud version.

For co-op, one player selects **Create room**. Share the eight-character code with up to three friends. Each friend signs into their own ID, enters the code and selects **Join room**. Pick an available hero and press **Fly as**. There is no ready check. Friends may join in flight. Everyone can keep playing if the creator leaves. Use **Save & leave room** to release the slot. A disconnected slot expires after 55 seconds.

| Hero | Blast |
|---|---|
| Kai | The original force wave pushes loose objects and hits a forward cone. |
| Ember | Fireballs detonate around the impact and ignite structures. |
| Volt | Lightning jumps to nearby enemies and stuns them. |
| Marin | Water repels enemies and extinguishes fires close to the impact. |

The squad spawns over Central. Work together on three-minute alien and meteor waves. The server tracks shared targets, current health and wave wins. Every active player receives a victory reward. See your team on the map and use the orange emergency marker to regroup. Wave time continues in menus. Traffic, civilian encounters, building damage, street jobs and individual needs run locally. Solo keeps the original Kai campaign.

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
|Lift or throw people, vehicles, aircraft and crates|G|
|Hand combat and heavy impact|K and R|
|Join police or crew|1 or 2|
|Ride, enter, use, drive or leave|E|
|Taxi forward, reverse, steer, brake|W, S, A/D, Space|
|Map, controls and pause|M, H and P|
|Cursor capture|V|

On touch screens, move with the stick and drag the scene to turn. Tap Boost once to turn it on or off. Tap Blast for a quick shot, or hold it and slide your thumb to aim. Release at 1.25 seconds for a full shockwave using 30 XP. The wave hits opponents and pushes loose objects in front of you. Tap the mission panel to face your destination. Tap the map to select a destination. Travel now jumps to the selected location. The map also lets you try a rare event immediately.

## Driving and encounters

Choose **Taxi shift** on the map, select **Travel now** and use **Drive taxi**. On a phone hold **Gas** and steer with the left stick. Use **Brake** to stop at the yellow pickup and drop-off rings. Hold **Reverse** to back up. The stick still controls speed when the pedals are released. A fare pays automatically at drop-off.

Police need at least one active wanted star to fire at Kai. Negative reputation alone does not cause pursuit. Another crime restarts the timer. Each 20 seconds of gameplay without a new crime removes one star, including time in a taxi or near officers. The countdown saves with your progress. Ordinary hits cost 2 health, or 3 at close range.

One member of each crew wears a jetpack. Watch for twin orange jets and a pilot who can follow you into the air. Hold **Blast** to see a moving guide and the predicted impact distance, then release. The path follows aim assistance and stops on surfaces. Quick taps also leave a fading trail.

## World

The first incident is at the bank. Approach a pedestrian and stand still to talk. Local reactions change with your reputation. Help officers stop the crew in red, or take the crew's job and fight officers in blue. Reputation and police attention respond to your choices. Taxi trips pay when you stop in the marked zone. A yellow taxi is parked near the bank and another near Volt Station. Approach a marked entrance on foot and use the interaction button. Rest at Cloud Nine, eat at Daylight Market and keep money safe at Meridian Bank. Changing weather and the day cycle run automatically. Pause to change the time or weather. Look for a friendly apparition in Central Park after 9 pm.

Completed progress, wallet, bank, stats and location are saved to your player ID. Pending changes are cached per ID on the device until synced. Unfinished events and fares do not carry over. This release has a bounded island, procedural scenery, simulated traffic and four accessible interiors. The bridge and far mountains are scenery. The city saves damage and repairs in progress. A saved passenger returns in free flight near the last location.

## Powers and stamina

Hover and ordinary flight are free. Boosted flight uses 12 stamina per second and sprinting uses 6. A regular strike costs 9 stamina and a heavy punch costs 24 stamina plus 10 XP. Shield, Lift and Blast also spend XP. Both gauges replenish during a break. Taxi fares award 20 XP, police and crew jobs award 35, and stopping an emergency awards 60. Each gauge holds up to 100.

Aim for the mint Lift label. Press G or tap Lift to pick up a person, car or crate within 46 metres. Use it again to throw. Aircraft have a 92 metre lift range. Holding an object drains XP. Hurting civilians lowers reputation and attracts police. Knocked-down civilians recover over time.

## Air traffic

Three helicopters and two airplanes circle the city. Use the map to track a flight or select Ride now. You can also fly within 19 metres and press E or tap Ride. Kai sits on the helicopter step or airplane wing while you look around. The pilot flies the route. Press E or F, or tap Leave, to hover nearby. Lift an aircraft for 24 XP, then throw it with G or Blast. Damaged aircraft smoke, fall when disabled and are replaced after impact.

## Building damage

The 684 buildings have independent integrity. Heavy impacts can start a fire. Storms and rain slow burning. A collapsed building leaves rubble and its services close during repairs. Reconstruction takes about two minutes of outdoor game time and waits until you move clear.

## Production

Run Blender 4.3 in background mode from this folder with the script source/kai.py to rebuild the compressed, indexed 14-part character mesh. Cities, sky, vehicles, NPCs, effects and audio are generated at runtime. The original title illustration is encoded as WebP. Three.js, DM Mono and Space Grotesk retain their licenses in vendor. The open-source [Storm Passage](https://github.com/heldeneye/storm-passage) project was a reference for chase cameras, weather and encounters.
