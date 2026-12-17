// Bundles the Rigo layer into shared/rigo-kopi.js as an ES module. three.js stays external, so Rigo's characters are
// made with the same three instance as the rest of the scene (Mosio's pinned three, through the import map).
import fs from 'node:fs'
import { build } from 'esbuild'
await build({ entryPoints: ['src/rigo.ts'], bundle: true, format: 'esm', target: 'es2022', outfile: 'shared/rigo-kopi.js', external: ['three', 'three/*'], loader: { '.json': 'json' }, legalComments: 'eof', logLevel: 'warning' })
console.log('built shared/rigo-kopi.js', (fs.statSync('shared/rigo-kopi.js').size / 1e6).toFixed(2), 'MB')
