export const heroes=[
 {file:'kai',name:'Kai',power:'Force',skill:'Lift',ability:'Lift and throw objects or people. In Battle, launch a rival upward.',ball:'Pressure sphere',blast:'Pressure wave',hint:'Charge to sweep loose objects and enemies forward.',color:0x72ffe6,ink:'#72ffe6'},
 {file:'ember',name:'Ember',power:'Fire',skill:'Nova',ability:'Hit nearby enemies with a fire ring. Battle focuses it on the closest rival.',ball:'Fireball',blast:'Solar flare',hint:'Detonate a fireball at impact. It can ignite buildings.',color:0xff692e,ink:'#ff9863'},
 {file:'volt',name:'Volt',power:'Lightning',skill:'Dash',ability:'Flash forward up to 24 metres without crossing walls.',ball:'Lightning ball',blast:'Chain lightning',hint:'Arc between nearby enemies and briefly stun them.',color:0xb482ff,ink:'#cfadff'},
 {file:'marin',name:'Marin',power:'Water',skill:'Tide',ability:'Restore 45 stamina. Also heal 25 health and put out nearby fires outside Battle.',ball:'Waterball',blast:'Tidal surge',hint:'Sweep enemies back and put out fires near impact.',color:0x31bcff,ink:'#74d5ff'}
]
export const heroOf=g=>heroes[g.hero]||heroes[0]
