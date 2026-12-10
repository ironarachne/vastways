import type { Anchor, Point } from './glyph_types';

export const WRITING_MEDIA = ['stone', 'clay', 'brush', 'reed', 'quill'] as const;
export const WRITING_SYSTEM_TYPES = [
  'alphabet',
  'abjad',
  'abugida',
  'syllabary',
  'logographic',
  'mixed',
] as const;
export type WritingMedium = (typeof WRITING_MEDIA)[number];
export type WritingSystemType = (typeof WRITING_SYSTEM_TYPES)[number];

export type MediumPressure = {
  curveCost: number;
  straightCost: number;
  liftCost: number;
  turnCost: number;
  strokeCost: number;
  speed: number;
};

export type ScriptGrammar = {
  angularity: number;
  symmetry: number;
  verticalBias: number;
  closure: number;
  branching: number;
  diacritics: number;
  reuse: number;
  complexity: number;
  familyResemblance: number;
};

export type StrokeForm = 'straight' | 'arc' | 'curve' | 'loop' | 'dot';
export type StrokeVocabulary = {
  allowed: StrokeForm[];
  curvature: number;
  preferredAngle: number;
  terminal: 'round' | 'square' | 'butt';
};
export type ComponentStroke = { form: StrokeForm; from: Point; to: Point; bend: number };
export type GlyphComponent = { id: string; strokes: ComponentStroke[] };
export type GlyphEdge = { from: number; to: number; component: string; reflected: boolean };
export type GlyphTopology = { nodes: Anchor[]; edges: GlyphEdge[] };
export type GlyphFamily = { id: string; template: string; base: GlyphTopology };
export type Drawing = Point[][];
export type GlyphFeatures = {
  cells: number[];
  edges: number;
  endpoints: number;
  branches: number;
  cycles: number;
  componentIds: string[];
  style: number[];
  balance: number;
};
export type GlyphThresholds = { distinctiveness: number; coherence: number };
export type SelectionReport = {
  attempts: number;
  distance: number;
  coherence: number;
  reasons: string[];
  metThresholds: boolean;
};
export type GraphemeRole = 'consonant' | 'vowel' | 'syllable' | 'concept' | 'modifier';
export type Grapheme = { id: string; reading: string; role: GraphemeRole };
export type GraphemeInventory = { graphemes: Grapheme[] };
export type GlyphGeneration = {
  forms: GlyphTopology[];
  components: GlyphComponent[];
  vocabulary: StrokeVocabulary;
  changes: string[];
};
export type CompositionZone = 'above' | 'below' | 'left' | 'right';
export type CompositionRule = {
  operation: 'mark' | 'substitute' | 'reflect';
  component: string;
  vowel: string;
  zone: CompositionZone;
  strokes: Drawing;
};
export type ScriptOptions = {
  type?: WritingSystemType;
  medium?: WritingMedium;
  generations?: number;
  pictographs?: boolean;
  speed?: number;
  grammar?: Partial<ScriptGrammar>;
  thresholds?: Partial<GlyphThresholds>;
  attempts?: number;
};
export type WritingSystem = {
  seed: string;
  type: WritingSystemType;
  medium: WritingMedium;
  grammar: ScriptGrammar;
  anchors: Point[];
  families: GlyphFamily[];
  inventory: GraphemeInventory;
  familyIds: string[];
  history: GlyphGeneration[];
  motifs: string[];
  inherentVowel: string | null;
  rules: CompositionRule[];
  reports: SelectionReport[];
  thresholds: GlyphThresholds;
  sample: number[][];
};
