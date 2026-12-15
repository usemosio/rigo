// Public entry of the library (no DOM, no Three.js): evaluator, author API, built-in recipes, fixture scene.
export * from './core/index.ts'
export * from './shot.ts'
export { grandpa, type GrandpaOptions } from './actors/grandpa/recipe.ts'
export { stickman, type StickmanOptions } from './actors/stickman/recipe.ts'
export { beanVendor, type BeanVendorOptions } from './actors/beanVendor/recipe.ts'
export { cupScene as cupSceneFromFixtures, CUP_HANDLE_LOCAL, type Fixtures, type CupScene } from './scenes/fixtureCup.ts'
export { character, defineAnatomy, getAnatomy, humanoidProportions, HUMANOID, ROLLER, FIGURE_RENDERER, type CharacterSpec, type Anatomy, type Garment } from './author/character.ts'
export type { FigureSpec, FaceSpec, PartSpec, MaterialSpec, Pattern, PatternKind, Color } from './author/figure.ts'
