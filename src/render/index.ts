// Browser entry (Three.js): adapter contract, runtime (seek-only clock), stage, page boot.
// Built-in adapters are separate entries (mosio-character/actors/<name>/three) so an app loads only what it casts.
export * from './adapter.ts'
export { mount, type Mounted, type FrameInfo } from './runtime.ts'
export { buildStage, type Stage } from './stage.ts'
export { boot } from './boot.ts'
export * as renderUtil from './util.ts'
