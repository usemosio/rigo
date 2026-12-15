// Built-in actors by name (used by the CLI's --cast swap). Custom actors need no entry here.
export const CATALOG: Record<string, { name: string; factory: string }> = {
  'mosio.grandpa@1': { name: 'grandpa', factory: 'grandpa' },
  'mosio.stickman@1': { name: 'stickman', factory: 'stickman' },
  'mosio.beanVendor@1': { name: 'beanVendor', factory: 'beanVendor' },
}
export const byName = (name: string) => Object.entries(CATALOG).find(([, v]) => v.name === name)
