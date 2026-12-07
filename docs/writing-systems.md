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
