import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GLYPH_FRAME as frame,
  GLYPH_COLUMNS,
  GLYPH_ROWS,
  resolveGlyphSkeleton,
} from './index';
import type { Path } from './index';

const cross: Path[] = [
  {
    start: { column: 'center', row: 'top' },
    strokes: [
      { to: { column: 'center', row: 'midline' } },
      { to: { column: 'center', row: 'baseline' } },
    ],
  },
  {
    start: { column: 'left', row: 'midline' },
    strokes: [
      { to: { column: 'center', row: 'midline' } },
      { to: { column: 'right', row: 'midline' } },
    ],
  },
];

describe('resolveGlyphSkeleton', () => {
  it('resolves each pen path to exact normalized metrics by default', () => {
    expect(resolveGlyphSkeleton(frame, cross, 'cross')).toEqual([
      [
        { x: 0.5, y: 0.1 },
        { x: 0.5, y: 0.4 },
        { x: 0.5, y: 0.7 },
      ],
      [
        { x: 0.15, y: 0.4 },
        { x: 0.5, y: 0.4 },
        { x: 0.85, y: 0.4 },
      ],
    ]);
    expect(resolveGlyphSkeleton(frame, [], 'empty')).toEqual([]);
  });

  it('jitter preserves junctions across paths, path reordering and separate calls', () => {
    const points = resolveGlyphSkeleton(frame, cross, 'cross', 0.02);
    expect(points[0][1]).toEqual(points[1][1]);
    expect(points).toEqual(resolveGlyphSkeleton(frame, cross, 'cross', 0.02));
    expect(points).not.toEqual(resolveGlyphSkeleton(frame, cross, 'another cross', 0.02));
    expect(resolveGlyphSkeleton(frame, [...cross].reverse(), 'cross', 0.02)).toEqual(
      [...points].reverse(),
    );
    expect(resolveGlyphSkeleton(frame, [cross[1]], 'cross', 0.02)).toEqual([points[1]]);
  });

  it.each([0.001, 1])(
    'bounds each jittered intersection by the frame and requested maximum %s',
    (maxJitter) => {
      const custom = {
        left: 0,
        center: 0.01,
        right: 0.999,
        top: 0.001,
        midline: 0.5,
        baseline: 0.504,
        descender: 1,
      };
      const paths: Path[] = GLYPH_ROWS.map((row) => ({
        start: { column: 'left', row },
        strokes: [{ to: { column: 'center', row } }, { to: { column: 'right', row } }],
      }));
      // Tight neighbors, edges and the requested maximum each supply the tightest bound somewhere.
      const xLimits = [0, 0.01 / 4, 1 - custom.right];
      const yLimits = [custom.top, 0.004 / 4, 0.004 / 4, 0];
      for (const seed of ['ink', 'quill', 'reed', 'brush']) {
        const grid = resolveGlyphSkeleton(custom, paths, seed, maxJitter);
        for (const [r, row] of grid.entries()) {
          for (const [c, point] of row.entries()) {
            expect(Math.abs(point.x - custom[GLYPH_COLUMNS[c]])).toBeLessThanOrEqual(
              Math.min(maxJitter, xLimits[c]),
            );
            expect(Math.abs(point.y - custom[GLYPH_ROWS[r]])).toBeLessThanOrEqual(
              Math.min(maxJitter, yLimits[r]),
            );
          }
        }
      }
    },
  );

  it.each([
    { left: -0.01 },
    { right: 1.01 },
    { top: NaN },
    { baseline: Infinity },
    { midline: frame.top },
    { center: frame.right + 0.01 },
  ])('rejects invalid frame metrics %o', (change) => {
    expect(() => resolveGlyphSkeleton({ ...frame, ...change }, cross, 'bad')).toThrow(RangeError);
  });

  it.each([-0.1, NaN, Infinity])('rejects invalid jitter %s', (maxJitter) => {
    expect(() => resolveGlyphSkeleton(frame, cross, 'bad', maxJitter)).toThrow(RangeError);
  });
});
