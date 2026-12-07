import type { Vertex } from '$lib/geometry';

/** Normalized coordinates in the unit square, measured from the top left. */
export type Point = Readonly<Vertex>;

export const GLYPH_COLUMNS = ['left', 'center', 'right'] as const;
export const GLYPH_ROWS = ['top', 'midline', 'baseline', 'descender'] as const;
export type Column = (typeof GLYPH_COLUMNS)[number];
export type Row = (typeof GLYPH_ROWS)[number];
export type GlyphFrame = Readonly<Record<Column | Row, number>>;

export type Anchor = { column: Column; row: Row };
export type Stroke = { to: Anchor };
export type Path = { start: Anchor; strokes: readonly [Stroke, ...Stroke[]] };
