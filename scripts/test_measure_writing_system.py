import unittest

from PIL import Image, ImageDraw

from measure_writing_system import gap_counts, measure


class FontComparisonTests(unittest.TestCase):
    def test_gap_count_excludes_outer_margins_and_counts_each_bounded_gap(self):
        strokes = Image.new("L", (36, 20))
        pen = ImageDraw.Draw(strokes)
        for left in (5, 10, 22):
            pen.rectangle((left, 3, left + 2, 12), fill=255)
        # Ten rows each contain a two-pixel gap and a nine-pixel gap.
        self.assertEqual(gap_counts(strokes), (10, 20))

    def test_shifted_copy_is_the_closest_pair_at_word_size(self):
        def upright(x):
            glyph = Image.new("L", (64, 64))
            ImageDraw.Draw(glyph).rectangle((x, 4, x + 4, 50), fill=255)
            return glyph

        report = measure({"first": upright(10), "copy": upright(36),
                          "bar": upright(20).transpose(Image.Transpose.TRANSPOSE)})
        self.assertEqual(report["closest_distance"], 0)
        self.assertEqual(report["closest_pair"], ["first", "copy"])
        self.assertGreater(report["direction_spread"], 0)
