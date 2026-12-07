import type {
  Drawing,
  GlyphComponent,
  GlyphFeatures,
  GlyphTopology,
  GlyphThresholds,
  SelectionReport,
} from './script_types';

export const DEFAULT_THRESHOLDS: GlyphThresholds = { distinctiveness: 0.22, coherence: 0.68 };

export function measureGlyph(
  graph: GlyphTopology,
  drawing: Drawing,
  components: GlyphComponent[],
): GlyphFeatures {
  const cells = new Set<number>();
  let vertical = 0,
    length = 0,
    curved = 0,
    terminals = 0;
  const degrees = graph.nodes.map(() => 0);
  for (const edge of graph.edges) {
    degrees[edge.from]++;
    degrees[edge.to]++;
    const component = components.find((c) => c.id === edge.component)!;
    curved +=
      component.strokes.filter((s) => s.form !== 'straight').length / component.strokes.length;
    terminals += component.strokes.some((s) => s.form === 'dot' || s.form === 'loop') ? 1 : 0;
  }
  for (const path of drawing) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const distance = Math.hypot(dx, dy);
      length += distance;
      vertical += Math.abs(dy);
      const steps = Math.max(1, Math.ceil(distance * 32));
      for (let n = 0; n <= steps; n++) {
        const x = Math.min(11, Math.floor((a.x + (dx * n) / steps) * 12));
        const y = Math.min(11, Math.floor((a.y + (dy * n) / steps) * 12));
        cells.add(y * 12 + x);
      }
    }
  }
  const edges = graph.edges.length;
  const occupied = [...cells].sort((a, b) => a - b);
  const meanX = occupied.reduce((sum, c) => sum + ((c % 12) + 0.5) / 12, 0) / occupied.length;
  return {
    cells: occupied,
    edges,
    endpoints: degrees.filter((d) => d === 1).length,
    branches: degrees.filter((d) => d > 2).length,
    cycles: edges - graph.nodes.length + 1,
    componentIds: [...new Set(graph.edges.map((e) => e.component))],
    style: [
      curved / edges,
      terminals / edges,
      vertical / Math.max(length, 0.001),
      Math.min(1, drawing.length / (edges * 3)),
    ],
    balance: 1 - 2 * Math.abs(meanX - 0.5),
  };
}

export function glyphDistance(a: GlyphFeatures, b: GlyphFeatures) {
  const ink = new Set(b.cells);
  const overlap = a.cells.filter((cell) => ink.has(cell)).length;
  return 1 - overlap / (a.cells.length + b.cells.length - overlap);
}

export function styleAgreement(a: GlyphFeatures, b: GlyphFeatures) {
  return 1 - a.style.reduce((sum, v, i) => sum + Math.abs(v - b.style[i]), 0) / a.style.length;
}

export function inventoryScores(features: GlyphFeatures[]) {
  let distance = 1,
    agreement = 0,
    pairs = 0;
  features.forEach((a, i) => {
    for (const b of features.slice(0, i)) {
      distance = Math.min(distance, glyphDistance(a, b));
      agreement += styleAgreement(a, b);
      pairs++;
    }
  });
  return { distinctiveness: distance, coherence: pairs ? agreement / pairs : 1 };
}

export function assessCandidate(
  feature: GlyphFeatures,
  accepted: GlyphFeatures[],
  limits: GlyphThresholds,
): SelectionReport {
  const distance = Math.min(1, ...accepted.map((other) => glyphDistance(feature, other)));
  const coherence = accepted.length
    ? accepted.reduce((sum, other) => sum + styleAgreement(feature, other), 0) / accepted.length
    : 1;
  const reasons = [];
  if (distance < limits.distinctiveness) reasons.push('too similar to another sign');
  if (coherence < limits.coherence) reasons.push('outside script style');
  return { attempts: 1, distance, coherence, reasons, metThresholds: !reasons.length };
}
