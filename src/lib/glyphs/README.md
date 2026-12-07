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

## Writing systems

`generateWritingSystem(seed, options)` returns serializable grapheme identities, four
families of anchor graphs, a six-component stroke vocabulary, history and sample words.
The default alphabet has twenty signs. Choose `type` for other inventories, `medium`
for the writing tool, and `generations`, `speed` and `pictographs` for historical forms.
Optional `grammar` overrides use values from zero to one. Selection reports record
the closest distance and style agreement during family construction. Set `thresholds`
and `attempts` to tune selection or inspect its best fallback.

`drawGrapheme(system, index, stage?)` returns normalized strokes, including historical
forms or independent vowel marks. `drawTextSign(system, index)` resolves the signs in
sample words. For an abugida its index is the consonant index times the number of vowels,
plus the vowel index. Column zero carries the inherent vowel /ə/ on the bare base.
Columns one through five apply the corresponding vowel marks. `sampleSvg` and `specimenSvg` export self-contained SVGs.

Generate a specimen with
`npx vite-node scripts/render_writing_system.ts --seed estuary --type abugida --medium brush --generations 2 --pictographs --out /tmp/estuary.svg`.
