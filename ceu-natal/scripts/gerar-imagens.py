"""Gera assets/img/og.png (1200x630) e os ícones PNG (180, 192, 512) com Pillow.
Uso (na pasta ceu-natal): python3 scripts/gerar-imagens.py
"""
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

RAIZ = Path(__file__).resolve().parent.parent
IMG = RAIZ / "assets" / "img"
FONTES = RAIZ / "assets" / "fonts"
FUNDO = (10, 23, 36)
OURO = (214, 170, 123)
OURO_FORTE = (241, 205, 163)
TEXTO = (245, 243, 237)
SUAVE = (188, 203, 212)


def estrela(d, cx, cy, r, cor):
    pts = []
    for i in range(8):
        ang = math.pi / 4 * i - math.pi / 2
        raio = r if i % 2 == 0 else r * 0.28
        pts.append((cx + raio * math.cos(ang), cy + raio * math.sin(ang)))
    d.polygon(pts, fill=cor)


def fonte(nome, tamanho, peso=None):
    f = ImageFont.truetype(str(FONTES / nome), tamanho)
    if peso is not None:
        try:
            f.set_variation_by_axes([peso] if "manrope" in nome else [72, peso, 0, 1])
        except Exception:
            pass
    return f


def icone(tam):
    esc = 4
    im = Image.new("RGB", (tam * esc, tam * esc), FUNDO)
    d = ImageDraw.Draw(im)
    s = tam * esc
    c = s / 2
    d.ellipse([c - s * 0.38, c - s * 0.38, c + s * 0.38, c + s * 0.38], outline=OURO, width=max(2, int(s * 0.04)))
    estrela(d, c, c, s * 0.30, OURO_FORTE)
    im.resize((tam, tam), Image.LANCZOS).save(IMG / f"icon-{tam}.png", optimize=True)


def og():
    w, h = 1200, 630
    im = Image.new("RGB", (w, h), FUNDO)
    d = ImageDraw.Draw(im)
    # brilho radial suave no topo
    for i in range(260, 0, -4):
        a = int(40 * (1 - i / 260))
        d.ellipse([w / 2 - i * 3, -i * 1.2, w / 2 + i * 3, i * 1.2], fill=(10 + a // 2, 23 + a, 36 + a))
    rnd = random.Random(7)
    for _ in range(140):
        x, y = rnd.randrange(w), rnd.randrange(h)
        r = rnd.choice([1, 1, 1, 2])
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 240 if r == 2 else 255, 210 if r == 2 else 255))
    estrela(d, 120, 135, 34, OURO_FORTE)
    titulo = fonte("fraunces.ttf", 96, 600)
    sub = fonte("manrope.ttf", 38, 500)
    marca = fonte("fraunces.ttf", 44, 700)
    d.text((170, 108), "Céu Natal", font=marca, fill=TEXTO)
    d.text((80, 230), "Seu signo sozinho", font=titulo, fill=TEXTO)
    d.text((80, 340), "não conta a história.", font=titulo, fill=OURO)
    d.text((82, 482), "Sol, Lua e Ascendente explicados com clareza.", font=sub, fill=SUAVE)
    d.text((82, 534), "ceunatal.com.br", font=sub, fill=OURO_FORTE)
    im.save(IMG / "og.png", optimize=True)


if __name__ == "__main__":
    IMG.mkdir(parents=True, exist_ok=True)
    for t in (180, 192, 512):
        icone(t)
    og()
    print("Imagens geradas em", IMG)
