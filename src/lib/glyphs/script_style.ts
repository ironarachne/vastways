import type { RNG } from '@ironarachne/rng';
import type {
  ComponentStroke,
  GlyphComponent,
  MediumPressure,
  ScriptGrammar,
  StrokeForm,
  StrokeVocabulary,
  WritingMedium,
} from './script_types';

export const MEDIUM_PRESSURES: Record<WritingMedium, MediumPressure> = {
  stone: {
    curveCost: 0.95,
    straightCost: 0.05,
    liftCost: 0.18,
    turnCost: 0.21,
    strokeCost: 0.86,
    speed: 0.2,
  },
  clay: {
    curveCost: 0.82,
    straightCost: 0.12,
    liftCost: 0.08,
    turnCost: 0.56,
    strokeCost: 0.65,
    speed: 0.48,
  },
  brush: {
    curveCost: 0.08,
    straightCost: 0.7,
    liftCost: 0.82,
    turnCost: 0.85,
    strokeCost: 0.35,
    speed: 0.72,
  },
  reed: {
    curveCost: 0.45,
    straightCost: 0.27,
    liftCost: 0.53,
    turnCost: 0.52,
    strokeCost: 0.45,
    speed: 0.6,
  },
  quill: {
    curveCost: 0.2,
    straightCost: 0.49,
    liftCost: 0.77,
    turnCost: 0.76,
    strokeCost: 0.32,
    speed: 0.84,
  },
};

export function unitValue(value: number, name: string) {
  if (!Number.isFinite(value) || value < 0 || value > 1)
    throw new RangeError(`${name} must be between 0 and 1`);
  return value;
}

export function generateGrammar(
  rng: RNG,
  medium: WritingMedium,
  overrides: Partial<ScriptGrammar> = {},
): ScriptGrammar {
  const p = MEDIUM_PRESSURES[medium];
  const grammar = {
    angularity: 0.5 * p.curveCost + 0.15 * (1 - p.straightCost) + 0.35 * rng.next(),
    symmetry: rng.next(),
    verticalBias: rng.next(),
    closure: 0.55 * (1 - p.curveCost) + 0.45 * rng.next(),
    branching: 0.5 * (1 - p.turnCost) + 0.5 * rng.next(),
    diacritics: 0.5 * (1 - p.liftCost) + 0.5 * rng.next(),
    reuse: rng.float(0.35, 0.95),
    complexity: 0.6 * (1 - p.strokeCost) + 0.4 * rng.next(),
    familyResemblance: rng.float(0.4, 0.9),
    ...overrides,
  };
  for (const [name, value] of Object.entries(grammar)) unitValue(value, name);
  return grammar;
}

export function generateVocabulary(rng: RNG, grammar: ScriptGrammar): StrokeVocabulary {
  const allowed: StrokeForm[] = ['straight'];
  if (grammar.angularity < 0.78) allowed.push('arc');
  if (grammar.angularity < 0.55) allowed.push('curve');
  if (rng.next() < grammar.closure) allowed.push('loop');
  if (rng.next() < grammar.diacritics) allowed.push('dot');
  return {
    allowed,
    curvature: 0.08 + 0.36 * (1 - grammar.angularity),
    preferredAngle: (grammar.verticalBias - 0.5) * 0.5,
    terminal: grammar.angularity > 0.64 ? 'square' : rng.item(['round', 'butt']),
  };
}

function stroke(
  form: StrokeForm,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  bend = 0,
): ComponentStroke {
  return { form, from: { x: x1, y: y1 }, to: { x: x2, y: y2 }, bend };
}

export function generateComponents(vocabulary: StrokeVocabulary): GlyphComponent[] {
  const { allowed, curvature: bend } = vocabulary;
  const line = stroke('straight', 0, 0, 1, 0);
  const elbow = [stroke('straight', 0, 0, 0.62, bend), stroke('straight', 0.62, bend, 1, 0)];
  const shoulder = allowed.includes('arc') ? [stroke('arc', 0, 0, 1, 0, bend)] : elbow;
  const hook = allowed.includes('curve')
    ? [stroke('curve', 0, 0, 1, 0, bend * 0.38)]
    : [
        stroke('straight', 0, 0, 0.7, 0),
        stroke('straight', 0.7, 0, 1, -0.18),
        stroke('straight', 1, -0.18, 1, 0),
      ];
  return [
    { id: 'stem', strokes: [line] },
    { id: 'shoulder', strokes: shoulder },
    { id: 'hook', strokes: hook },
    { id: 'fork', strokes: [line, stroke('straight', 0.58, 0, 0.9, -0.28)] },
    {
      id: 'bowl',
      strokes: allowed.includes('loop')
        ? [stroke('loop', 0, 0, 1, 0, Math.max(0.28, bend))]
        : [
            stroke('straight', 0, 0, 0.25, -0.22),
            stroke('straight', 0.25, -0.22, 0.75, -0.22),
            stroke('straight', 0.75, -0.22, 1, 0),
          ],
    },
    {
      id: 'accent',
      strokes: [
        line,
        allowed.includes('dot')
          ? stroke('dot', 0.82, 0.28, 0.82, 0.28, 0.075)
          : stroke('straight', 1, 0, 0.84, 0.18),
      ],
    },
  ];
}
