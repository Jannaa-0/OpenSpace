# L'icône : un collègue devant une baie vitrée. Son portrait (build/portrait.png)
# sort directement du modèle 3D : Monde.portrait({ teinte, accessoire }, false, 1024).
# Lancer : python build/dessiner-icone.py  (dans app/, avec Pillow)
import os
from PIL import Image, ImageDraw, ImageFilter
ICI = os.path.dirname(os.path.abspath(__file__))
S = 2048
fond = Image.new('RGBA', (S, S), (61, 76, 105, 255))                          # le mur
d = ImageDraw.Draw(fond)
# la baie vitrée, et le matin derrière
X0, Y0, X1, Y1 = 300, 300, S - 300, 1360
HAUT, BAS = (126, 178, 205), (250, 214, 168)
for y in range(Y0, Y1):
    k = (y - Y0) / (Y1 - Y0)
    d.line([(X0, y), (X1, y)], fill=tuple(int(a + (b - a) * k) for a, b in zip(HAUT, BAS)) + (255,))
for x in (X0, X0 + (X1 - X0) // 3, X0 + 2 * (X1 - X0) // 3, X1):
    d.rounded_rectangle([x - 26, Y0 - 26, x + 26, Y1 + 26], radius=20, fill=(38, 43, 58, 255))
for y in (Y0, Y0 + 330, Y1):
    d.rounded_rectangle([X0 - 26, y - 26, X1 + 26, y + 26], radius=20, fill=(38, 43, 58, 255))
d.rectangle([0, 1560, S, S], fill=(214, 164, 108, 255))                        # le parquet
d.rectangle([0, 1530, S, 1566], fill=(246, 237, 221, 255))                     # la plinthe
ombre = Image.new('RGBA', (S, S), (0, 0, 0, 0))
ImageDraw.Draw(ombre).ellipse([S / 2 - 560, 1610, S / 2 + 620, 1800], fill=(70, 40, 30, 170))
fond.alpha_composite(ombre.filter(ImageFilter.GaussianBlur(44)))
p = Image.open(os.path.join(ICI, 'portrait.png')).convert('RGBA'); p = p.crop(p.getbbox())
L = 1480; k = L / p.width; p = p.resize((L, int(p.height * k)), Image.LANCZOS)
fond.alpha_composite(p, ((S - p.width) // 2, 1800 - p.height))
masque = Image.new('L', (S, S), 0); m = int(S * .05)
ImageDraw.Draw(masque).rounded_rectangle([m, m, S - m, S - m], radius=int(S * .22), fill=255)
fin = Image.new('RGBA', (S, S), (0, 0, 0, 0)); fin.paste(fond, (0, 0), masque)
fin.resize((1024, 1024), Image.LANCZOS).save(os.path.join(ICI, 'icon.png'))
fin.resize((256, 256), Image.LANCZOS).save(os.path.join(ICI, 'icon.ico'), sizes=[(t, t) for t in (16, 24, 32, 48, 64, 128, 256)])
