// Asset imports for shots, parts and sets. `rigo` bundles these files inline (data URLs) and fingerprints them in the
// render provenance. Enable with: /// <reference types="@usemosio/rigo/assets" />  (or "types": ["@usemosio/rigo/assets"]).
declare module '*.png' { const url: string; export default url }
declare module '*.jpg' { const url: string; export default url }
declare module '*.jpeg' { const url: string; export default url }
declare module '*.gif' { const url: string; export default url }
declare module '*.webp' { const url: string; export default url }
declare module '*.avif' { const url: string; export default url }
declare module '*.svg' { const url: string; export default url }
declare module '*.glb' { const url: string; export default url }
declare module '*.gltf' { const url: string; export default url }
declare module '*.ktx2' { const url: string; export default url }
declare module '*.hdr' { const url: string; export default url }
declare module '*.ttf' { const url: string; export default url }
declare module '*.otf' { const url: string; export default url }
declare module '*.woff' { const url: string; export default url }
declare module '*.woff2' { const url: string; export default url }
declare module '*.wav' { const url: string; export default url }
declare module '*.mp3' { const url: string; export default url }
declare module '*.ogg' { const url: string; export default url }
