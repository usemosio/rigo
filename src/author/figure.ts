// Serializable description of a procedural figure. The generic figure renderer (`@usemosio/rigo/figure`) builds
// geometry from it; custom renderers may read it too. All sizes are meters and derive from the same measurements
// as the rig, so resizing the head moves eyes, glasses, hair and hijab with it.
export type Color = string
export type PatternKind = 'plain' | 'plaid' | 'check' | 'stripes' | 'dots' | 'batik' | 'floral' | 'knit'
export type Pattern = { readonly kind: PatternKind; readonly colors?: readonly Color[]; readonly scale?: number }
/** Rendering technique for materials: lit PBR, cel/toon bands, unlit flat colour, matte clay with fingerprints, faceted low-poly. */
export type Shading = 'standard' | 'toon' | 'flat' | 'clay' | 'lowpoly'
export type MaterialSpec = { readonly color: Color; readonly pattern?: Pattern; readonly roughness?: number; readonly metalness?: number; readonly emissive?: Color; readonly shading?: Shading }
/** How limbs are drawn: soft tubes, constant-width ink strokes, rigid segments, or nothing (draw them in a part). */
export type LimbStyle = 'tube' | 'stroke' | 'segments' | 'none'

export type EyeStyle = 'cartoon' | 'dot' | 'sleepy' | 'almond' | 'none'
export type FaceSpec = {
  readonly eyes: { readonly style: EyeStyle; readonly size: number; readonly spacing: number; readonly height: number; readonly iris: Color; readonly lashes: boolean }
  readonly brows: { readonly style: 'thick' | 'thin' | 'none'; readonly color: Color }
  readonly nose: { readonly style: 'button' | 'long' | 'none'; readonly color?: Color }
  readonly mouth: { readonly style: 'cartoon' | 'line' | 'none'; readonly lip: Color; /** Mouth height below the eyes, in head units (default 0.42). */ readonly drop?: number }
  readonly cheeks: { readonly blush: boolean; readonly color: Color }
  readonly ears: boolean
}

/** A part attached to a semantic anchor. `kind` selects a built-in or custom part builder (definePart). */
export type PartSpec = { readonly kind: string; readonly attach?: string; readonly params?: Readonly<Record<string, unknown>> }

export type FigureSpec = {
  readonly version: 1
  readonly head: { readonly radius: number; readonly scale: readonly [number, number, number]; readonly shape: 'sphere' | 'box' | 'bean' | 'none' ; /** Material of the head: 'skin' (default for round heads) or 'top' (default for box heads, e.g. a robot shell). */ readonly material?: 'skin' | 'top' }
  readonly skin: MaterialSpec
  readonly torso: {
    readonly shape: 'pear' | 'barrel' | 'column' | 'box' | 'bean' | 'stroke' | 'none'; readonly radius: number; readonly depth: number; readonly material: string
    /** Custom silhouette: [u, k] pairs, u = 0 (hips) … 1 (shoulders), k = radius multiplier. Overrides `shape`. */
    readonly profile?: readonly (readonly [number, number])[]
    /** Rolled collar colour at the neckline (opt-in). */
    readonly collar?: Color
    /** Buttons down the front (opt-in). */
    readonly buttons?: { readonly count: number; readonly color: Color }
  }
  readonly arms: { readonly radius: number; readonly sleeve: 'long' | 'short' | 'none'; readonly material: string; readonly hand: 'cartoon' | 'mitten' | 'claw' | 'articulated' | 'none'; readonly handSize: number; readonly style?: LimbStyle }
  readonly legs: { readonly radius: number; readonly style: 'pants' | 'shorts' | 'sarong' | 'skirt' | 'long-skirt' | 'robot' | 'none'; readonly material: string; readonly shoe: MaterialSpec | null; readonly limb?: LimbStyle }
  /** How the figure is drawn: 3D meshes (default) or a flat 2D ink card facing the camera. */
  readonly render?: 'mesh' | 'card'
  /** Card drawing style and costume (render 'card'). */
  readonly card?: { readonly style?: 'ink' | 'classic'; readonly costume?: Readonly<Record<string, unknown>> }
  /** Default shading for every material of the figure (and of parts that call ctx.material). */
  readonly shading?: Shading
  /** Geometry detail multiplier (1 = default; 0.2–0.4 gives faceted low-poly shapes). */
  readonly detail?: number
  /** Ink used by stroke limbs/torso. */
  readonly stroke?: { readonly color: Color; readonly width: number }
  readonly face: FaceSpec
  readonly materials: Readonly<Record<string, MaterialSpec>>
  readonly parts: readonly PartSpec[]
  readonly outline?: { readonly color: Color; readonly width: number }
}

export const isFigure = (x: unknown): x is FigureSpec => !!x && typeof x === 'object' && (x as FigureSpec).version === 1 && !!(x as FigureSpec).head
