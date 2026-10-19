"""Builds public/fonts/long-comma.woff2: the comma of JetBrains Mono, alone, narrowed.

Every number of the interface is to have the same comma: the long one of JetBrains Mono, the font of the figures in
the tables. In JetBrains Mono a comma is as wide as a digit (600 units), so drawn as it is among the proportional
digits of the large numbers (IBM Plex Sans) or in the text (Inter) it leaves a gap on each side. This keeps its outline,
at every weight, and narrows its width to WIDTH, the outline centred in it. index.css puts it first in the fonts of
the large numbers and of the text (unicode-range U+002C); the figures in JetBrains Mono keep their own comma.

Run from frontend/, once the packages are installed (pip install fonttools brotli):
    python scripts/long_comma.py
"""
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

SOURCE = Path("node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2")
TARGET = Path("public/fonts/long-comma.woff2")
# The width of the comma, in units of the em (1000): its ink is 210 wide at the normal weight, so about 55 on each
# side, about what the digits of IBM Plex Sans and of Inter leave
WIDTH = 320


def main():
    font = TTFont(SOURCE)
    options = subset.Options()
    options.flavor = "woff2"
    options.layout_features = []
    options.name_IDs = ["*"]
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=[0x2C])
    subsetter.subset(font)

    name = font.getBestCmap()[0x2C]
    glyphs = font["glyf"]
    glyph = glyphs[name]
    advance, _ = font["hmtx"][name]
    # The space left on each side keeps the proportions of the original, where the comma sits a little left of the
    # middle to look centred. The variations of the outline (gvar) are relative to its points, so they move with it.
    ink = glyph.xMax - glyph.xMin
    left = (WIDTH - ink) * glyph.xMin / (advance - ink)
    shift = round(left - glyph.xMin)
    glyph.coordinates.translate((shift, 0))
    glyph.recalcBounds(glyphs)
    font["hmtx"][name] = (WIDTH, glyph.xMin)
    # The width stays WIDTH at every weight: the variations of the widths of the font are dropped
    if "HVAR" in font:
        del font["HVAR"]
    font["hhea"].advanceWidthMax = WIDTH

    TARGET.parent.mkdir(parents=True, exist_ok=True)
    font.flavor = "woff2"
    font.save(TARGET)
    print(f"{TARGET}: {TARGET.stat().st_size} bytes, comma {WIDTH} wide, outline moved by {shift}")


if __name__ == "__main__":
    main()
