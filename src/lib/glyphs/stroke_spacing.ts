import type { Point } from './glyph_types';
import type { CompositionZone, Drawing } from './script_types';

// A sign in a 24 px text cell has roughly a one-pixel pen. Leave at least
// another pixel of paper between strokes that follow each other for a while.
export const PEN_WIDTH = 0.046;
const step = 0.025;
const clearance = PEN_WIDTH + 1 / 24;

function samplePath(path: Point[]) {
  const samples = [];
  let travelled = 0;
  let next = step / 2;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (!length) continue;
    const dx = (b.x - a.x) / length,
      dy = (b.y - a.y) / length;
    while (next < travelled + length) {
      samples.push({ x: a.x + dx * (next - travelled), y: a.y + dy * (next - travelled), dx, dy });
      next += step;
    }
    travelled += length;
  }
  return samples;
}

/** Longest run of ink tracking a different stroke (or a return on the same stroke). */
export function crowdedRun(drawing: Drawing) {
  const paths = drawing.map(samplePath);
  let longest = 0;
  for (const path of paths) {
    let run = 0;
    for (const [i, a] of path.entries()) {
      const close = paths.some((other) =>
        other.some((b, j) => {
          if (path === other && Math.abs(i - j) * step < 2 * clearance) return false;
          // A crossing and a sharp apex are legible when their arms separate promptly.
          if (Math.abs(a.dx * b.dx + a.dy * b.dy) < 0.88) return false;
          const dx = a.x - b.x,
            dy = a.y - b.y;
          return dx * dx + dy * dy < clearance * clearance;
        }),
      );
      run = close ? run + step : 0;
      longest = Math.max(longest, run);
    }
  }
  return longest;
}

export const TEXT_GRID = 20;

export function inkFootprint(drawing: Drawing, centerHorizontally = true) {
  const cells = new Set<number>();
  // Like sampleSvg, measure each sign at its own horizontal bearing. The same
  // outline shifted to another grid column reads as the same letter in a word.
  const xs = drawing.flat().map((p) => p.x);
  const center = centerHorizontally ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0.5;
  const size = TEXT_GRID;
  const radius = (PEN_WIDTH * size) / 2;
  for (const path of drawing) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const distance = Math.hypot(dx, dy);
      if (!distance) continue;
      const ax = (a.x - center + 0.5) * size,
        ay = a.y * size;
      const bx = (b.x - center + 0.5) * size,
        by = b.y * size;
      // Test pixel centres against a capsule, including antialias coverage.
      const reach = radius + 0.35;
      for (
        let y = Math.max(0, Math.floor(Math.min(ay, by) - reach));
        y < Math.min(size, Math.max(ay, by) + reach);
        y++
      ) {
        for (
          let x = Math.max(0, Math.floor(Math.min(ax, bx) - reach));
          x < Math.min(size, Math.max(ax, bx) + reach);
          x++
        ) {
          const px = x + 0.5 - ax,
            py = y + 0.5 - ay;
          const t = Math.min(1, Math.max(0, (px * dx + py * dy) / (size * distance * distance)));
          if ((px - t * (bx - ax)) ** 2 + (py - t * (by - ay)) ** 2 <= reach * reach)
            cells.add(y * size + x);
        }
      }
    }
  }
  return [...cells].sort((a, b) => a - b);
}

// Flood the white regions in a text-size raster. A pocket of one to three
// pixels enclosed by ink becomes an indistinct dark spot when downsampled.
export function hasPinchedCounter(drawing: Drawing) {
  const size = TEXT_GRID;
  const seen = new Uint8Array(size * size);
  for (const cell of inkFootprint(drawing, false)) seen[cell] = 1;
  for (let start = 0; start < seen.length; start++) {
    if (seen[start]) continue;
    const queue = [start];
    seen[start] = 1;
    let exterior = false;
    for (const cell of queue) {
      const x = cell % size,
        y = Math.floor(cell / size);
      if (x === 0 || y === 0 || x === size - 1 || y === size - 1) exterior = true;
      for (const next of [
        x ? cell - 1 : -1,
        x < size - 1 ? cell + 1 : -1,
        cell - size,
        cell + size,
      ]) {
        if (next < 0 || next >= seen.length || seen[next]) continue;
        seen[next] = 1;
        queue.push(next);
      }
    }
    if (!exterior && queue.length < 4) return true;
  }
  return false;
}

export const MAX_CROWDED_RUN = 0.14;

export function fitBase(base: Drawing, zone: CompositionZone): Drawing {
  const vertical = zone === 'above' || zone === 'below';
  const leading = zone === 'above' || zone === 'left';
  const baseScale = 0.7;
  return base.map((path) =>
    path.map(({ x, y }) =>
      vertical
        ? { x, y: y * baseScale + (leading ? 1 - baseScale : 0) }
        : { x: x * baseScale + (leading ? 1 - baseScale : 0), y },
    ),
  );
}

// Every vowel in a script occupies the same band. Test the compressed body
// once during selection. The separate pen strokes of the mark occupy that band.
export function spacingPenalty(drawing: Drawing, zone?: CompositionZone): number {
  const run = Math.max(0, crowdedRun(drawing) - MAX_CROWDED_RUN);
  const penalty = run + (hasPinchedCounter(drawing) ? 1 : 0);
  return zone ? Math.max(penalty, spacingPenalty(fitBase(drawing, zone))) : penalty;
}
