import { describe, expect, it } from 'vitest';
import { drawGrapheme, drawTextSign, generateWritingSystem } from './writing_system';
import {
  crowdedRun,
  hasPinchedCounter,
  inkFootprint,
  MAX_CROWDED_RUN,
  spacingPenalty,
} from './stroke_spacing';

const point = (x: number, y: number) => ({ x, y });

describe('ink at text size', () => {
  it('allows an open apex and a crossing, and detects sustained tracking and self-retracing', () => {
    const apex = [[point(0.1, 0.8), point(0.5, 0.1), point(0.9, 0.8)]];
    const crossed = [
      [point(0.1, 0.1), point(0.9, 0.9)],
      [point(0.1, 0.9), point(0.9, 0.1)],
    ];
    expect(spacingPenalty(apex)).toBe(0);
    expect(spacingPenalty(crossed)).toBe(0);
    const near = [
      [point(0.3, 0.15), point(0.3, 0.9)],
      [point(0.32, 0.15), point(0.36, 0.9)],
    ];
    expect(crowdedRun(near)).toBeGreaterThan(0.5);
    expect(crowdedRun([[...near[0], ...near[1].toReversed()]])).toBeGreaterThan(0.5);
    expect(crowdedRun([near[0]])).toBeLessThan(MAX_CROWDED_RUN);
  });

  it('spots pinched counters and treats shifted copies as the same letter', () => {
    const box = (left: number, size: number) => [
      [
        point(left, 0.2),
        point(left + size, 0.2),
        point(left + size, 0.2 + size),
        point(left, 0.2 + size),
        point(left, 0.2),
      ],
    ];
    expect(hasPinchedCounter(box(0.25, 0.15))).toBe(true);
    expect(hasPinchedCounter(box(0.25, 0.45))).toBe(false);
    expect(inkFootprint(box(0.1, 0.35))).toEqual(inkFootprint(box(0.4, 0.35)));
  });

  it.each(['basalt', 'reed', 'sea'])(
    'keeps every generation and all 90 syllables open for %s',
    (seed) => {
      const system = generateWritingSystem(seed, {
        type: 'abugida',
        medium: 'stone',
        generations: 2,
        pictographs: true,
      });
      system.history.forEach((era, stage) => {
        for (const i of era.forms.keys())
          expect(spacingPenalty(drawGrapheme(system, i, stage))).toBe(0);
      });
      for (let i = 0; i < 90; i++) expect(spacingPenalty(drawTextSign(system, i))).toBe(0);
    },
  );
});
