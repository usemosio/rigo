// Node module hook: any import of the grandpa actor (recipe or adapter) throws, as if it were deleted.
import { register } from 'node:module'
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  const r = await next(spec, ctx)
  if (/\\/actors\\/grandpa\\//.test(r.url)) throw new Error('grandpa module is blocked in this process: ' + r.url)
  return r
}`))
