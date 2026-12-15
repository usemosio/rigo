export type Args = { pos: string[]; opt: Record<string, string> }
export function parseArgs(argv: string[]): Args {
  const pos: string[] = [], opt: Record<string, string> = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith('--')) { const [k, v] = a.slice(2).split('='); if (v !== undefined) opt[k] = v; else if (argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) opt[k] = argv[++i]; else opt[k] = 'true' }
    else pos.push(a)
  }
  return { pos, opt }
}
