export const heroes=[
 {file:'kai',name:'Kai',power:'Force',blast:'Pressure wave',hint:'Charge to sweep loose objects and enemies forward.',color:0x72ffe6,ink:'#72ffe6'},
 {file:'ember',name:'Ember',power:'Fire',blast:'Solar flare',hint:'Detonate a fireball at impact. It can ignite buildings.',color:0xff692e,ink:'#ff9863'},
 {file:'volt',name:'Volt',power:'Lightning',blast:'Chain lightning',hint:'Arc between nearby enemies and briefly stun them.',color:0xb482ff,ink:'#cfadff'},
 {file:'marin',name:'Marin',power:'Water',blast:'Tidal surge',hint:'Sweep enemies back and put out fires near impact.',color:0x31bcff,ink:'#74d5ff'}
]
export const heroOf=g=>heroes[g.hero]||heroes[0]
