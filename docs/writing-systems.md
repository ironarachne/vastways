# Generated writing systems

**Status:** Implemented under the advance design approval for issues #268–#281.

## Construction

A script owns one normalized frame, stroke vocabulary, six reusable components and four
glyph families. A component describes strokes in local coordinates along a chord. A graph
edge names a component and attaches its ends to two distinct frame anchors. Endpoints
therefore agree exactly at junctions. Reflecting a component changes the side of its
chord on which detail falls. Sampled polylines provide one reusable geometry output for
scoring, historical comparisons, composed syllables and SVG.

## Domain model

```mermaid
classDiagram
    class ScriptGrammar {
        +number angularity
        +number symmetry
        +number verticalBias
        +number closure
        +number branching
        +number diacritics
        +number reuse
        +number complexity
        +number familyResemblance
    }
    class StrokeVocabulary {
        +StrokeForm[] allowed
        +number curvature
        +number preferredAngle
        +Terminal terminal
    }
    class GlyphComponent {
        +string id
        +ComponentStroke[] strokes
    }
    class GlyphTopology {
        +Anchor[] nodes
        +GlyphEdge[] edges
    }
    class GlyphEdge {
        +number from
        +number to
        +string component
        +boolean reflected
    }
    class GlyphFamily {
        +string id
        +GlyphTopology base
    }
    GlyphFamily "1" o-- "1" GlyphTopology
    GlyphTopology "1" *-- "*" GlyphEdge
    GlyphEdge "*" --> "1" GlyphComponent
    GlyphComponent "*" --> "1" StrokeVocabulary
    ScriptGrammar --> StrokeVocabulary
```

Select topology templates and component preferences once per family. Derive members by
editing the base graph. Validate connectivity, distinct anchors, usable edges and legal
components before realization. Score the resulting ink footprint against accepted members
and compare component/style features with the shared script. Keep the best candidate within
a fixed attempt budget and record unmet thresholds. Grammar and medium affect probabilities
and costs across the script. The same graph can be realized under another vocabulary.

```mermaid
classDiagram
    class WritingSystem {
        +string seed
        +WritingSystemType type
        +WritingMedium medium
        +string inherentVowel
        +GraphemeInventory inventory
        +GlyphGeneration[] history
    }
    class Grapheme {
        +string id
        +string reading
        +GraphemeRole role
    }
    class GlyphGeneration {
        +GlyphTopology[] forms
        +GlyphComponent[] components
    }
    class GraphemeInventory {
        +Grapheme[] graphemes
    }
    class CompositionRule {
        +CompositionZone zone
        +string vowel
        +string operation
        +string component
    }
    WritingSystem "1" *-- "1" GraphemeInventory
    GraphemeInventory "1" *-- "*" Grapheme
    WritingSystem "1" *-- "*" GlyphGeneration
    WritingSystem "1" *-- "*" CompositionRule
    GlyphGeneration "*" --> "*" Grapheme : preserves identity
```

Alphabets and abjads assign signs to sounds, syllabaries to syllables, logographies to
concepts, and mixed inventories to both sounds and concepts. An abugida has a consonant
inventory, an inherent vowel /ə/ on each bare base, and five separate vowel modifiers. Its composition rule reserves a band around the
base, so the same base and mark survive across the syllable matrix. Some vowels also substitute or reflect
the terminal component. A stable root anchors each member of a family.

Optional pictographic ancestors identify concepts and add shared iconic subgraphs.
Successive generations inherit component identifiers and grapheme identities. Medium
and speed influence how much detail is lost and how the inherited strokes are drawn.
When abbreviation brings two readings too close, try retaining detail and then a short terminal
mark on an unused anchor. Retain each stage so a reader can trace a selected sign. One seeded stream supplies
generation choices. Drawing, measurement and export consume the resulting plain data.

## Showcase and verification

An experimental utility at `/writing-system` exposes the seed, system, medium, history
and sample writing. The library and a specimen CLI share SVG rendering with the workshop
panel. SVG export preserves the displayed writing. Vault editing is outside these issues.

Test all six inventory types, family reuse, grammar and medium contrasts, validity,
candidate limits, composition, ancestry, deterministic SVG and escaping. Exercise the
route with a locked seed, inspect it at phone widths and include specimen images in the PR.

## Specimens

The quill alphabet uses the seed `estuary` and zero historical generations. The stone
abugida uses `basalt`, pictographic ancestors and two generations. Its matrix shows
the inherent vowel and the same five marks across all fifteen consonants.

![Quill alphabet](writing-system-alphabet.png)

![Stone abugida with consonant and vowel combinations](writing-system-abugida.png)

Reproduce the vector originals from the repository root.

```sh
npx vite-node scripts/render_writing_system.ts --seed estuary --type alphabet --medium quill --out /tmp/estuary.svg
npx vite-node scripts/render_writing_system.ts --seed basalt --type abugida --medium stone --generations 2 --pictographs --out /tmp/basalt.svg
```

## Measuring legibility

Family members keep their root stroke. A new branch follows a frame guide or a one-step
diagonal, and moving a tip keeps its joint in place. Selection compares the ink at text size
after aligning horizontal bearings. It checks for strokes that track within a pen width plus
a pixel of each other for a sustained run, and for enclosed spaces that collapse to a few
pixels. The same checks apply to pictographic details, historical changes, and the compressed
body of an abugida. An optional terminal substitution reverts to the base if it crowds the
finished syllable. The five vowel marks use simple strokes that stay visible at modifier size.

Run the independent font comparison on either exported vector specimen. It needs Python 3,
Pillow, fontTools, the `rsvg-convert` executable and DejaVu Sans. Supply an explicit TrueType
file with `--font` and select its supported reference scripts with `--scripts`. The JSON
records the font's SHA-256 digest so later comparisons can use the same outlines.

```sh
python3 scripts/measure_writing_system.py /tmp/estuary.svg
python3 scripts/measure_writing_system.py /tmp/basalt.svg
```

The comparison reads the labeled base inventory from the SVG, preserving pen width, caps and
joins. It rasterizes the reference letters from the font. Each inventory is scaled uniformly
to a median ink height of 16 pixels. Three measurements answer different questions.

- **Subpixel gap fraction** counts horizontal and vertical gaps bounded by ink at four times
  resolution. It reports the fraction narrower than one output pixel. Acute joins can also
  contribute to this fraction.
- **Nearest-letter distance** compares centered, antialiased text-size masks using one minus
  their weighted intersection over union. Zero means identical ink. The report includes the
  median nearest distance and the closest labeled pair.
- **Direction spread** measures how far a typical letter's distribution of contour angles
  differs from the inventory average. It helps identify inventories with inconsistent stroke
  directions.

The report flags measurements outside the range of equally sized samples of Latin, Greek,
Cyrillic, Georgian and Hebrew letters. For larger inventories it also reports the full set
and identifies the sample size used for comparison. These measurements guide visual review.
The choice of reference typeface, pen weight and script can all influence the results.

| Specimen                  | Subpixel gaps before → after | Closest-pair distance before → after | Direction spread after |
| ------------------------- | ---------------------------- | ------------------------------------ | ---------------------- |
| `estuary`, quill alphabet | 11.49% → 3.86%               | 0.528 → 0.559                        | 0.199                  |
| `basalt`, stone abugida   | 11.66% → 6.05%               | 0.485 → 0.628                        | 0.316                  |

The baseline is PR commit `df6af921`. With DejaVu Sans Book (SHA-256
`6038a160b491e121c1f12c7bccb4a9c8730296e3adc1086a059404ed84b7451c`), both revised
inventories fall inside the reference direction-spread range. The quill alphabet also falls
inside the reference gap range. The stone abugida exceeds its reference gap range of
2.20–4.34%. Both inventories have a higher median nearest-letter distance than the reference
samples. The matrix has separate regression coverage for spacing in all 90 combinations.

As a separate check, alphabets generated with seeds `headwater` and `tidal` had fewer
subpixel gaps in all five media. Across those ten inventories the mean fraction fell from
12.20% to 6.82%.
