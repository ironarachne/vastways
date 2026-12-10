import type { RNG } from '@ironarachne/rng';
import { GLYPH_COLUMNS, GLYPH_ROWS, type Anchor } from './glyph_types';
import type { GlyphComponent, GlyphFamily, GlyphTopology, ScriptGrammar } from './script_types';

export const FRAME_ANCHORS: Anchor[] = GLYPH_ROWS.flatMap((row) =>
  GLYPH_COLUMNS.map((column) => ({ row, column })),
);
export function anchorIndex(anchor: Anchor) {
  return (
    GLYPH_ROWS.indexOf(anchor.row) * GLYPH_COLUMNS.length + GLYPH_COLUMNS.indexOf(anchor.column)
  );
}

// Each pair joins two positions on the 3 by 4 construction grid.
export const TOPOLOGY_TEMPLATES = {
  stem: [
    [1, 4],
    [4, 7],
  ],
  fork: [
    [0, 4],
    [2, 4],
    [4, 7],
  ],
  cycle: [
    [0, 2],
    [2, 8],
    [8, 6],
    [6, 0],
  ],
  'double-cycle': [
    [0, 3],
    [3, 6],
    [6, 8],
    [8, 5],
    [5, 2],
    [2, 0],
    [3, 5],
  ],
  cross: [
    [1, 4],
    [3, 4],
    [4, 5],
    [4, 7],
  ],
  branch: [
    [0, 3],
    [3, 7],
    [3, 5],
  ],
  'open contour': [
    [0, 2],
    [2, 8],
    [8, 6],
  ],
  compound: [
    [0, 4],
    [4, 8],
    [4, 6],
    [6, 9],
  ],
} satisfies Record<string, number[][]>;
type TemplateName = keyof typeof TOPOLOGY_TEMPLATES;

export function connect(
  graph: GlyphTopology,
  a: Anchor,
  b: Anchor,
  component: string,
  reflected = false,
) {
  function node(anchor: Anchor) {
    const existing = graph.nodes.findIndex(
      (p) => p.column === anchor.column && p.row === anchor.row,
    );
    if (existing !== -1) return existing;
    graph.nodes.push({ ...anchor });
    return graph.nodes.length - 1;
  }
  graph.edges.push({ from: node(a), to: node(b), component, reflected });
}

export function validTopology(graph: GlyphTopology, components: GlyphComponent[]): boolean {
  if (!graph.edges.length || new Set(graph.nodes.map(anchorIndex)).size !== graph.nodes.length)
    return false;
  if (graph.nodes.some((a) => !GLYPH_COLUMNS.includes(a.column) || !GLYPH_ROWS.includes(a.row)))
    return false;
  const neighbors = graph.nodes.map(() => [] as number[]);
  const seenEdges = new Set<string>();
  for (const edge of graph.edges) {
    const { from, to } = edge;
    if (
      !neighbors[from] ||
      !neighbors[to] ||
      from === to ||
      !components.some((c) => c.id === edge.component)
    )
      return false;
    const key = [Math.min(from, to), Math.max(from, to)].join('/');
    if (seenEdges.has(key)) return false;
    seenEdges.add(key);
    neighbors[from].push(to);
    neighbors[to].push(from);
  }
  const reached = new Set([0]);
  for (const node of reached) for (const next of neighbors[node]) reached.add(next);
  return reached.size === graph.nodes.length;
}

export function removeEdge(graph: GlyphTopology, index: number): GlyphTopology {
  const result: GlyphTopology = { nodes: [], edges: [] };
  graph.edges.forEach((edge, i) => {
    if (index !== i)
      connect(result, graph.nodes[edge.from], graph.nodes[edge.to], edge.component, edge.reflected);
  });
  return result;
}

export function chooseComponent(rng: RNG, grammar: ScriptGrammar, preferred: string): string {
  if (rng.next() < grammar.reuse * 0.7) return preferred;
  return rng.weighted(
    [
      { item: 'stem', weight: 0.4 + grammar.angularity },
      { item: 'shoulder', weight: 0.3 + 1 - grammar.angularity },
      { item: 'hook', weight: 0.3 + grammar.complexity },
      { item: 'fork', weight: grammar.branching },
      { item: 'bowl', weight: grammar.closure },
      { item: 'accent', weight: grammar.diacritics },
    ].map(({ item, weight }) => ({ value: item, commonality: Math.round(100 * weight) })),
  );
}

export function generateFamilies(rng: RNG, grammar: ScriptGrammar): GlyphFamily[] {
  const weights: Record<TemplateName, number> = {
    stem: 1 + grammar.verticalBias,
    fork: 0.3 + 2 * grammar.branching,
    cycle: 0.1 + 2 * grammar.closure,
    'double-cycle': 0.05 + grammar.closure * grammar.complexity,
    cross: 0.2 + grammar.symmetry,
    branch: 0.2 + grammar.branching,
    'open contour': 0.5 + 1 - grammar.closure,
    compound: 0.1 + grammar.complexity,
  };
  const choices = Object.keys(weights) as TemplateName[];
  return Array.from({ length: 4 }, (_, i) => {
    const template = rng.weighted(
      choices.map((item) => ({ value: item, commonality: Math.round(100 * weights[item]) })),
    );
    choices.splice(choices.indexOf(template), 1);
    const base: GlyphTopology = { nodes: [], edges: [] };
    // One treatment for bent strokes across the family. Long uprights and bars
    // carry its outline and stay simple enough to take a branch or a crossbar.
    const preferred = rng.next() < grammar.angularity ? 'stem' : 'shoulder';
    for (const [a, b] of TOPOLOGY_TEMPLATES[template]) {
      const upright = a % 3 === b % 3;
      connect(base, FRAME_ANCHORS[a], FRAME_ANCHORS[b], upright ? 'stem' : preferred);
    }
    return { id: `Family ${i + 1}`, template, base };
  });
}

export function mutateTopology(
  rng: RNG,
  source: GlyphTopology,
  grammar: ScriptGrammar,
  components: GlyphComponent[],
): GlyphTopology {
  const graph = { nodes: [...source.nodes], edges: source.edges.map((e) => ({ ...e })) };
  // Retain the first family attachment as a recognizable inherited feature.
  const edgeIndex = rng.int(1, graph.edges.length - 1);
  const edge = graph.edges[edgeIndex];
  const occupied = graph.nodes.map(anchorIndex);
  const root = graph.edges[0];
  const free = FRAME_ANCHORS.filter((a) => !occupied.includes(anchorIndex(a)));
  // A branch extends along one guide, or along the shared one-step diagonal.
  // Never drag an interior junction (and all its incident strokes) across the frame.
  const sitesFrom = (node: number) =>
    free.filter((site) => {
      const from = occupied[node],
        to = anchorIndex(site);
      const dx = Math.abs((from % 3) - (to % 3));
      const dy = Math.abs(Math.floor(from / 3) - Math.floor(to / 3));
      return dx + dy === 1 || (grammar.branching >= 0.3 && dx === 1 && dy === 1);
    });
  const edit = rng.item(['extend', 'attach', 'open', 'bend']);
  if (edit === 'open' && graph.edges.length > 2) {
    const smaller = removeEdge(graph, edgeIndex);
    if (validTopology(smaller, components)) return smaller;
  }
  if (edit === 'extend') {
    for (const [tip, joint] of [
      [edge.to, edge.from],
      [edge.from, edge.to],
    ]) {
      if (tip === root.from || tip === root.to) continue;
      if (graph.edges.filter((e) => e.to === tip || e.from === tip).length !== 1) continue;
      const sites = sitesFrom(joint);
      if (sites.length) {
        graph.nodes[tip] = rng.item(sites);
        return graph;
      }
    }
  }
  if (edit !== 'bend' && graph.edges.length < 6) {
    const joins = graph.nodes.map((_, i) => i).filter((i) => sitesFrom(i).length);
    if (joins.length) {
      const joint = rng.item(joins);
      connect(
        graph,
        graph.nodes[joint],
        rng.item(sitesFrom(joint)),
        chooseComponent(rng, grammar, 'stem'),
      );
      return graph;
    }
  }
  edge.component = chooseComponent(rng, grammar, edge.component === 'stem' ? 'shoulder' : 'stem');
  edge.reflected = grammar.symmetry >= 0.3 && rng.next() < 0.5;
  return graph;
}
