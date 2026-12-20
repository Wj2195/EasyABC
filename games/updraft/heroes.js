export const heroes=[
 {file:'kai',name:'Kai',power:'Force',skill:'Lift',ability:'Strike and lift a rival. Aim at a person or object to lift it instead. Aim again to throw. Shield breaks a rival’s grip.',ball:'Pressure sphere',blast:'Pressure wave',hint:'Push loose objects near the impact.',
   extra:'Recall',cost:16,wait:12,detail:'Hit with a pressure pulse and mark your position. Tap again within 8 seconds to return.',color:0x72ffe6,ink:'#72ffe6'},
 {file:'ember',name:'Ember',power:'Fire',skill:'Nova',ability:'Ignite a 16-metre fire ring around the locked enemy.',ball:'Fireball',blast:'Solar flare',hint:'A direct impact can ignite buildings.',
   extra:'Volley',cost:22,wait:6,detail:'Three flames converge on your target in one explosive hit.',color:0xff692e,ink:'#ff9863'},
 {file:'volt',name:'Volt',power:'Lightning',skill:'Dash',ability:'Zap the target and dash forward up to 24 metres, stopping at walls.',ball:'Lightning ball',blast:'Lightning bolt',hint:'A direct hit can stun city enemies.',
   extra:'Surge',cost:20,wait:12,detail:'Strike with lightning. Move faster and recover faster between blasts for 5 seconds.',color:0xb482ff,ink:'#cfadff'},
 {file:'marin',name:'Marin',power:'Water',skill:'Tide',ability:'Strike with a wave and restore 45 stamina. Also heal 25 health and put out nearby fires outside Battle.',ball:'Waterball',blast:'Tidal surge',hint:'Knock enemies back and put out fires at the point of impact.',
   extra:'Mist',cost:18,wait:11,detail:'Hit with water, then vanish from rival sight and radar for 5 seconds. Attacking or shielding reveals you. Shots can still connect.',color:0x31bcff,ink:'#74d5ff'},
 {file:'aegis',name:'Aegis',power:'Shield',skill:'Prison',ability:'Strike and trap your target in a steel cube for 4 seconds, or 3 in Battle. A raised shield resists the cage.',ball:'Shield disc',blast:'Shield blast',hint:'A charged shield flies farther and hits harder.',
   extra:'Reflect',cost:24,wait:13,detail:'Slam your target and reflect incoming damage for 5 seconds while moving and firing. Holding Shield also reflects attacks.',color:0xffc34a,ink:'#ffd77d'}
]
export const heroOf=g=>heroes[g.hero]||heroes[0]
