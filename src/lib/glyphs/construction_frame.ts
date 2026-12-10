import { RNG } from '@ironarachne/rng';
import { GLYPH_COLUMNS, GLYPH_ROWS } from './glyph_types';
import type { Anchor, GlyphFrame, Path, Point } from './glyph_types';

export const DEFAULT_GLYPH_FRAME: GlyphFrame = Object.freeze({
  left: 0.15,
  center: 0.5,
  right: 0.85,
  top: 0.1,
  midline: 0.4,
  baseline: 0.7,
  descender: 0.9,
});

function axisMetrics(frame: GlyphFrame, names: readonly (keyof GlyphFrame)[], maxJitter: number) {
  const positions = names.map((name) => frame[name]);
  return positions.map((position, i) => {
    const previous = positions[i - 1] ?? -Infinity;
    const next = positions[i + 1] ?? Infinity;
    if (!Number.isFinite(position) || position < 0 || position > 1 || position <= previous) {
      throw new RangeError(
        `Invalid glyph frame metric ${names[i]}: expected increasing values in [0, 1]`,
      );
    }
    const nearestGap = Math.min(position - previous, next - position);
    const radius = Math.min(maxJitter, position, 1 - position, nearestGap / 4);
    return { position, radius };
  });
}

/** Resolve one pen-down polyline per path, sampling each shared anchor exactly once. */
export function resolveGlyphSkeleton(
  frame: GlyphFrame,
  paths: readonly Path[],
  seed: string | RNG,
  maxJitter = 0,
): Point[][] {
  if (!Number.isFinite(maxJitter) || maxJitter < 0) {
    throw new RangeError('Glyph jitter must be finite and non-negative');
  }
  const columns = axisMetrics(frame, GLYPH_COLUMNS, maxJitter);
  const rows = axisMetrics(frame, GLYPH_ROWS, maxJitter);
  const rng = typeof seed === 'string' ? new RNG(seed) : seed;
  const points = rows.map((row) =>
    columns.map((column) => ({
      x: column.position + rng.float(-column.radius, column.radius),
      y: row.position + rng.float(-row.radius, row.radius),
    })),
  );
  const pointAt = ({ column, row }: Anchor) =>
    points[GLYPH_ROWS.indexOf(row)][GLYPH_COLUMNS.indexOf(column)];
  return paths.map(({ start, strokes }) => [
    pointAt(start),
    ...strokes.map(({ to }) => pointAt(to)),
  ]);
}
