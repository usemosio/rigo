// Where to find each built-in recipe factory and its adapter module (paths relative to the project root).
// Custom actors are added by listing their modules in shot({ modules }) — no edit here is required.
export const CATALOG: Record<string, { name: string; recipe: string; factory: string; adapter: string }> = {
  'mosio.grandpa@1': { name: 'grandpa', recipe: 'src/actors/grandpa/recipe.ts', factory: 'grandpa', adapter: 'src/actors/grandpa/three.ts' },
  'mosio.stickman@1': { name: 'stickman', recipe: 'src/actors/stickman/recipe.ts', factory: 'stickman', adapter: 'src/actors/stickman/three.ts' },
  'mosio.beanVendor@1': { name: 'beanVendor', recipe: 'src/actors/beanVendor/recipe.ts', factory: 'beanVendor', adapter: 'src/actors/beanVendor/three.ts' },
}
export const byName = (name: string) => Object.entries(CATALOG).find(([, v]) => v.name === name)
