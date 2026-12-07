import type { Point } from './glyph_types';
import { realizeComponent } from './realization';
import type { RNG } from '@ironarachne/rng';
import type {
  CompositionRule,
  GlyphComponent,
  StrokeVocabulary,
  CompositionZone,
  Drawing,
  Grapheme,
  GraphemeInventory,
  GraphemeRole,
  WritingSystemType,
} from './script_types';

const CONSONANTS = [
  'p',
  't',
  'k',
  'b',
  'd',
  'g',
  'm',
  'n',
  's',
  'h',
  'l',
  'r',
  'w',
  'y',
  'f',
  'v',
  'z',
  'sh',
  'ch',
  'j',
];
const VOWELS = ['a', 'e', 'i', 'o', 'u'];
export const MOTIF_CONCEPTS = {
  tree: ['tree', 'forest', 'branch', 'root', 'wood', 'grove', 'leaf', 'seed'],
  sun: ['sun', 'dawn', 'day', 'summer', 'light', 'heat', 'noon', 'east'],
  water: ['water', 'river', 'tide', 'rain', 'lake', 'wave', 'flood', 'spring'],
  bird: ['bird', 'wing', 'flight', 'feather', 'nest', 'egg', 'flock', 'sky'],
  mountain: ['mountain', 'ridge', 'hill', 'stone', 'cliff', 'pass', 'valley', 'peak'],
};

export function generateGraphemes(rng: RNG, type: WritingSystemType): GraphemeInventory {
  const consonants = rng.shuffle([...CONSONANTS]).slice(0, type === 'abjad' ? 18 : 15);
  const entries = (readings: string[], role: GraphemeRole) =>
    readings.map((reading) => ({ reading, role }));
  const concepts = rng.shuffle(Object.values(MOTIF_CONCEPTS).flat());
  let signs: Omit<Grapheme, 'id'>[];
  switch (type) {
    case 'alphabet':
      signs = [...entries(consonants, 'consonant'), ...entries(VOWELS, 'vowel')];
      break;
    case 'abjad':
      signs = entries(consonants, 'consonant');
      break;
    case 'abugida':
      signs = [...entries(consonants, 'consonant'), ...entries(VOWELS, 'modifier')];
      break;
    case 'syllabary':
      signs = entries(
        consonants.flatMap((c) => VOWELS.map((v) => c + v)),
        'syllable',
      );
      break;
    case 'logographic':
      signs = entries(concepts, 'concept');
      break;
    case 'mixed':
      signs = [...entries(consonants, 'consonant'), ...entries(concepts.slice(0, 12), 'concept')];
      break;
  }
  return { graphemes: signs.map((s) => ({ ...s, id: `${s.role}-${s.reading}` })) };
}

// In a local modifier cell the five marks have different silhouettes even at text size.
const MARKS: number[][][] = [
  [[0.2, 0.65, 0.8, 0.65]],
  [[0.3, 0.8, 0.7, 0.2]],
  [[0.18, 0.8, 0.5, 0.2, 0.82, 0.8]],
  [[0.2, 0.2, 0.2, 0.8, 0.8, 0.8]],
  [[0.18, 0.2, 0.5, 0.8, 0.82, 0.2, 0.82, 0.8]],
];

export function compositionRules(
  rng: RNG,
  components: GlyphComponent[],
  vocabulary: StrokeVocabulary,
): CompositionRule[] {
  const zone = rng.item<CompositionZone>(['above', 'below', 'left', 'right']);
  const marks = rng.shuffle([...MARKS]);
  const component = rng.item(components.filter((c) => ['stem', 'hook', 'shoulder'].includes(c.id)));
  const operations = rng.shuffle<CompositionRule['operation']>([
    'mark',
    'mark',
    'mark',
    'substitute',
    'reflect',
  ]);
  return VOWELS.map((vowel, i) => ({
    operation: operations[i],
    component: component.id,
    vowel,
    zone,
    strokes: marks[i].flatMap((coords) => {
      const line: Point[] = [];
      for (let j = 0; j < coords.length; j += 2) line.push({ x: coords[j], y: coords[j + 1] });
      return line
        .slice(1)
        .flatMap((end, j) => realizeComponent(component, vocabulary, line[j], end));
    }),
  }));
}

export function composeSyllable(base: Drawing, rule: CompositionRule): Drawing {
  const vertical = rule.zone === 'above' || rule.zone === 'below';
  const leading = rule.zone === 'above' || rule.zone === 'left';
  const baseScale = 0.71,
    markScale = 0.28;
  const body = base.map((path) =>
    path.map(({ x, y }) =>
      vertical
        ? { x, y: y * baseScale + (leading ? 1 - baseScale : 0) }
        : { x: x * baseScale + (leading ? 1 - baseScale : 0), y },
    ),
  );
  const mark = rule.strokes.map((path) =>
    path.map(({ x, y }) => ({
      x: x * markScale + (vertical ? 0.36 : leading ? 0 : 1 - markScale),
      y: y * markScale + (vertical ? (leading ? 0 : 1 - markScale) : 0.36),
    })),
  );
  return [...body, ...mark];
}
