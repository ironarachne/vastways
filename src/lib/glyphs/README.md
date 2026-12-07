# Glyph construction

`resolveGlyphSkeleton(frame, paths, seed, maxJitter = 0)` returns one normalized
polyline per pen path. Coordinates increase rightward and downward. To lower
the baseline for a script, for example, pass `{ ...DEFAULT_GLYPH_FRAME, baseline: 0.8 }`.
Each row and column must stay inside the unit square and in its original order.

```ts
import { DEFAULT_GLYPH_FRAME, resolveGlyphSkeleton, type Path } from '$lib/glyphs';

const stem: Path = {
  start: { column: 'center', row: 'top' },
  strokes: [{ to: { column: 'center', row: 'baseline' } }],
};
const [polyline] = resolveGlyphSkeleton(DEFAULT_GLYPH_FRAME, [stem], 'reed', 0.02);
```

Reuse an anchor anywhere in the skeleton to keep a junction connected. Jitter is
an upper bound on displacement per axis. The resolver reduces it near frame
edges and closely spaced guides. The same frame, seed and jitter resolve each
anchor identically across skeletons.

See the [construction frame and specimen](../../../docs/glyph-construction-frame.md).
