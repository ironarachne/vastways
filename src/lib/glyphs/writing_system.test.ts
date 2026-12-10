import { RNG } from '@ironarachne/rng';
import { describe, expect, it } from 'vitest';
import {
  generateWritingSystem,
  drawGrapheme,
  drawTextSign,
  glyphPath,
  specimenSvg,
  sampleSvg,
  validTopology,
  realizeTopology,
  realizeComponent,
  generateGrammar,
  generateVocabulary,
  generateComponents,
  FRAME_ANCHORS,
  TOPOLOGY_TEMPLATES,
  connect,
  measureGlyph,
  glyphDistance,
  styleAgreement,
  inventoryScores,
  assessCandidate,
  composeSyllable,
  evolveGeneration,
  WRITING_MEDIA,
  WRITING_SYSTEM_TYPES,
  type GlyphTopology,
  type GlyphFeatures,
  type WritingSystem,
  type ScriptOptions,
} from './index';

function features(system: WritingSystem) {
  const era = system.history[system.history.length - 1];
  return era.forms.map((g, i) => measureGlyph(g, drawGrapheme(system, i), era.components));
}

describe('script construction', () => {
  it('builds the twenty-sign prototype from four reusable family roots and six components', () => {
    const system = generateWritingSystem('estuary', { medium: 'quill' });
    const era = system.history[0];
    expect(system.inventory.graphemes).toHaveLength(20);
    expect(era.components).toHaveLength(6);
    expect(system.families).toHaveLength(4);
    expect(new Set(era.forms.flatMap((g) => g.edges.map((e) => e.component))).size).toBeGreaterThan(
      3,
    );
    for (const [i, g] of era.forms.entries()) {
      const parent = system.families.find((f) => f.id === system.familyIds[i])!.base;
      expect(g.nodes[g.edges[0].from]).toEqual(parent.nodes[parent.edges[0].from]);
      expect(g.nodes[g.edges[0].to]).toEqual(parent.nodes[parent.edges[0].to]);
      expect(g.edges[0].component).toBe(parent.edges[0].component);
      expect(validTopology(g, era.components)).toBe(true);
      expect(
        drawGrapheme(system, i).every(
          (path) => new Set(path.map((p) => JSON.stringify(p))).size > 1,
        ),
      ).toBe(true);
    }
    expect(JSON.parse(JSON.stringify(system))).toEqual(system);
    expect(generateWritingSystem('estuary', { medium: 'quill' })).toEqual(system);
    expect(generateWritingSystem('another seed', { medium: 'quill' }).families).not.toEqual(
      system.families,
    );
  });

  it('realizes all eight graph templates under both angular and flowing vocabularies', () => {
    const angular = generateWritingSystem('a', {
      grammar: { angularity: 1, closure: 0, diacritics: 0 },
    });
    const flowing = generateWritingSystem('b', {
      grammar: { angularity: 0, closure: 1, diacritics: 1 },
    });
    const a = angular.history[0],
      b = flowing.history[0];
    for (const pairs of Object.values(TOPOLOGY_TEMPLATES)) {
      const graph: GlyphTopology = { nodes: [], edges: [] };
      pairs.forEach(([from, to]) =>
        connect(graph, FRAME_ANCHORS[from], FRAME_ANCHORS[to], 'shoulder'),
      );
      expect(validTopology(graph, a.components)).toBe(true);
      expect(realizeTopology(graph, a.components, a.vocabulary, angular.anchors)).not.toEqual(
        realizeTopology(graph, b.components, b.vocabulary, angular.anchors),
      );
    }
    for (const component of a.components)
      expect(component.strokes.every((s) => s.form === 'straight')).toBe(true);
    expect(() =>
      realizeComponent(b.components[1], a.vocabulary, { x: 0, y: 0 }, { x: 1, y: 1 }),
    ).toThrow(/Disallowed/);
    const graph = structuredClone(a.forms[0]);
    graph.edges[0].to = graph.edges[0].from;
    expect(() => realizeTopology(graph, a.components, a.vocabulary, angular.anchors)).toThrow(
      /Invalid/,
    );
    expect(validTopology({ nodes: [], edges: [] }, a.components)).toBe(false);
    const separate: GlyphTopology = { nodes: [], edges: [] };
    connect(separate, FRAME_ANCHORS[0], FRAME_ANCHORS[1], 'stem');
    connect(separate, FRAME_ANCHORS[3], FRAME_ANCHORS[4], 'stem');
    expect(validTopology(separate, a.components)).toBe(false);
    expect(validTopology({ ...graph, nodes: [...graph.nodes, graph.nodes[0]] }, a.components)).toBe(
      false,
    );
  });

  it('changes family variation with resemblance and produces medium-specific stroke statistics', () => {
    const low = generateWritingSystem('family', { grammar: { familyResemblance: 0 } });
    const high = generateWritingSystem('family', { grammar: { familyResemblance: 1 } });
    expect(low.families).toEqual(high.families);
    expect(low.history[0].forms).not.toEqual(high.history[0].forms);
    for (const seed of ['one', 'two', 'three']) {
      const stone = generateGrammar(new RNG(seed), 'stone'),
        brush = generateGrammar(new RNG(seed), 'brush');
      expect(stone.angularity).toBeGreaterThan(brush.angularity);
      expect(stone.complexity).toBeLessThan(brush.complexity);
      const curves = (grammar: typeof stone) =>
        generateComponents(generateVocabulary(new RNG(seed), grammar))
          .flatMap((c) => c.strokes)
          .filter((s) => s.form === 'curve').length;
      expect(curves(brush)).toBeGreaterThan(curves(stone));
    }
  });
});

describe('measurement and selection', () => {
  it('distinguishes identical, near and unrelated footprints at configurable thresholds', () => {
    const [a] = features(generateWritingSystem('rune'));
    const near = { ...a, cells: [...a.cells.slice(1), 150] };
    const far = { ...a, cells: [150, 151, 152] };
    expect(glyphDistance(a, a)).toBe(0);
    expect(glyphDistance(a, far)).toBe(1);
    const borderline = glyphDistance(a, near);
    expect(borderline).toBeGreaterThan(0);
    expect(borderline).toBeLessThan(0.2);
    expect(
      assessCandidate(a, [near], { distinctiveness: borderline, coherence: 1 }).metThresholds,
    ).toBe(true);
    expect(
      assessCandidate(a, [near], { distinctiveness: borderline + 0.001, coherence: 1 })
        .metThresholds,
    ).toBe(false);
    expect(styleAgreement(a, a)).toBe(1);
    expect(inventoryScores([])).toEqual({ distinctiveness: 1, coherence: 1 });
  });

  it('scores mixed stroke languages below one shared grammar', () => {
    const grouped = features(
      generateWritingSystem('slate', {
        medium: 'stone',
        grammar: { angularity: 1, closure: 0, diacritics: 0 },
      }),
    );
    const other = features(
      generateWritingSystem('vellum', {
        medium: 'brush',
        grammar: { angularity: 0, closure: 1, diacritics: 1 },
      }),
    );
    expect(inventoryScores(grouped).coherence).toBeGreaterThan(
      inventoryScores([...grouped, ...other]).coherence,
    );
  });

  it('reduces close pairs within an explicit attempt budget and diagnoses an impossible target', () => {
    const closePairs = (set: GlyphFeatures[]) =>
      set.reduce(
        (sum, a, i) => sum + set.slice(0, i).filter((b) => glyphDistance(a, b) < 0.22).length,
        0,
      );
    const first = generateWritingSystem('estuary', { medium: 'quill', attempts: 1 });
    const selected = generateWritingSystem('estuary', { medium: 'quill' });
    expect(closePairs(features(selected))).toBeLessThan(closePairs(features(first)));
    const strict = generateWritingSystem('estuary', {
      attempts: 4,
      thresholds: { distinctiveness: 1, coherence: 1 },
    });
    expect(strict.reports.every((r) => r.attempts <= 4)).toBe(true);
    expect(
      strict.reports.some((r) => r.attempts === 4 && !r.metThresholds && r.reasons.length),
    ).toBe(true);
  });
});

describe('graphemes, composition and history', () => {
  it.each(WRITING_SYSTEM_TYPES)(
    'generates a serializable %s inventory with all writing media',
    (type) => {
      for (const medium of WRITING_MEDIA) {
        const system = generateWritingSystem('reed', { type, medium });
        const { graphemes } = system.inventory;
        expect(new Set(graphemes.map((g) => g.id)).size).toBe(graphemes.length);
        expect(graphemes.length).toBe(
          { alphabet: 20, abjad: 18, abugida: 20, syllabary: 75, logographic: 40, mixed: 27 }[type],
        );
        expect(specimenSvg(JSON.parse(JSON.stringify(system)))).toBe(specimenSvg(system));
        expect(sampleSvg(system)).toContain('<path');
      }
    },
  );

  it('composes fifteen bases with five distinguishable vowels inside each reserved zone', () => {
    const system = generateWritingSystem('valley', { type: 'abugida' });
    const marks = system.rules;
    expect(new Set(marks.map((r) => r.zone)).size).toBe(1);
    expect(new Set(marks.map((r) => r.operation)).size).toBe(3);
    expect(drawTextSign(system, 0)).toEqual(drawGrapheme(system, 0));
    expect(system.inherentVowel).toBe('ə');
    const drawings = Array.from({ length: 90 }, (_, i) => drawTextSign(system, i));
    expect(new Set(drawings.map(glyphPath)).size).toBe(90);
    expect(drawGrapheme(system, 15)).toEqual(marks[0].strokes);
    for (const zone of ['above', 'below', 'left', 'right'] as const) {
      const drawing = composeSyllable(drawGrapheme(system, 0), { ...marks[0], zone });
      const points = drawing.flat();
      expect(points.every((p) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)).toBe(true);
      const coords = (p: (typeof points)[number]) =>
        zone === 'above' || zone === 'below' ? p.y : p.x;
      const body = drawing.slice(0, -marks[0].strokes.length).flat().map(coords);
      const mark = drawing.slice(-marks[0].strokes.length).flat().map(coords);
      if (zone === 'above' || zone === 'left')
        expect(Math.max(...mark)).toBeLessThan(Math.min(...body));
      else expect(Math.min(...mark)).toBeGreaterThan(Math.max(...body));
    }
    expect(() => drawTextSign(system, 90)).toThrow();
    expect(() => drawGrapheme(system, -1)).toThrow();
    expect(() => drawGrapheme(system, 0, 7)).toThrow();
  });

  it('inherits semantic motifs and component identities across deterministic generations', () => {
    const options: ScriptOptions = {
      type: 'logographic',
      medium: 'quill',
      generations: 3,
      pictographs: true,
      speed: 1,
    };
    const system = generateWritingSystem('sky', options);
    expect(system).toEqual(generateWritingSystem('sky', options));
    expect(system.history).toHaveLength(4);
    const [ancestor] = system.history,
      final = system.history[3];
    expect(system.motifs[system.inventory.graphemes.findIndex((g) => g.reading === 'tree')]).toBe(
      'tree',
    );
    expect(system.motifs[system.inventory.graphemes.findIndex((g) => g.reading === 'forest')]).toBe(
      'tree',
    );
    const edgeCount = (forms: GlyphTopology[]) => forms.reduce((n, g) => n + g.edges.length, 0);
    expect(edgeCount(final.forms)).toBeLessThan(edgeCount(ancestor.forms));
    for (const era of system.history) {
      expect(era.components.map((c) => c.id)).toEqual(ancestor.components.map((c) => c.id));
      expect(era.forms.every((g) => validTopology(g, era.components))).toBe(true);
      expect(era.changes.length).toBe(system.inventory.graphemes.length);
    }
    const slow = evolveGeneration(new RNG('time'), ancestor, 'stone', 0, system.anchors, 0.2);
    const fast = evolveGeneration(new RNG('time'), ancestor, 'brush', 1, system.anchors, 0.2);
    expect(edgeCount(fast.forms)).toBeLessThan(edgeCount(slow.forms));
    expect(fast.vocabulary).not.toEqual(slow.vocabulary);
    expect(generateWritingSystem('sky').motifs).toEqual([]);
  });

  it('preserves distinct readings when abbreviation would collapse their outlines', () => {
    const system = generateWritingSystem('basalt', {
      type: 'abugida',
      medium: 'stone',
      pictographs: true,
      generations: 2,
    });
    expect(
      system.history.some((era) => era.changes.includes('Added a distinguishing terminal mark')),
    ).toBe(true);
    expect(inventoryScores(features(system)).distinctiveness).toBeGreaterThanOrEqual(
      system.thresholds.distinctiveness,
    );
    expect(
      new Set(Array.from({ length: 90 }, (_, i) => glyphPath(drawTextSign(system, i)))).size,
    ).toBe(90);
  });

  it('escapes seed text in stand-alone SVG and validates configuration bounds', () => {
    expect(specimenSvg(generateWritingSystem('<script>&"'))).toContain('&lt;script&gt;&amp;&quot;');
    for (const options of [
      { generations: -1 },
      { attempts: Infinity },
      { speed: 2 },
      { grammar: { angularity: NaN } },
      { thresholds: { distinctiveness: 1.1 } },
    ]) {
      expect(() => generateWritingSystem('bad', options)).toThrow(RangeError);
    }
  });
});
