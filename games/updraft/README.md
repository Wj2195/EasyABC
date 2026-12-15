# Updraft

An original solo, co-op and four-player PvP 3D browser game set in Utropolis, from EasyABC Games.

[Play Updraft 1.8](https://wj2195.github.io/EasyABC/games/updraft/?v=18)

## Start

Serve this folder over HTTPS or localhost and open its index. Use a current browser with DecompressionStream, Web Audio and ES modules. WebGL 2 gives the best results. If it is unavailable, the game switches to a lower-resolution software renderer with reduced visual effects. The game includes Three.js r180 and both typefaces locally. Audio is generated during play. Auto quality adapts to frame rate. Phones open in landscape. The game requests fullscreen and orientation lock when you enter the city. It rotates the game view itself if your browser keeps the display in portrait.

## Accounts and squads

Choose **Sign in** and then **Create ID** the first time. Choose a public player ID and a private password you can remember. No email is collected, so there is no password reset. Your browser remembers your session across visits. Sign out before sharing a device. Clearing site data, using private browsing or losing the session may require another sign-in. Use the same ID on another device. If a previous local game exists, you can transfer it to a new account when prompted. Choose **Save & exit** and wait for the title before switching devices. If an older device tries to overwrite a newer save, reload to use the latest cloud version.

Under **Create room**, pick **Battle** for PvP or **Co-op** for shared emergencies. Share the eight-character code with up to three friends. Each friend signs into their own ID, enters the code and selects **Join room**. Pick an available hero and press **Fly as**. There is no ready check. Friends may join in flight. Everyone can keep playing if the creator leaves. Use **Save & leave room** to release the slot. A disconnected slot expires after 55 seconds.

| Hero | Charged blast | Hero ability · G |
|---|---|---|
| Kai | Pressure sphere | Lift and throw people, vehicles or objects. In Battle, briefly lift a rival. |
| Ember | Fireball | Nova hits enemies within 16 metres. In Battle it hits the closest rival. |
| Volt | Lightning ball | Dash up to 24 metres, stopping at obstacles. |
| Marin | Waterball | Tide restores 45 stamina. Outside Battle it also heals 25 health and extinguishes nearby fires. |

Tap Blast for a quick shot. Hold and release for a moving sphere. At full charge, after 1.25 seconds, it costs 30 XP and travels up to 240 metres in solo or Co-op, or 130 metres in Battle. You can raise your shield before impact. Each hero has a distinct flight aura and shield.

## Solo rivals

The other three heroes patrol nearby and fight when they have a clear view of each other. Watch for their initials on the map and their names over the city. Walk or run with powers off to stay hidden. Flying, using a shield or showing powers can give you away. The weather display shows when you are hidden, visible or spotted. A defeated rival returns after 13 seconds. Switching heroes hands your previous hero to a bot.

In Co-op the squad spawns over Central. Work together on three-minute alien and meteor waves. The server tracks shared targets, current health and wave wins. Every active player receives a victory reward. See your team on the map and use the orange emergency marker to regroup. Wave time continues in menus. Traffic, civilian encounters, building damage, street jobs and individual needs run locally. In solo you can press **X** or **Swap** at any time to switch between all four heroes. Your stats, location and wallet stay with you. Your ID remembers the last solo hero separately from room selection.

## Battle

Fight any of the other three heroes. Tap **Face** or press **T** to aim at the nearest opponent. Hold Blast for a more powerful hit. Fight and Punch work at close range. Hold Shield to block and lower it to attack. Press **M** or tap the radar for the live standings. Knockouts determine rank, with fewer outs breaking ties. Players respawn after four seconds with three seconds of protection. Scores last for this room visit. The room keeps running while menus are open.

Battle uses a separate city session for the fight. Jobs, civilians, vehicles and travel are available in solo and Co-op. Battle does not change solo health, wanted stars, structures or location. The player's cash carries over both ways.

## Potions

Earn cash in solo from jobs, cases and emergencies. Use **Save & exit**, then join any multiplayer room with the same ID. Tap **Potions** or press **B**. Each purchase takes effect immediately and deducts the price from your shared cash. Bank deposits stay separate. Restore refills up to 50 points. Boost adds 25 to both the current gauge and its maximum, up to 150 until leaving that room. Boosts persist through respawns.

| Potion | Restore | Boost |
|---|---|---|
| Health | $10 | $25 |
| XP | $8 | $25 |
| Stamina | $6 | $25 |

## Controls

|Action|Desktop|
|---|---|
|Look and zoom|Mouse, scroll wheel|
|Walk or fly|W A S D or arrows|
|Take off, hover or land|F|
|Ascend and descend|Space and C|
|Boost along the camera direction|Shift + W|
|Face current marker or rival|T|
|Solo hero picker|X|
|Multiplayer potions|B|
|Battle scores|M|
|Quick blast|Click or tap J|
|Charged blast|Hold the left mouse button or J and release|
|Protective field|Hold Q or right click|
|Hero ability, including Kai’s Lift and Throw|G|
|Hand combat and heavy impact|K and R|
|Join police or crew|1 or 2|
|Ride, enter, use, drive or leave|E|
|Taxi forward, reverse, steer, brake|W, S, A/D, Space|
|Map, controls and pause|M, H and P|
|Cursor capture|V|

On touch screens, move with the stick and drag the scene to turn. Tap Boost once to turn it on or off. Tap Blast for a quick shot, or hold it and slide your thumb to aim. Release at 1.25 seconds for a full sphere using 30 XP. Kai’s wave pushes loose objects in front of you. Tap the mission panel to face your destination. Tap the map to select a destination. Travel now jumps to the selected location. The map also lets you try a rare event immediately.

## Driving and encounters

Choose **Taxi shift** on the map, select **Travel now** and use **Drive taxi**. On a phone hold **Gas** and steer with the left stick. Use **Brake** to stop at the yellow pickup and drop-off rings. Hold **Reverse** to back up. The stick still controls speed when the pedals are released. A fare pays automatically at drop-off.

Police need at least one active wanted star to fire at Kai. Negative reputation alone does not cause pursuit. Another crime restarts the timer. Each 20 seconds of gameplay without a new crime removes one star, including time in a taxi or near officers. The countdown saves with your progress. Ordinary hits cost 2 health, or 3 at close range.

One member of each crew wears a jetpack. Watch for twin orange jets and a pilot who can follow you into the air. Hold **Blast** to see a moving guide and the predicted impact distance, then release. The path follows aim assistance and stops on surfaces. Quick taps also leave a fading trail.

## World

The first incident is at the bank. Approach a pedestrian and stand still to talk. Local reactions change with your reputation. Help officers stop the crew in red, or take the crew's job and fight officers in blue. Reputation and police attention respond to your choices. Taxi trips pay when you stop in the marked zone. A yellow taxi is parked near the bank and another near Volt Station. Approach a marked entrance on foot and use the interaction button. Rest at Cloud Nine, eat at Daylight Market and keep money safe at Meridian Bank. Changing weather and the day cycle run automatically. Pause to change the time or weather. Look for a friendly apparition in Central Park after 9 pm.

Completed progress, wallet, bank, stats and location are saved to your player ID. Pending changes are cached per ID on the device until synced. Unfinished events and fares do not carry over. This release has a bounded island, procedural scenery, simulated traffic and four accessible interiors. The bridge and far mountains are scenery. The city saves damage and repairs in progress. A saved passenger returns in free flight near the last location.

## Powers and stamina

Hover and ordinary flight are free. Boosted flight uses 12 stamina per second and sprinting uses 6. A regular strike costs 9 stamina and a heavy punch costs 24 stamina plus 10 XP. Shield, Lift and Blast also spend XP. Both gauges replenish during a break. Taxi fares award 20 XP, police and crew jobs award 35, and stopping an emergency awards 60. Each base gauge holds up to 100.

As Kai, aim for the mint Lift label. Press G or tap Lift to pick up a person, car or crate within 46 metres. Use it again to throw. Aircraft have a 92 metre lift range. Holding an object drains XP. Hurting civilians lowers reputation and attracts police. Knocked-down civilians recover over time.

## Air traffic

Three helicopters and two airplanes circle the city. Use the map to track a flight or select Ride now. You can also fly within 19 metres and press E or tap Ride. Your hero sits on the helicopter step or airplane wing while you look around. The pilot flies the route. Press E or F, or tap Leave, to hover nearby. As Kai, lift an aircraft for 24 XP, then throw it with G or Blast. Damaged aircraft smoke, fall when disabled and are replaced after impact.

## Building damage

The 684 buildings have independent integrity. Heavy impacts can start a fire. Storms and rain slow burning. A collapsed building leaves rubble and its services close during repairs. Reconstruction takes about two minutes of outdoor game time and waits until you move clear.

## Production

Apply the database migrations in order, first `source/online.sql` for a new database and then `source/battles.sql` for Battle and potions. Existing 1.6 databases need only the second migration. The server tracks Battle health, KOs, room limits and purchase receipts. This is casual play. Movement, solo earnings and aim originate in the browser.

Run Blender 4.3 in background mode from this folder with the script source/kai.py to rebuild the compressed, indexed 14-part character mesh. Cities, sky, vehicles, NPCs, effects and audio are generated at runtime. The original title illustration is encoded as WebP. Three.js, DM Mono and Space Grotesk retain their licenses in vendor. The open-source [Storm Passage](https://github.com/heldeneye/storm-passage) project was a reference for chase cameras, weather and encounters.
