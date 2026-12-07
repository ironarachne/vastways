import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import {
  DEFAULT_GLYPH_FRAME as frame,
  GLYPH_COLUMNS,
  GLYPH_ROWS,
  resolveGlyphSkeleton,
  type Path,
} from '../src/lib/glyphs';

const { values } = parseArgs({
  options: {
    out: { type: 'string', default: 'glyph-skeletons.svg' },
    seed: { type: 'string', default: 'frame-study' },
  },
});

const specimens: { name: string; paths: Path[] }[] = [
  {
    name: 'Chevron',
    paths: [
      {
        start: { column: 'left', row: 'baseline' },
        strokes: [
          { to: { column: 'center', row: 'top' } },
          { to: { column: 'right', row: 'baseline' } },
        ],
      },
    ],
  },
  {
    name: 'Cross',
    paths: [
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
    ],
  },
  {
    name: 'Hooked stem',
    paths: [
      {
        start: { column: 'center', row: 'top' },
        strokes: [
          { to: { column: 'center', row: 'descender' } },
          { to: { column: 'right', row: 'descender' } },
        ],
      },
    ],
  },
];

const size = 120;
const coordinate = (value: number) => (value * size).toFixed(2);
const guides = [
  ...GLYPH_COLUMNS.map((column) => `M ${coordinate(frame[column])} 0 v ${size}`),
  ...GLYPH_ROWS.map((row) => `M 0 ${coordinate(frame[row])} h ${size}`),
].join(' ');
const elements = [
  '<title>Glyph construction frame</title>',
  '<desc>Three skeletons on the same guides, first at exact anchors and then with seeded jitter.</desc>',
  '<rect width="620" height="344" fill="#faf8f4"/>',
];
for (const [i, { name, paths }] of specimens.entries()) {
  const x = 136 + i * 164;
  elements.push(`<text x="${x + size / 2}" y="27" text-anchor="middle">${name}</text>`);
  for (const [j, jitter] of [0, 0.06].entries()) {
    const y = 44 + j * 157;
    if (i === 0) {
      const label = jitter === 0 ? 'Exact anchors' : 'Jitter ±0.06';
      elements.push(`<text x="16" y="${y + size / 2}">${label}</text>`);
    }
    elements.push(`<g transform="translate(${x} ${y})"><path d="${guides}" stroke="#d1c8bb"/>`);
    for (const line of resolveGlyphSkeleton(frame, paths, values.seed, jitter)) {
      const points = line.map(({ x, y }) => `${coordinate(x)},${coordinate(y)}`).join(' ');
      elements.push(
        `<polyline points="${points}" fill="none" stroke="#253b38" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`,
      );
    }
    elements.push('</g>');
  }
}
writeFileSync(
  values.out,
  `<svg xmlns="http://www.w3.org/2000/svg" width="620" height="344" viewBox="0 0 620 344" font-family="sans-serif" font-size="15" fill="#253b38">\n${elements.join('\n')}\n</svg>\n`,
);
