"""Generates the app icon, splash image and Android adaptive icon layers.

Design: the app's "sunset" mark, the same composition as HeroArt in
src/ui/components.tsx: an orange sun setting behind a wide ink hill on warm
paper, with a thin horizon line above. Sun = the assistant, hill = the device
it lives on: "intelligence that stays on your phone".

Usage: analysis/.venv/bin/python scripts/generate_icons.py   (needs Pillow)
"""

from pathlib import Path

from PIL import Image, ImageDraw

ASSETS = Path(__file__).resolve().parent.parent / "assets"
S = 1024
SS = 4  # supersampling factor for smooth edges

PAPER = (232, 227, 217, 255)  # #E8E3D9 (surfaceAlt, same tile as HeroArt)
LINE = (210, 202, 188, 255)  # horizon line
ORANGE = (228, 87, 46, 255)  # #E4572E
INK = (21, 20, 18, 255)  # #151412


def mark(size: int, bg, sun, hill, line) -> Image.Image:
    """Draws the sunset mark on a size×size canvas (proportions match HeroArt)."""
    img = Image.new("RGBA", (size, size), bg)
    d = ImageDraw.Draw(img)
    if line:
        lw = max(1, int(size * 0.012))
        y = int(size * 0.2)
        d.rectangle([size * 0.12, y, size * 0.88, y + lw], fill=line)
    if sun:
        r = size * 0.25
        cx, cy = size * 0.38 + r, size * 0.3 + r
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=sun)
    if hill:
        hr = size * 0.75
        cx, cy = -size * 0.55 + hr, size * 0.62 + hr
        d.ellipse([cx - hr, cy - hr, cx + hr, cy + hr], fill=hill)
    return img


def render(bg, sun, hill, line, size=S):
    big = mark(size * SS, bg, sun, hill, line)
    return big.resize((size, size), Image.LANCZOS)


def make_icon():
    icon = render(PAPER, ORANGE, INK, LINE).convert("RGB")  # iOS icons must be opaque
    icon.save(ASSETS / "icon.png")
    return icon


def make_splash(icon: Image.Image):
    # rounded-tile version of the mark on transparency, like HeroArt in the app
    mask = Image.new("L", (S * SS, S * SS), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, S * SS, S * SS], radius=int(S * SS * 0.16), fill=255)
    mask = mask.resize((S, S), Image.LANCZOS)
    splash = icon.convert("RGBA")
    splash.putalpha(mask)
    splash.save(ASSETS / "splash-icon.png")


def make_android():
    clear = (0, 0, 0, 0)
    # Adaptive icons: background = paper, foreground = the mark itself.
    render(clear, ORANGE, INK, LINE).save(ASSETS / "android-icon-foreground.png")
    Image.new("RGB", (S, S), PAPER[:3]).save(ASSETS / "android-icon-background.png")
    render(clear, (255, 255, 255, 255), (255, 255, 255, 255), None).save(ASSETS / "android-icon-monochrome.png")
    render(PAPER, ORANGE, INK, LINE, size=48).save(ASSETS / "favicon.png")


if __name__ == "__main__":
    icon = make_icon()
    make_splash(icon)
    make_android()
    print("icons written to", ASSETS)
