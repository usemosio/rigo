// Repository helper: re-exports the shipped CLI builder; ROOT = repository root.
import path from 'node:path'
import { fileURLToPath } from 'node:url'
export { build, loadShot, type BuildOptions, type BuiltPage } from '../src/cli/build.ts'
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
