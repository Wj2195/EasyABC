export const heroes=[
 {file:'kai',name:'Kai',power:'Force',skill:'Lift',ability:'Catch a rival, person or object, then aim and throw. Shield breaks a rival’s grip.',ball:'Pressure sphere',blast:'Pressure wave',hint:'Push loose objects near the impact.',
   extra:'Recall',cost:16,wait:12,detail:'Mark your position. Tap again within 8 seconds to return.',color:0x72ffe6,ink:'#72ffe6'},
 {file:'ember',name:'Ember',power:'Fire',skill:'Nova',ability:'A short wind-up releases a fire ring within 16 metres. In Battle it hits the nearest exposed rival.',ball:'Fireball',blast:'Solar flare',hint:'A direct impact can ignite buildings.',
   extra:'Volley',cost:22,wait:6,detail:'Fire three separate fireballs in a fan. Aim the middle one with the reticle.',color:0xff692e,ink:'#ff9863'},
 {file:'volt',name:'Volt',power:'Lightning',skill:'Dash',ability:'Flash forward up to 24 metres without crossing walls.',ball:'Lightning ball',blast:'Lightning bolt',hint:'A direct hit can stun city enemies.',
   extra:'Surge',cost:20,wait:12,detail:'Move faster and recover faster between blasts for 5 seconds.',color:0xb482ff,ink:'#cfadff'},
 {file:'marin',name:'Marin',power:'Water',skill:'Tide',ability:'Restore 45 stamina. Also heal 25 health and put out nearby fires outside Battle.',ball:'Waterball',blast:'Tidal surge',hint:'Knock enemies back and put out fires at the point of impact.',
   extra:'Mist',cost:18,wait:11,detail:'Vanish from rival sight and radar for 5 seconds. Attacking or shielding reveals you. Shots can still connect.',color:0x31bcff,ink:'#74d5ff'},
 {file:'aegis',name:'Aegis',power:'Shield',skill:'Prison',ability:'Auto-locks the enemy in gold brackets within 95 m. The steel cube traps them instantly for 4 seconds, or 3 seconds in Battle. Shields and walls prevent a lock.',ball:'Shield disc',blast:'Shield blast',hint:'A charged shield flies farther and hits harder.',
   extra:'Reflect',cost:24,wait:13,detail:'Return incoming attacks to their source for 5 seconds. You can keep moving and firing.',color:0xffc34a,ink:'#ffd77d'}
]
export const heroOf=g=>heroes[g.hero]||heroes[0]
