# 案内の一人遊び「信号機の画像を、ぜんぶ選んでください」の写真を作る：python tools/3d/shingo.py <元の写真のフォルダ> → docs/img/shingo.webp・docs/img/jitensha.webp
#   2027/1/1 nitoka「信号機の画像さ、本物を用意した方がちょっと怖くない？」「突破できるやん。」「ってなるし」
#   元の写真は Poly Haven の街の写真（CC0。クレジットなしで、商用も可）。1枚ずつ取ってきて、フォルダに置く：
#     https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/<名前>.jpg （konigsallee・crosswalk・stuttgart_suburbs・potsdamer_platz・provence_studio）
#   よくある確認画面の写真・マークは使わない。会社のマーク・ナンバー・人の顔が写る所も、切り出さない
import sys
import numpy as np
from PIL import Image, ImageOps
Image.MAX_IMAGE_PIXELS = None
# 写真・まんなかの x y・切り出す幅。はじめの4枚が信号機（annai.js の SHIN と同じ順）
C = [("konigsallee", 2822, 1802, 140), ("konigsallee", 3118, 1985, 165), ("konigsallee", 2100, 2012, 125), ("konigsallee", 92, 1858, 125),
     ("crosswalk", 5250, 2210, 900), ("stuttgart_suburbs", 4620, 2290, 760), ("potsdamer_platz", 6214, 2145, 180), ("potsdamer_platz", 5752, 1944, 106), ("konigsallee", 3745, 1790, 260), ("konigsallee", 5110, 2000, 620)]
W, H = 162, 126
out, src = Image.new("L", (W * 5, H * 2)), {}
for i, (f, x, y, w) in enumerate(C):
    im = src.setdefault(f, Image.open(f"{sys.argv[1]}/{f}.jpg").convert("RGB")); h = w * H / W; x = max(x, w / 2)
    t = np.asarray(im.resize((W, H), Image.LANCZOS, box=(x - w / 2, y - h / 2, x + w / 2, y + h / 2)), np.float32)
    g = t @ np.float32([0.3, 0.59, 0.11]) * 0.55 + t.max(2) * 0.45  # 灯っている赤が、明るく出るように
    g = np.asarray(ImageOps.autocontrast(Image.fromarray(g.clip(0, 255).astype(np.uint8)), cutoff=(1, 0.4)), np.float32) / 255
    out.paste(Image.fromarray((g ** 1.3 * 255).astype(np.uint8)), ((i % 5) * W, i // 5 * H))
out.save("docs/img/shingo.webp", quality=78, method=6)

# 2問目「自転車のタイルを、ぜんぶ選んでください」：自転車の写真1枚を 4×4 のマスに割る
#   2027/1/1 nitoka「短いから、同じ感じで、自転車一枚のやつで、どのタイルが自転車ですかで、自転車が入ってるタイルを選ぶやつも続けてやろう。ちょっとキワキワのタイルで悩んでるって言うあるあるネタも入れたい。」
#   スタンドの先だけが、いちばん下の段の左から2枚目（13番）に、ほんの少し入るように切る。ここを変えたら、annai.js の SHIN.b（自転車の入っているマス）も見直す
a, FW, FH = np.asarray(Image.open(f"{sys.argv[1]}/provence_studio.jpg").convert("RGB"), np.float32), 2800, 2240
h, w = a.shape[:2]; X, Y = np.meshgrid(np.arange(FW) + 0.5 - FW / 2, np.arange(FH) + 0.5 - FH / 2); f, L = FW / 2 / np.tan(np.radians(28)), np.radians(-20)  # まわり全部の写真から、ふつうのカメラの見え方に直す
z, y = f * np.cos(L) + Y * np.sin(L), -Y * np.cos(L) + f * np.sin(L)
u, v = ((np.arctan2(X, z) + np.radians(43)) / (2 * np.pi) + 0.5) * w % w, (0.5 - np.arctan2(y, np.hypot(X, z)) / np.pi) * h
im = Image.fromarray(a[np.clip(v.astype(int), 0, h - 1), np.clip(u.astype(int), 0, w - 1)].astype(np.uint8)).resize((1400, 1120), Image.LANCZOS)
t = np.asarray(im.resize((672, 528), Image.LANCZOS, box=(230, 314, 230 + 4 * 242, 314 + 4 * 190)), np.float32)
g = t @ np.float32([0.9, 0.1, 0]); lo, hi = np.percentile(g, 1), np.percentile(g, 99.5)  # 水色の自転車が、白い床から暗く浮きあがるように、赤で見る
Image.fromarray((((g - lo) / (hi - lo)).clip(0, 1) ** 1.45 * 255).astype(np.uint8)).save("docs/img/jitensha.webp", quality=74, method=6)
