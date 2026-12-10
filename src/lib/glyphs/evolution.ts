import { spacingPenalty } from './stroke_spacing';
import type { RNG } from '@ironarachne/rng';
import { MOTIF_CONCEPTS } from './graphemes';
import { openCrowdedStrokes, realizeTopology } from './realization';
import { glyphDistance, measureGlyph } from './glyph_scoring';
import type { Point } from './glyph_types';
import type { GlyphFeatures } from './script_types';
import { MEDIUM_PRESSURES } from './script_style';
import { anchorIndex, connect, FRAME_ANCHORS, removeEdge, validTopology } from './topology';
import type {
  CompositionZone,
  GlyphComponent,
  GlyphGeneration,
  GlyphTopology,
  Grapheme,
  StrokeVocabulary,
  WritingMedium,
} from './script_types';

const MOTIFS = {
  tree: [
    [1, 4],
    [4, 7],
    [0, 4],
    [2, 4],
    [7, 9],
    [7, 11],
  ],
  sun: [
    [1, 5],
    [5, 7],
    [7, 3],
    [3, 1],
    [0, 3],
    [2, 5],
  ],
  water: [
    [0, 4],
    [4, 2],
    [3, 7],
    [7, 5],
    [0, 3],
    [5, 8],
  ],
  bird: [
    [3, 1],
    [1, 4],
    [4, 2],
    [2, 5],
    [4, 7],
    [7, 6],
  ],
  mountain: [
    [6, 0],
    [0, 4],
    [4, 2],
    [2, 8],
    [8, 6],
  ],
};
type Motif = keyof typeof MOTIFS;

export function chooseMotif(rng: RNG, sign: Grapheme) {
  const names = Object.keys(MOTIFS) as Motif[];
  return names.find((name) => MOTIF_CONCEPTS[name].includes(sign.reading)) ?? rng.item(names);
}

export function addPictograph(
  rng: RNG,
  source: GlyphTopology,
  sign: Grapheme,
  motif = chooseMotif(rng, sign),
  accepts: (candidate: GlyphTopology) => boolean = () => true,
) {
  const graph = { nodes: [...source.nodes], edges: [...source.edges] };
  // Borrow up to two connected strokes of the motif. Superimposing an entire
  // pictograph on an unrelated outline creates retraced strokes and tiny counters.
  for (const [a, b] of MOTIFS[motif]) {
    const occupied = graph.nodes.map(anchorIndex);
    const from = occupied.indexOf(a),
      to = occupied.indexOf(b);
    if (from < 0 && to < 0) continue;
    if (
      graph.edges.some((e) => (e.from === from && e.to === to) || (e.from === to && e.to === from))
    )
      continue;
    const candidate = { nodes: [...graph.nodes], edges: [...graph.edges] };
    connect(candidate, FRAME_ANCHORS[a], FRAME_ANCHORS[b], 'stem');
    if (!accepts(candidate)) continue;
    Object.assign(graph, candidate);
    if (graph.edges.length >= source.edges.length + 2) break;
  }
  return { graph, motif };
}

function abbreviate(graph: GlyphTopology, components: GlyphComponent[], count: number) {
  let result = graph;
  for (let step = 0; step < count && result.edges.length > 2; step++) {
    // Keep the family root. Remove a detail only if the remaining strokes stay connected.
    let smaller = result;
    for (let i = result.edges.length - 1; i > 0; i--) {
      const candidate = removeEdge(result, i);
      if (validTopology(candidate, components)) {
        smaller = candidate;
        break;
      }
    }
    if (smaller === result) break;
    result = smaller;
  }
  return result;
}

// Join two consecutive strokes through a degree-two node into one pen movement.
function fuseJoint(graph: GlyphTopology, components: GlyphComponent[]): GlyphTopology {
  if (graph.edges.length < 3) return graph;
  for (const i of graph.nodes.keys()) {
    const incident = graph.edges.filter((e) => e.from === i || e.to === i);
    if (incident.length !== 2 || incident.includes(graph.edges[0])) continue;
    const [a, b] = incident;
    const other = (edge: typeof a) => graph.nodes[edge.from === i ? edge.to : edge.from];
    const fused: GlyphTopology = { nodes: [], edges: [] };
    for (const e of graph.edges) {
      if (!incident.includes(e))
        connect(fused, graph.nodes[e.from], graph.nodes[e.to], e.component, e.reflected);
    }
    connect(fused, other(a), other(b), a.component, a.reflected);
    if (validTopology(fused, components)) return fused;
  }
  return graph;
}

// A short distinguishing mark can survive when abbreviation makes two readings collide.
// Try the closest unused anchors first. The frame bounds the search to twelve sites.
function* distinguishingMarks(graph: GlyphTopology, anchors: Point[]) {
  const terminal = graph.nodes[graph.edges[graph.edges.length - 1].to];
  const start = anchors[anchorIndex(terminal)];
  const occupied = new Set(graph.nodes.map(anchorIndex));
  const sites = FRAME_ANCHORS.filter((a) => !occupied.has(anchorIndex(a)));
  const distance = (a: typeof terminal) => {
    const end = anchors[anchorIndex(a)];
    return Math.hypot(end.x - start.x, end.y - start.y);
  };
  for (const site of sites.sort((a, b) => distance(a) - distance(b))) {
    const marked = { nodes: [...graph.nodes], edges: [...graph.edges] };
    connect(marked, terminal, site, 'accent');
    yield { graph: marked, change: 'Added a distinguishing terminal mark' };
  }
}

export function evolveGeneration(
  rng: RNG,
  parent: GlyphGeneration,
  medium: WritingMedium,
  speed: number,
  anchors: Point[],
  minimumDistance: number,
  zone?: CompositionZone,
): GlyphGeneration {
  const p = MEDIUM_PRESSURES[medium];
  const pressure = speed * (0.55 + 0.45 * p.strokeCost);
  const curveScale = 0.76 + 0.22 * (1 - p.curveCost);
  const vocabulary: StrokeVocabulary = {
    ...parent.vocabulary,
    curvature: parent.vocabulary.curvature * curveScale,
    preferredAngle: parent.vocabulary.preferredAngle * 0.83 + speed * 0.045,
  };
  const components = parent.components.map((component) => {
    if (component.strokes.length > 1 && rng.next() < pressure * (0.55 + 0.4 * p.liftCost)) {
      return {
        id: component.id,
        strokes: [{ ...component.strokes[0], from: { x: 0, y: 0 }, to: { x: 1, y: 0 } }],
      };
    }
    return {
      id: component.id,
      strokes: component.strokes.map((s) => ({ ...s, bend: s.bend * curveScale })),
    };
  });
  const changes: string[] = [];
  const accepted: GlyphFeatures[] = [];
  const forms = parent.forms.map((graph) => {
    const count = Math.floor(pressure * 2.5 + rng.next());
    const shortened = abbreviate(graph, components, count);
    const fused = rng.next() < speed * p.liftCost ? fuseJoint(shortened, components) : shortened;
    const candidates = [
      {
        graph: fused,
        change:
          fused !== shortened ? 'Fused a joint into one stroke' : 'Abbreviated terminal strokes',
      },
      { graph: shortened, change: 'Abbreviated terminal strokes' },
      { graph, change: 'Inherited outline, regularized strokes' },
    ];
    let bestScore = -Infinity;
    let selected = candidates[0],
      feature: GlyphFeatures;
    function* alternatives() {
      yield* candidates;
      yield* distinguishingMarks(fused, anchors);
      const opened = openCrowdedStrokes(graph, components, vocabulary, anchors, zone);
      if (opened !== graph) {
        yield { graph: opened, change: 'Opened crowded strokes' };
        yield* distinguishingMarks(opened, anchors);
      }
    }
    for (const candidate of alternatives()) {
      const drawing = realizeTopology(candidate.graph, components, vocabulary, anchors);
      const measured = measureGlyph(candidate.graph, drawing, components);
      const distance = Math.min(1, ...accepted.map((old) => glyphDistance(old, measured)));
      const crowding = spacingPenalty(drawing, zone);
      const clear = crowding === 0;
      const score = (clear ? 2 : -crowding) + distance;
      if (score > bestScore) {
        bestScore = score;
        selected = candidate;
        feature = measured;
      }
      if (clear && distance >= minimumDistance) break;
    }
    accepted.push(feature!);
    changes.push(
      selected.graph === graph ? 'Inherited outline, regularized strokes' : selected.change,
    );
    return selected.graph;
  });
  return { forms, components, vocabulary, changes };
}
