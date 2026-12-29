# L'icône : un Lumignon dans la nuit. Son portrait (build/portrait.png) sort
# directement du modèle 3D de l'appli : Monde.portrait({ teinte, accessoire }, false, 1024).
# Lancer : python build/dessiner-icone.py  (dans app/, avec Pillow)
import os
from PIL import Image, ImageDraw, ImageFilter
ICI = os.path.dirname(os.path.abspath(__file__))
S = 2048
fond = Image.new('RGBA', (S, S))
d = ImageDraw.Draw(fond)
HAUT, BAS = (35, 38, 88), (116, 86, 138)
for y in range(S):
    k = (y / S) ** 1.3
    d.line([(0, y), (S, y)], fill=tuple(int(a + (b - a) * k) for a, b in zip(HAUT, BAS)) + (255,))
for x, y, r in ((420, 420, 13), (1600, 340, 16), (1740, 760, 11), (300, 860, 11), (1250, 250, 9)):
    d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 244, 220, 230))
d.ellipse([-500, 1610, S + 500, 3400], fill=(226, 232, 250, 255))           # la neige
lueur = Image.new('RGBA', (S, S), (0, 0, 0, 0))
ImageDraw.Draw(lueur).ellipse([S / 2 - 560, 60, S / 2 + 560, 1180], fill=(255, 184, 92, 185))
fond.alpha_composite(lueur.filter(ImageFilter.GaussianBlur(170)))
ombre = Image.new('RGBA', (S, S), (0, 0, 0, 0))
ImageDraw.Draw(ombre).ellipse([S / 2 - 560, 1650, S / 2 + 560, 1850], fill=(60, 50, 100, 150))
fond.alpha_composite(ombre.filter(ImageFilter.GaussianBlur(40)))
p = Image.open(os.path.join(ICI, 'portrait.png')).convert('RGBA'); p = p.crop(p.getbbox())
k = 1600 / p.height; p = p.resize((int(p.width * k), 1600), Image.LANCZOS)
fond.alpha_composite(p, ((S - p.width) // 2, 165))
masque = Image.new('L', (S, S), 0); m = int(S * .05)
ImageDraw.Draw(masque).rounded_rectangle([m, m, S - m, S - m], radius=int(S * .22), fill=255)
fin = Image.new('RGBA', (S, S), (0, 0, 0, 0)); fin.paste(fond, (0, 0), masque)
fin.resize((1024, 1024), Image.LANCZOS).save(os.path.join(ICI, 'icon.png'))
fin.resize((256, 256), Image.LANCZOS).save(os.path.join(ICI, 'icon.ico'), sizes=[(t, t) for t in (16, 24, 32, 48, 64, 128, 256)])
