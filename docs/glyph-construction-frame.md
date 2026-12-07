# Glyph construction frame

**Status:** Implemented for [issue #267](https://github.com/ironarachne/vastways/issues/267) after domain model approval.

Glyphs in one script need a common baseline, height and horizontal extent. A frame
gives authors twelve named intersections. A skeleton refers to those intersections
so its strokes meet even when an author varies the frame or adds jitter.

## Domain model

The `src/lib/glyphs` library uses a unit square with its origin at the top
left. A `Point` uses the existing geometry `Vertex` shape with the additional
contract that both coordinates are finite and in the inclusive range 0–1.

```mermaid
classDiagram
    class GlyphFrame {
        +number left
        +number center
        +number right
        +number top
        +number midline
        +number baseline
        +number descender
    }
    class Anchor {
        +Column column
        +Row row
    }
    class Point {
        +number x
        +number y
    }
    class Path {
        +Anchor start
        +Stroke[] strokes
    }
    class Stroke {
        +Anchor to
    }
    Path "1" --> "1" Anchor : starts at
    Path "1" *-- "1..*" Stroke : in drawing order
    Stroke "*" --> "1" Anchor : ends at
    GlyphFrame "1" ..> "12" Anchor : defines intersections
    Anchor ..> Point : resolves within frame
```

`Column` is the union of `left`, `center` and `right`. `Row` is the union of
`top`, `midline`, `baseline` and `descender`. The default frame places
columns at 0.15, 0.50 and 0.85, and rows at 0.10, 0.40, 0.70 and 0.90.
Custom metrics must increase strictly in the indicated order along each axis.

A skeleton is an ordered array of paths. Each path begins with a pen move to
`start` and contains one or more straight strokes. A stroke runs from the current
anchor to `to`, which becomes the start of the next stroke. Starting a second path
lifts the pen. For example, a crossbar can start a new path at left/midline
and meet a stem at center/midline. A closed contour can return to its start.
This first primitive is sufficient to test construction. Issue #268 introduces
the script-specific vocabulary.

## Resolving a skeleton

Resolution takes a frame, the paths, a seed and an optional maximum jitter in
normalized units (default zero). It returns one ordered `Point[]` per path,
including its start. A demo can scale these points to any viewport and draw
each path as a polyline.

Resolve all twelve intersections once per skeleton, in row order and then column
order, using one local `RNG(seed)`. For each axis, draw a symmetric offset bounded
by the requested maximum, the distance to either edge of the unit square, and
one quarter of the distance to the nearest adjacent metric on that axis. This
keeps rows and columns ordered even on a tightly spaced custom frame. Zero jitter
returns the exact metric intersections. All references to a given row/column
pair use the same resolved point, including references from different paths.
Resolving intersections in frame order also makes their positions independent
of stroke order. Reject out-of-range or unordered metrics and negative or
non-finite jitter at the resolution boundary.

## Acceptance examples

The SVG specimen draws three hand-authored skeletons over copies of the default
frame. A chevron places its feet on the baseline and
its peak at center/top. A cross has a horizontal and a vertical path that both
visit center/midline. A hooked stem extends to the descender and turns right.
The specimen owns the SVG styling and viewport transforms.

![Chevron, cross and hooked stem on exact and jittered anchors](glyph-skeletons.svg)

Reproduce the specimen from the repository root with
`npx vite-node scripts/render_glyph_skeletons.ts --seed frame-study --out docs/glyph-skeletons.svg`.
