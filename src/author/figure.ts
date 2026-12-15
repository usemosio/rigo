// Serializable description of a procedural figure. The generic figure renderer (`@usemosio/rigo/figure`) builds
// geometry from it; custom renderers may read it too. All sizes are meters and derive from the same measurements
// as the rig, so resizing the head moves eyes, glasses, hair and hijab with it.
export type Color = string
export type PatternKind = 'plain' | 'plaid' | 'check' | 'stripes' | 'dots' | 'batik' | 'floral' | 'knit'
export type Pattern = { readonly kind: PatternKind; readonly colors?: readonly Color[]; readonly scale?: number }
export type MaterialSpec = { readonly color: Color; readonly pattern?: Pattern; readonly roughness?: number; readonly metalness?: number; readonly emissive?: Color }

export type EyeStyle = 'cartoon' | 'dot' | 'sleepy' | 'none'
export type FaceSpec = {
  readonly eyes: { readonly style: EyeStyle; readonly size: number; readonly spacing: number; readonly height: number; readonly iris: Color; readonly lashes: boolean }
  readonly brows: { readonly style: 'thick' | 'thin' | 'none'; readonly color: Color }
  readonly nose: { readonly style: 'button' | 'long' | 'none'; readonly color?: Color }
  readonly mouth: { readonly style: 'cartoon' | 'line' | 'none'; readonly lip: Color }
  readonly cheeks: { readonly blush: boolean; readonly color: Color }
  readonly ears: boolean
}

/** A part attached to a semantic anchor. `kind` selects a built-in or custom part builder (definePart). */
export type PartSpec = { readonly kind: string; readonly attach?: string; readonly params?: Readonly<Record<string, unknown>> }

export type FigureSpec = {
  readonly version: 1
  readonly head: { readonly radius: number; readonly scale: readonly [number, number, number]; readonly shape: 'sphere' | 'box' | 'bean' | 'none' }
  readonly skin: MaterialSpec
  readonly torso: { readonly shape: 'pear' | 'barrel' | 'column' | 'box' | 'bean' | 'none'; readonly radius: number; readonly depth: number; readonly material: string }
  readonly arms: { readonly radius: number; readonly sleeve: 'long' | 'short' | 'none'; readonly material: string; readonly hand: 'cartoon' | 'mitten' | 'claw' | 'none'; readonly handSize: number }
  readonly legs: { readonly radius: number; readonly style: 'pants' | 'shorts' | 'sarong' | 'skirt' | 'long-skirt' | 'robot' | 'none'; readonly material: string; readonly shoe: MaterialSpec }
  readonly face: FaceSpec
  readonly materials: Readonly<Record<string, MaterialSpec>>
  readonly parts: readonly PartSpec[]
  readonly outline?: { readonly color: Color; readonly width: number }
}

export const isFigure = (x: unknown): x is FigureSpec => !!x && typeof x === 'object' && (x as FigureSpec).version === 1 && !!(x as FigureSpec).head
