// Bundles the Rigo layer (installed @usemosio/rigo + three) into shared/rigo-busri.js for the Mosio scene.
import fs from 'node:fs'
import { build } from 'esbuild'
await build({ entryPoints: ['src/main.ts'], bundle: true, format: 'iife', target: 'es2022', outfile: 'shared/rigo-busri.js', loader: { '.json': 'json' }, legalComments: 'eof', logLevel: 'warning' })
console.log('built shared/rigo-busri.js', (fs.statSync('shared/rigo-busri.js').size / 1e6).toFixed(2), 'MB')
