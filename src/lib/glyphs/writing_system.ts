import { spacingPenalty } from './stroke_spacing';
import { RNG } from '@ironarachne/rng';
import { addPictograph, chooseMotif, evolveGeneration } from './evolution';
import { assessCandidate, DEFAULT_THRESHOLDS, measureGlyph } from './glyph_scoring';
import { composeSyllable, compositionRules, generateGraphemes } from './graphemes';
import type { Point } from './glyph_types';
import { openCrowdedStrokes, realizeTopology, scriptAnchors } from './realization';
import {
  generateComponents,
  generateGrammar,
  generateVocabulary,
  MEDIUM_PRESSURES,
  unitValue,
} from './script_style';
import { generateFamilies, mutateTopology, validTopology } from './topology';
import {
  WRITING_MEDIA,
  WRITING_SYSTEM_TYPES,
  type CompositionZone,
  type Drawing,
  type Grapheme,
  type GlyphComponent,
  type GlyphFamily,
  type GlyphFeatures,
  type GlyphThresholds,
  type GlyphTopology,
  type ScriptGrammar,
  type ScriptOptions,
  type SelectionReport,
  type StrokeVocabulary,
  type WritingSystem,
} from './script_types';

function boundedInteger(value: number, min: number, max: number, name: string) {
  if (!Number.isInteger(value) || value < min || value > max)
    throw new RangeError(`${name} must be an integer from ${min} to ${max}`);
  return value;
}

type SelectionContext = {
  grammar: ScriptGrammar;
  components: GlyphComponent[];
  vocabulary: StrokeVocabulary;
  anchors: Point[];
  thresholds: GlyphThresholds;
  attempts: number;
  zone?: CompositionZone;
};

function selectMember(
  rng: RNG,
  family: GlyphFamily,
  member: number,
  accepted: GlyphFeatures[],
  context: SelectionContext,
  sign: Grapheme,
  motif?: ReturnType<typeof chooseMotif>,
) {
  const { grammar, components, vocabulary, anchors, thresholds } = context;
  const parent = family.base;
  const reasons = new Set<string>();
  let best:
    | { graph: GlyphTopology; feature: GlyphFeatures; report: SelectionReport; score: number }
    | undefined;
  let graph = parent;
  let bestBase = parent;
  let attempts = 0;
  while (attempts < context.attempts) {
    attempts++;
    if (member || attempts > 1) {
      graph = grammar.familyResemblance >= 0.8 || attempts % 3 === 0 ? parent : bestBase;
      const count = 1 + Math.floor(2.99 * (1 - grammar.familyResemblance));
      for (let i = 0; i < count; i++) graph = mutateTopology(rng, graph, grammar, components);
    }
    if (!validTopology(graph, components)) {
      reasons.add('disconnected graph');
      continue;
    }
    const base = graph;
    if (motif)
      graph = addPictograph(
        rng,
        base,
        sign,
        motif,
        (g) =>
          spacingPenalty(realizeTopology(g, components, vocabulary, anchors), context.zone) === 0,
      ).graph;
    if (attempts === 1) {
      graph = openCrowdedStrokes(graph, components, vocabulary, anchors, context.zone);
    }
    const drawing = realizeTopology(graph, components, vocabulary, anchors);
    const feature = measureGlyph(graph, drawing, components);
    const report = assessCandidate(feature, accepted, thresholds);
    const crowding = spacingPenalty(drawing, context.zone);
    const clear = crowding === 0;
    if (!clear) {
      report.metThresholds = false;
      report.reasons.push('strokes run together at text size');
    }
    const familyComponents = new Set(parent.edges.map((e) => e.component));
    const reuse =
      graph.edges.filter((e) => familyComponents.has(e.component)).length / graph.edges.length;
    const complexityFit =
      1 - Math.min(1, Math.abs(graph.edges.length - (2 + 2 * grammar.complexity)) / 4);
    const score =
      (clear ? 4 : -crowding) +
      (report.metThresholds ? 2 : 0) +
      0.55 * report.distance +
      0.25 * report.coherence +
      0.08 * reuse +
      0.06 * complexityFit +
      0.06 * feature.balance;
    if (!best || score > best.score) {
      best = { graph, feature, report, score };
      bestBase = base;
    }
    for (const reason of report.reasons) reasons.add(reason);
    if (best.report.metThresholds && (!member || attempts >= 8)) break;
  }
  if (!best) throw new Error('Glyph family produced no valid candidate');
  return { ...best, report: { ...best.report, attempts, reasons: [...reasons] } };
}

export function generateWritingSystem(seed: string, options: ScriptOptions = {}): WritingSystem {
  const rng = new RNG(seed);
  const type = options.type ?? 'alphabet';
  const seededMedium = rng.item([...WRITING_MEDIA]);
  const medium = options.medium ?? seededMedium;
  if (!WRITING_MEDIA.includes(medium) || !WRITING_SYSTEM_TYPES.includes(type))
    throw new RangeError('Unknown medium or writing system type');
  const generations = boundedInteger(options.generations ?? 0, 0, 8, 'Generations');
  const attempts = boundedInteger(options.attempts ?? 24, 1, 128, 'Attempts');
  const speed = unitValue(options.speed ?? MEDIUM_PRESSURES[medium].speed, 'Writing speed');
  const thresholds = { ...DEFAULT_THRESHOLDS, ...options.thresholds };
  unitValue(thresholds.distinctiveness, 'Distinctiveness');
  unitValue(thresholds.coherence, 'Coherence');
  const grammar = generateGrammar(rng, medium, options.grammar);
  const vocabulary = generateVocabulary(rng, grammar);
  const components = generateComponents(vocabulary);
  const anchors = scriptAnchors(rng, grammar.verticalBias);
  const families = generateFamilies(rng, grammar);
  const inventory = generateGraphemes(rng, type);
  const rules = type === 'abugida' ? compositionRules(rng, components, vocabulary) : [];
  const signs = inventory.graphemes.filter((g) => g.role !== 'modifier');
  const accepted: GlyphFeatures[] = [],
    forms: GlyphTopology[] = [],
    reports: SelectionReport[] = [];
  const motifs: string[] = [],
    familyIds: string[] = [];
  const context = {
    grammar,
    components,
    vocabulary,
    anchors,
    thresholds,
    attempts,
    zone: rules[0]?.zone,
  };
  for (const [i, sign] of signs.entries()) {
    const family = families[i % families.length];
    const motif = options.pictographs ? chooseMotif(rng, sign) : undefined;
    const selected = selectMember(
      rng,
      family,
      Math.floor(i / families.length),
      accepted,
      context,
      sign,
      motif,
    );
    accepted.push(selected.feature);
    reports.push(selected.report);
    familyIds.push(family.id);
    forms.push(selected.graph);
    if (motif) motifs.push(motif);
  }
  const history = [
    {
      forms,
      vocabulary,
      components,
      changes: signs.map((_, i) =>
        motifs[i] ? `Ancestral ${motifs[i]} motif` : 'Family base or variant',
      ),
    },
  ];
  for (let i = 0; i < generations; i++)
    history.push(
      evolveGeneration(
        rng,
        history[i],
        medium,
        speed,
        anchors,
        thresholds.distinctiveness,
        context.zone,
      ),
    );
  const sampleSize = signs.length * (1 + rules.length);
  const sample = Array.from({ length: 6 }, () =>
    Array.from({ length: rng.int(2, 5) }, () => rng.int(0, sampleSize - 1)),
  );
  return {
    seed,
    type,
    medium,
    grammar,
    anchors,
    families,
    inventory,
    familyIds,
    history,
    motifs,
    inherentVowel: type === 'abugida' ? 'ə' : null,
    rules,
    reports,
    thresholds,
    sample,
  };
}

export function drawGrapheme(
  system: WritingSystem,
  index: number,
  stage = system.history.length - 1,
): Drawing {
  const era = system.history[stage];
  if (!era) throw new RangeError('Unknown generation');
  const graph = era.forms[index];
  if (!graph) {
    const rule = system.rules.find((r) => r.vowel === system.inventory.graphemes[index]?.reading);
    if (rule) return rule.strokes;
    throw new RangeError('Unknown grapheme');
  }
  return realizeTopology(graph, era.components, era.vocabulary, system.anchors);
}

export function drawTextSign(system: WritingSystem, index: number): Drawing {
  if (!system.rules.length) return drawGrapheme(system, index);
  const columns = 1 + system.rules.length;
  const baseIndex = Math.floor(index / columns);
  const column = index % columns;
  const era = system.history[system.history.length - 1];
  const graph = era.forms[baseIndex];
  if (!graph || !Number.isInteger(column)) throw new RangeError('Unknown syllable');
  if (column === 0) return drawGrapheme(system, baseIndex);
  const rule = system.rules[column - 1];
  // Only the terminal component changes. The reserved band and the remaining family
  // skeleton stay identical across vowels.
  const edges = graph.edges.map((edge, i) => {
    if (i !== graph.edges.length - 1) return edge;
    if (rule.operation === 'substitute') return { ...edge, component: rule.component };
    if (rule.operation === 'reflect') return { ...edge, reflected: !edge.reflected };
    return edge;
  });
  const base = drawGrapheme(system, baseIndex);
  const marked = composeSyllable(base, rule);
  if (rule.operation === 'mark') return marked;
  const variant = realizeTopology(
    { ...graph, edges },
    era.components,
    era.vocabulary,
    system.anchors,
  );
  const composed = composeSyllable(variant, rule);
  return spacingPenalty(composed) === 0 ? composed : marked;
}
