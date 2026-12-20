# Updraft

An original solo, co-op and four-player PvP 3D browser game set in Utropolis, from EasyABC Games.

[Play Updraft 2.2](https://wj2195.github.io/EasyABC/games/updraft/?v=22)

## Start

Serve this folder over HTTPS or localhost and open its index. Use a current browser with DecompressionStream, Web Audio and ES modules. WebGL 2 gives the best results. If it is unavailable, the game switches to a lower-resolution software renderer with reduced visual effects. The game includes Three.js r180 and both typefaces locally. Audio is generated during play. Auto quality adapts to frame rate. Phones open in landscape. The game requests fullscreen and orientation lock when you enter the city. It rotates the game view itself if your browser keeps the display in portrait.

## Accounts and squads

Choose **Sign in** and then **Create ID** the first time. Choose a public player ID and a private password you can remember. No email is collected, so there is no password reset. Your browser remembers your session across visits. Sign out before sharing a device. Clearing site data, using private browsing or losing the session may require another sign-in. Use the same ID on another device. If a previous local game exists, you can transfer it to a new account when prompted. Choose **Save & exit** and wait for the title before switching devices. If an older device tries to overwrite a newer save, reload to use the latest cloud version.

Under **Create room**, pick **Battle** for PvP or **Co-op** for shared emergencies. Share the eight-character code with up to three friends. Each friend signs into their own ID, enters the code and selects **Join room**. Pick an available hero and press **Fly as**. There is no ready check. Friends may join in flight. Everyone can keep playing if the creator leaves. Use **Save & leave room** to release the slot. A disconnected slot expires after 55 seconds.

| Hero | Charged blast | G ability | F ability |
|---|---|---|---|
| Kai | Pressure sphere | Lift strikes and grabs a rival. Aim again to throw. | Recall sends a pressure pulse and marks your location. Tap again within 8 seconds to return. |
| Ember | Fireball | Nova ignites a 16 m ring around the target. | Volley converges on the target in a single explosion. |
| Volt | Lightning ball | Dash zaps the target and moves you forward up to 24 m. | Surge hits with lightning and boosts movement and firing speed for 5 seconds. |
| Marin | Waterball | Tide hits with a wave and restores 45 stamina. Outside Battle it also heals 25 HP and puts out nearby fires. | Mist hits with water and hides you for 5 seconds. Attacking or shielding breaks the cloak. |
| Aegis | Shield disc | Prison hits and traps a target for 4 seconds, or 3 in Battle. | Reflect strikes and returns incoming hits for 5 seconds while you keep firing. |

**Both power buttons auto-lock.** Aim near an exposed enemy and press **G** or **F**. On a phone, hold and drag either power to move the targeting brackets. Movement cannot dodge the cast. Walls, disguise and spawn protection prevent a lock. Most locks reach 95 m. Lift reaches rivals within 46 m. With no target, you can still use movement, healing and defensive effects. Throw and Return finish their original casts.

**Hold Shield** to absorb 75% of the damage. Aegis absorbs 100% and returns it to the attacker once. Active shields resist Lift and Prison.

**Blast explodes on impact.** The radius grows from 5 to 12 m with charge. Damage drops toward the edge and solid walls provide cover. Bystanders and nearby vehicles can get caught in an explosion. Your own blast and co-op allies are exempt from splash damage.

**Aim ahead of a moving target with Blast.** Tap Blast for a quick shot. Hold and release for a slower projectile. At full charge, after 1.25 seconds, it costs 30 XP and reaches 240 metres in solo or Co-op, or 130 metres in Battle. The guide previews what is in the path now. After release, shots fly straight. Dodge sideways, change altitude, use a shield or take cover. A different person can cross the path and intercept the shot. Punches also give you time to get clear. Mist hides your position but you can still get hit.

## Sky rift

In solo, open **Pause → Alien invasion** outdoors or choose **Alien invasion** on the map. The first automatic emergency is also an invasion. The three rival heroes keep duelling each other as they fight the aliens. They can dodge rockets, shield against lasers and take cover to recover. If you attack a rival, expect them to retaliate while you are visible. Tap the mission panel or press **T** to turn towards an alien. Red lines warn of a laser or rocket attack. Change altitude, step behind a tower or raise your shield. Aegis can use Reflect to send the damage back.

You have 4 minutes and 45 seconds to defeat 30 aliens across three waves. Razorwings dive from the rift, Bombardiers fire rockets and Vault stalkers leap between streets. Giant Crown beasts join waves two and three. Their attacks can ignite buildings and bring them down. Each wave break restores up to 18 health and 35 XP. Close the rift for $640, 30 reputation and up to 60 XP.

## Solo rivals

Three of the other heroes choose whom to fight based on sight, distance, health and recent attacks. They can lead shots, fly in pursuit, sidestep, flank a shield and use both abilities. A wounded hero may retreat behind a building and disguise themselves as a pedestrian while recovering. A disguise hides their name and map marker. Watch for their initials on the map and their names over the city. Walk or run with powers off to stay hidden. Flying, using a shield or showing powers can give you away. The weather display shows when you are hidden, visible or spotted. A defeated rival returns after 13 seconds. Switching heroes hands your previous hero to a bot.

In Co-op the squad spawns over Central. Work together on three-minute alien and meteor waves. The server tracks shared targets, current health and wave wins. Every active player receives a victory reward. See your team on the map and use the orange emergency marker to regroup. Wave time continues in menus. Traffic, civilian encounters, building damage, street jobs and individual needs run locally. In solo you can press **X** or **Swap** at any time to switch between all five heroes. Your stats, location and wallet stay with you. Your ID remembers the last solo hero separately from room selection.

## Battle

Fight up to three other players. Have everyone refresh to version 2.2 for the updated combat rules. Tap **Face** or press **T** to turn toward the nearest visible opponent once. Keep aiming as they move. Hold Blast for a more powerful hit. Use Punch at close range or press K on a keyboard for a quick strike. Hold Shield to reduce damage and lower it to attack. Press **M** or tap the radar for the live standings. Knockouts determine rank, with fewer outs breaking ties. Players respawn after four seconds with three seconds of protection. Scores last for this room visit. The room keeps running while menus are open.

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
|Take off or rise|Space or Up on mobile. Release to hover.|
|Descend or land|Hold C or Down on mobile until you touch down.|
|Second hero power|F|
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

On touch screens, move with the stick and drag the scene to turn. Tap Boost once to turn it on or off. Tap **Fly** below Boost to take off or **Land** to descend. Tap Fly during descent to hover again. The second power appears under the first on the right. Kai has Recall under Lift, Ember has Volley under Nova, Volt has Surge under Dash, Marin has Mist under Tide and Aegis has Reflect under Prison. Tap Blast for a quick shot. You can hold Blast or either power button, drag to aim and release to cast. Release at 1.25 seconds for a full shot using 30 XP. Kai’s wave pushes loose objects in its path. Tap the mission panel to face your destination. Tap the map to select a destination. Travel now jumps to the selected location. The map also lets you try a rare event immediately.

## Driving and encounters

Choose **Taxi shift** on the map, select **Travel now** and use **Drive taxi**. On a phone hold **Gas** and steer with the left stick. Use **Brake** to stop at the yellow pickup and drop-off rings. Hold **Reverse** to back up. The stick still controls speed when the pedals are released. A fare pays automatically at drop-off.

Police need at least one active wanted star to fire at Kai. Negative reputation alone does not cause pursuit. Another crime restarts the timer. Each 20 seconds of gameplay without a new crime removes one star, including time in a taxi or near officers. The countdown saves with your progress. Ordinary hits cost 2 health, or 3 at close range.

One member of each crew wears a jetpack. Watch for twin orange jets and a pilot who can follow you into the air. Hold **Blast** to see a moving guide and the predicted impact distance, then release. The path follows the reticle and stops on surfaces. Quick taps also leave a fading trail.

## World

The first incident is at the bank. Approach a pedestrian and stand still to talk. Local reactions change with your reputation. Help officers stop the crew in red, or take the crew's job and fight officers in blue. Reputation and police attention respond to your choices. Taxi trips pay when you stop in the marked zone. A yellow taxi is parked near the bank and another near Volt Station. Approach a marked entrance on foot and use the interaction button. Rest at Cloud Nine, buy food for health and stamina at Daylight Market and keep money safe at Meridian Bank. Changing weather and the day cycle run automatically. Pause to change the time or weather. Look for a friendly apparition in Central Park after 9 pm.

Completed progress, wallet, bank, stats and location are saved to your player ID. Pending changes are cached per ID on the device until synced. Unfinished events and fares do not carry over. This release has a bounded island, procedural scenery, simulated traffic and four accessible interiors. The bridge and far mountains are scenery. The city saves damage and repairs in progress. A saved passenger returns in free flight near the last location.

## Powers and stamina

Hover and ordinary flight are free. Boosted flight uses 12 stamina per second and sprinting uses 6. A regular strike costs 9 stamina and a heavy punch costs 24 stamina plus 10 XP. Shield, Lift and Blast also spend XP. Both gauges replenish during a break. Taxi fares award 20 XP, police and crew jobs award 35, and stopping an emergency awards 60. Each base gauge holds up to 100.

As Kai, aim for the mint Lift label. Press G or tap Lift to lift a rival, person, car or crate within 46 metres. Once you catch someone, aim along the dotted arc and use Throw or Blast before they break free. Raise Shield to escape a grip. Co-op teammates are protected. Aircraft have a 92 metre lift range. Holding an object drains XP. Hurting civilians lowers reputation and attracts police. Knocked-down civilians recover over time.

## Air traffic

Three helicopters and two airplanes circle the city. Use the map to track a flight or select Ride now. You can also fly within 19 metres and press E or tap Ride. Your hero sits on the helicopter step or airplane wing while you look around. The pilot flies the route. Press E or tap Leave, to hover nearby. As Kai, lift an aircraft for 24 XP, then throw it with G or Blast. Damaged aircraft smoke, fall when disabled and are replaced after impact.

## Building damage

The 684 buildings have independent integrity. Heavy impacts can start a fire. Storms and rain slow burning. A collapsed building leaves rubble and its services close during repairs. Reconstruction takes about two minutes of outdoor game time and waits until you move clear.

## Testing

Run `node --test source/combat.test.mjs` with Node 22 or later. These offline checks use the game simulation and a pair of simulated Battle clients. No player accounts are needed.

## Production

Apply the database migrations in order, starting with `source/online.sql` for a new database, followed by `source/battles.sql` for Battle and potions. The private database migration history also contains the Updraft 2.0 Aegis and 2.2 combat migrations. They add the fifth hero, Prison, Reflect, splash damage and lock-on powers to rooms. Skip migrations already applied. The server tracks Battle health, KOs, room limits and purchase receipts. This is casual play. Movement, solo earnings and aim originate in the browser.

Run Blender 4.3 in background mode from this folder with the script source/kai.py to rebuild the compressed, indexed 14-part character mesh. Rebuild Aegis and his portrait with `UPDRAFT_FORM=aegis blender -b -P source/portraits.py`. Cities, alien creatures, sky, vehicles, NPCs, effects and audio are generated at runtime. The original title illustration is encoded as WebP. Three.js, DM Mono and Space Grotesk retain their licenses in vendor. The open-source [Storm Passage](https://github.com/heldeneye/storm-passage) project was a reference for chase cameras, weather and encounters.
