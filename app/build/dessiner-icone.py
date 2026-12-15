# Icône : Clawd de face, avec les proportions et couleurs EXACTES du modèle 3D
# d'OpenSpace (scene3d.js › construireClawd / dessinerVisage).
import sys
from PIL import Image, ImageDraw
ICI = sys.argv[1]
S = 4096
CORPS, CLAIR, SOMBRE = (0xc9, 0x6f, 0x52), (0xd9, 0x84, 0x65), (0xa9, 0x55, 0x3a)
ENCRE, TRAIT = (0x1f, 0x1b, 0x16), (0x8d, 0x46, 0x31)
FOND, FOND_O = (246, 236, 216), (226, 208, 178)

def icone(visage):
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    m = S * 0.06; d.rounded_rectangle([m, m, S - m, S - m], radius=S * 0.22, fill=FOND)
    # repère du modèle : 1 unité = U pixels ; le sol (y=0) en bas, x=0 au centre
    U = S * 0.47; X0, Y0 = S / 2, S * 0.80
    R = lambda x0, y0, x1, y1, c: d.rectangle([X0 + x0 * U, Y0 - y1 * U, X0 + x1 * U, Y0 - y0 * U], fill=c)
    d.ellipse([X0 - 0.78 * U, Y0 - 0.06 * U, X0 + 0.78 * U, Y0 + 0.08 * U], fill=FOND_O)  # ombre
    for x in (-0.45, -0.15, 0.15, 0.45): R(x - 0.11, 0, x + 0.11, 0.34, SOMBRE)      # pattes
    for s in (-1, 1): R(s * 0.77 - 0.11, 0.58, s * 0.77 + 0.11, 1.08, SOMBRE)        # bras
    R(-0.65, 0.30, 0.65, 1.30, CORPS)                                                 # corps
    R(-0.66, 1.15, 0.66, 1.31, CLAIR)                                                 # dessus
    # visage : canevas 256x200 posé sur 1,24 x 0,97, centré en y = 0,8
    fx0, fy1 = -0.62, 0.8 + 0.485; k = 1.24 / 256
    P = lambda cx, cy: (X0 + (fx0 + cx * k) * U, Y0 - (fy1 - cy * k) * U)
    if visage == 'carres':
        t = 48
        for cx in (84, 172):
            a, b = P(cx - t / 2, 66), P(cx + t / 2, 66 + t)
            d.rounded_rectangle([a, b], radius=6 * k * U, fill=ENCRE)
            a, b = P(cx - t / 2 + 6, 72), P(cx - t / 2 + 6 + t * .28, 72 + t * .28)
            d.rectangle([a, b], fill=(255, 255, 255))
    else:  # 'joie' : yeux en arcs, joues, sourire
        for cx in (84, 172):
            a, b = P(cx - 22, 70), P(cx + 22, 114)
            d.arc([a, b], 190, 350, fill=ENCRE, width=int(14 * k * U))
        for cx in (46, 210):
            a, b = P(cx - 14, 108), P(cx + 14, 136)
            d.ellipse([a, b], fill=(232, 138, 110))
        d.chord([P(96, 100), P(160, 160)], 0, 180, fill=TRAIT)
    return im

pistes = {'Clawd yeux carrés': icone('carres'), 'Clawd joyeux': icone('joie')}
for i, (k, im) in enumerate(pistes.items()):
    im.resize((1024, 1024), Image.LANCZOS).save(f'{ICI}/clawd-{i + 1}.png')
pl = Image.new('RGB', (640, 640), (245, 245, 245)); d = ImageDraw.Draw(pl); d.rectangle([0, 470, 640, 640], fill=(32, 32, 36))
for i, (k, im) in enumerate(pistes.items()):
    x0 = 20 + i * 310; d.text((x0, 5), k, fill=(40, 40, 40))
    g = im.resize((256, 256), Image.LANCZOS); pl.paste(g, (x0, 20), g); x = x0
    for t in (48, 32, 16):
        p = im.resize((t, t), Image.LANCZOS); pl.paste(p, (x, 300), p); pl.paste(p, (x, 500), p); x += t + 20
pl.save(f'{ICI}/planche-clawd.png'); print('ok')
