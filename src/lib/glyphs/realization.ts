import { spacingPenalty } from './stroke_spacing';
import type { RNG } from '@ironarachne/rng';
import { DEFAULT_GLYPH_FRAME, resolveGlyphSkeleton } from './construction_frame';
import { GLYPH_ROWS, type Path, type Point } from './glyph_types';
import { anchorIndex, removeEdge, validTopology } from './topology';
import type {
  ComponentStroke,
  CompositionZone,
  Drawing,
  GlyphComponent,
  GlyphTopology,
  StrokeVocabulary,
} from './script_types';

export function scriptAnchors(rng: RNG, verticalBias: number): Point[] {
  const frame = {
    ...DEFAULT_GLYPH_FRAME,
    left: 0.12 + 0.16 * verticalBias,
    right: 0.88 - 0.16 * verticalBias,
  };
  const guides: Path[] = GLYPH_ROWS.map((row) => ({
    start: { row, column: 'left' },
    strokes: [{ to: { row, column: 'center' } }, { to: { row, column: 'right' } }],
  }));
  return resolveGlyphSkeleton(frame, guides, rng, 0.018).flat();
}

function strokePoints(stroke: ComponentStroke): Point[] {
  const { form, from, to, bend } = stroke;
  if (form === 'straight') return [from, to];
  return Array.from({ length: 17 }, (_, i) => {
    const t = i / 16;
    const phase = t * Math.PI * 2;
    if (form === 'dot')
      return { x: from.x + bend * Math.cos(phase), y: from.y + bend * Math.sin(phase) };
    const u = form === 'loop' ? (1 - Math.cos(phase)) / 2 : t;
    const v = bend * Math.sin(form === 'arc' ? Math.PI * t : phase);
    const dx = to.x - from.x,
      dy = to.y - from.y;
    return { x: from.x + dx * u - dy * v, y: from.y + dy * u + dx * v };
  });
}

export function realizeComponent(
  component: GlyphComponent,
  vocabulary: StrokeVocabulary,
  a: Point,
  b: Point,
  reflected = false,
): Drawing {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  return component.strokes.map((stroke) => {
    if (!vocabulary.allowed.includes(stroke.form))
      throw new Error(`Disallowed stroke: ${stroke.form}`);
    return strokePoints(stroke).map((p) => {
      const offset = reflected ? -p.y : p.y;
      const y = a.y + p.x * dy + offset * dx;
      const x = a.x + p.x * dx - offset * dy + (y - 0.5) * vocabulary.preferredAngle;
      return { x: Math.max(0.015, Math.min(0.985, x)), y: Math.max(0.015, Math.min(0.985, y)) };
    });
  });
}

export function realizeTopology(
  graph: GlyphTopology,
  components: GlyphComponent[],
  vocabulary: StrokeVocabulary,
  anchors: Point[],
): Drawing {
  if (!validTopology(graph, components)) throw new Error('Invalid glyph topology');
  const points = graph.nodes.map((anchor) => anchors[anchorIndex(anchor)]);
  return graph.edges.flatMap((edge) => {
    const component = components.find((c) => c.id === edge.component)!;
    return realizeComponent(
      component,
      vocabulary,
      points[edge.from],
      points[edge.to],
      edge.reflected,
    );
  });
}

// A bounded search can exhaust its budget, and a new pen can close up an
// inherited shape. Keep the family root and remove the least legible detail.
export function openCrowdedStrokes(
  source: GlyphTopology,
  components: GlyphComponent[],
  vocabulary: StrokeVocabulary,
  anchors: Point[],
  zone?: CompositionZone,
) {
  const crowding = (g: GlyphTopology) =>
    spacingPenalty(realizeTopology(g, components, vocabulary, anchors), zone);
  let graph = source;
  let run = crowding(graph);
  while (run > 0 && graph.edges.length > 1) {
    let best = graph;
    let least = Infinity;
    for (let i = graph.edges.length - 1; i > 0; i--) {
      const candidate = removeEdge(graph, i);
      if (!validTopology(candidate, components)) continue;
      const length = crowding(candidate);
      if (length < least) {
        best = candidate;
        least = length;
      }
      if (least === 0) break;
    }
    if (best === graph) break;
    graph = best;
    run = least;
  }
  return graph;
}
