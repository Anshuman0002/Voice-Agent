import {mkdirSync} from 'node:fs'
import {createBolo} from './server.mjs'
mkdirSync('data',{recursive:true})
createBolo('data/preview.sqlite').listen(5173,'127.0.0.1',()=>console.log('Bolo http://127.0.0.1:5173'))
