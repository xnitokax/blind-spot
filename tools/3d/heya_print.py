# ホテルの部屋の写真（heya.py）を、スマホで撮った写真らしくして、軽い webp にする
#   使い方：python3 tools/3d/heya_print.py <heya.py の書き出し.png> docs/img/heya.webp（pillow・numpy）
import sys
import numpy as np
from PIL import Image, ImageFilter

im = Image.open(sys.argv[1]).convert("RGB").resize((588, 784), Image.LANCZOS)
x = np.asarray(im).astype(float) / 255
h, w, _ = x.shape
glow = np.asarray(im.filter(ImageFilter.GaussianBlur(14))).astype(float) / 255
x = 1 - (1 - x) * (1 - 0.16 * np.clip(glow - 0.35, 0, 1))  # 明るい所が、少しにじむ
x = np.clip((x - 0.02) * 1.12, 0, 1) ** 0.86  # 夜明けの暗い部屋を、スマホが明るくとる
x = x * [1.02, 0.985, 0.94]
yy, xx = np.mgrid[0:h, 0:w]
v = ((xx / w - 0.5) ** 2 + (yy / h - 0.5) ** 2) * 1.0
x *= (1 - 0.42 * v)[..., None]
g = np.random.default_rng(7)
n = g.normal(0, 1, (h, w, 1)) * 0.016 + g.normal(0, 1, (h, w, 3)) * 0.007  # 暗い所の、ざらつき
x = np.clip(x + n * (1.25 - x.mean(2, keepdims=True)), 0, 1)
Image.fromarray((x * 255).round().astype("uint8")).filter(ImageFilter.UnsharpMask(1.1, 60, 2)).save(sys.argv[2], quality=80, method=6)
