import { PEN_WIDTH } from './stroke_spacing';
import type { Drawing, StrokeVocabulary, WritingSystem } from './script_types';
import { drawGrapheme, drawTextSign } from './writing_system';

const ink = '#24382f',
  paper = '#fbf8ee',
  rule = '#d5d1bd';
function xml(text: string) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function glyphPath(drawing: Drawing) {
  return drawing
    .map((path) =>
      path
        .map(({ x, y }, i) => `${i ? 'L' : 'M'}${(x * 100).toFixed(2)} ${(y * 100).toFixed(2)}`)
        .join(' '),
    )
    .join(' ');
}

function sign(
  drawing: Drawing,
  x: number,
  y: number,
  size: number,
  terminal: StrokeVocabulary['terminal'],
) {
  return `<path transform="translate(${x} ${y}) scale(${size / 100})" d="${glyphPath(drawing)}" fill="none" stroke="${ink}" stroke-width="${PEN_WIDTH * 100}" stroke-linejoin="round" stroke-linecap="${xml(terminal)}"/>`;
}
function label(text: string, x: number, y: number, size: number) {
  return `<text x="${x}" y="${y}" font-size="${size}">${xml(text)}</text>`;
}
function sheet(title: string, width: number, height: number, elements: string[]) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="sans-serif" fill="${ink}"><title>${xml(title)}</title><rect width="100%" height="100%" fill="${paper}"/>${elements.join('\n')}</svg>`;
}

export function glyphSvg(
  drawing: Drawing,
  caption: string,
  terminal: StrokeVocabulary['terminal'],
) {
  return sheet(caption, 100, 100, [sign(drawing, 0, 0, 100, terminal)]);
}

export function sampleSvg(system: WritingSystem) {
  const vocabulary = system.history[system.history.length - 1].vocabulary;
  const elements: string[] = [];
  let width = 0;
  for (let row = 0; row < Math.ceil(system.sample.length / 2); row++) {
    let x = 12;
    for (const word of system.sample.slice(row * 2, row * 2 + 2)) {
      for (const index of word) {
        const drawing = drawTextSign(system, index);
        const coordinates = drawing.flat().map((point) => point.x * 46);
        const left = Math.min(...coordinates),
          right = Math.max(...coordinates);
        elements.push(sign(drawing, x - left, row * 53 + 5, 46, vocabulary.terminal));
        x += right - left + 6;
      }
      x += 18;
    }
    width = Math.max(width, x);
  }
  return sheet('Sample writing', width, Math.ceil(system.sample.length / 2) * 53 + 6, elements);
}

export function specimenSvg(system: WritingSystem) {
  const stage = system.history[system.history.length - 1];
  const elements = [
    label(`${system.type} · ${system.medium}`, 20, 35, 24),
    label(`Seed ${system.seed}`, 20, 58, 14),
  ];
  let y = 82;
  for (const family of system.families) {
    elements.push(label(`${family.id} · ${family.template}`, 20, y, 15));
    y += 10;
    const ids = system.familyIds.flatMap((id, i) => (id === family.id ? [i] : []));
    ids.forEach((index, i) => {
      const x = 20 + (i % 8) * 66,
        top = y + Math.floor(i / 8) * 75;
      elements.push(
        sign(drawGrapheme(system, index), x, top, 50, stage.vocabulary.terminal),
        label(system.inventory.graphemes[index].reading, x + 12, top + 65, 12),
      );
    });
    y += Math.ceil(ids.length / 8) * 75 + 15;
    elements.push(`<path d="M20 ${y - 10}h520" stroke="${rule}"/>`);
  }
  if (system.inherentVowel) {
    elements.push(label('Vowel marks', 20, y, 16));
    system.rules.forEach((r, i) =>
      elements.push(
        sign(r.strokes, 20 + 66 * i, y + 7, 36, stage.vocabulary.terminal),
        label(r.vowel, 32 + 66 * i, y + 59, 12),
      ),
    );
    y += 86;
    elements.push(label('Consonant × vowel', 20, y, 16));
    const vowels = [system.inherentVowel, ...system.rules.map((r) => r.vowel)];
    vowels.forEach((vowel, j) => elements.push(label(vowel, 76 + 60 * j, y + 22, 13)));
    y += 28;
    for (let i = 0; i < stage.forms.length; i++) {
      elements.push(label(system.inventory.graphemes[i].reading, 20, y + 27, 13));
      vowels.forEach((_, j) =>
        elements.push(
          sign(
            drawTextSign(system, i * vowels.length + j),
            60 + 60 * j,
            y,
            38,
            stage.vocabulary.terminal,
          ),
        ),
      );
      y += 44;
    }
  }
  elements.push(
    label('Sample writing', 20, y + 10, 16),
    `<g transform="translate(12 ${y + 22})">${sampleSvg(system)}</g>`,
  );
  return sheet(`Writing system · ${system.seed}`, 560, y + 194, elements);
}
