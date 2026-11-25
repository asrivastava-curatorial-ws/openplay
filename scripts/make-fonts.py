#!/usr/bin/env python3
"""Builds the tiny font subsets OpenPlay bundles (SIL Open Font License 1.1 sources).
Needs: fonttools + brotli, Ubuntu packages fonts-noto-cjk and fonts-noto-core.
Run: python3 scripts/make-fonts.py"""
from fontTools.ttLib import TTCollection
from fontTools import subset
import os
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets', 'fonts')
os.makedirs(OUT, exist_ok=True)
CJK_TEXT = (
    "王玉飛角金銀桂香歩龍竜馬全圭杏と成"      # shogi
    "帥將仕士相象俥車傌炮砲兵卒楚河漢界"      # xiangqi
    "一二三四五六七八九萬東南西北中發梅蘭菊竹春夏秋冬"  # mahjong
    "虎羊"                                  # tigers and goats
)
SYMBOLS = "♔♕♖♗♘♙♚♛♜♝♞♟▼▲►◄✕●○★☆⚀⚁⚂⚃⚄⚅✓✗♠♥♦♣♤♡♢♧"
ARROWS = "↻↺⇅↶↷⟲⟳←→↑↓"

def sub(src, text, dst, index=None):
    opts = subset.Options(); opts.flavor = 'woff2'; opts.layout_features = ['*']; opts.name_IDs = ['*']; opts.notdef_outline = True
    if index is not None:
        font = TTCollection(src).fonts[index]
    else:
        from fontTools.ttLib import TTFont; font = TTFont(src)
    s = subset.Subsetter(opts); s.populate(text=text); s.subset(font)
    font.flavor = 'woff2'; font.save(dst)
    print(dst, os.path.getsize(dst), 'bytes')

ttc = '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'
col = TTCollection(ttc)
idx = next(i for i, f in enumerate(col.fonts) if 'TC' in f['name'].getDebugName(1))
sub(ttc, CJK_TEXT, os.path.join(OUT, 'openplay-cjk.woff2'), idx)
sub('/usr/share/fonts/truetype/noto/NotoSansSymbols2-Regular.ttf', SYMBOLS, os.path.join(OUT, 'openplay-symbols.woff2'))
sub('/usr/share/fonts/truetype/noto/NotoSansMath-Regular.ttf', ARROWS, os.path.join(OUT, 'openplay-arrows.woff2'))
