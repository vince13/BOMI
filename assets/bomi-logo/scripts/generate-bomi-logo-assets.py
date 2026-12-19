#!/usr/bin/env python3
"""Generate BOMI logo raster variants from Bomi_Logo.png (single source of truth)."""

from __future__ import annotations

from collections import deque
from pathlib import Path

from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
REPO = ROOT.parents[1]
SOURCE_PATH = REPO / "Bomi_Logo.png"

OUT_SOURCE = ROOT / "source" / "bomi-logo-concept-source.png"
OUT_ICON_DIR = ROOT / "app-icon"
OUT_MARK_DIR = ROOT / "mark"
OUT_EXPORTS = ROOT / "exports"

def write_png_rgba(path: Path, img: Image.Image) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, format="PNG", optimize=True)


def resize(img: Image.Image, size: int) -> Image.Image:
    return img.resize((size, size), Image.Resampling.LANCZOS)


def square_crop(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    side = min(w, h)
    left = (w - side) // 2
    top = (h - side) // 2
    return rgba.crop((left, top, left + side, top + side))


def remove_black_matte(img: Image.Image, thresh: int = 32) -> Image.Image:
    """Remove outer black letterbox; keep the squircle icon pixels unchanged."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    seen = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    def try_add(x: int, y: int) -> None:
        if 0 <= x < w and 0 <= y < h and not seen[x][y] and max(px[x, y][:3]) <= thresh:
            seen[x][y] = True
            q.append((x, y))

    for x in range(w):
        try_add(x, 0)
        try_add(x, h - 1)
    for y in range(h):
        try_add(0, y)
        try_add(w - 1, y)

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            try_add(nx, ny)

    return rgba


def is_copper(r: int, g: int, b: int) -> bool:
    return r > 125 and g > 70 and b < 125 and r > b + 15


def is_white(r: int, g: int, b: int) -> bool:
    return min(r, g, b) > 210


def is_navy_field(r: int, g: int, b: int) -> bool:
    if is_white(r, g, b) or is_copper(r, g, b):
        return False
    # Navy squircle fill and soft blue vignette (not logo geometry).
    if b >= max(r, g) - 8 and max(r, g, b) < 155:
        return True
    if b > 45 and r < 55 and g < 70 and max(r, g, b) < 120:
        return True
    return False


def remove_navy_squircle_field(icon_on_clear: Image.Image) -> Image.Image:
    """Logo mark only: same artwork as source, without the navy squircle fill."""
    rgba = icon_on_clear.copy()
    px = rgba.load()
    w, h = rgba.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a and is_navy_field(r, g, b):
                px[x, y] = (r, g, b, 0)

    bbox = rgba.getbbox()
    if not bbox:
        return rgba

    cropped = rgba.crop(bbox)
    pad = max(12, int(min(cropped.size) * 0.05))
    padded = Image.new("RGBA", (cropped.width + pad * 2, cropped.height + pad * 2), (0, 0, 0, 0))
    padded.paste(cropped, (pad, pad), cropped)
    return padded


def favicon_from_icon(icon_on_clear: Image.Image, size: int) -> Image.Image:
    """Squircle app icon on a clear canvas — reads on light and dark browser chrome."""
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    inset = max(1, round(size * 0.06))
    inner = size - inset * 2
    scaled = icon_on_clear.resize((inner, inner), Image.Resampling.LANCZOS)
    if size <= 32:
        scaled = scaled.filter(ImageFilter.SHARPEN)
    canvas.paste(scaled, (inset, inset), scaled)
    return canvas


def main() -> None:
    if not SOURCE_PATH.is_file():
        raise SystemExit(f"Missing source logo at {SOURCE_PATH}")

    source = Image.open(SOURCE_PATH)
    write_png_rgba(OUT_SOURCE, source.convert("RGBA"))

    square = square_crop(source)
    icon_clear = remove_black_matte(square)
    mark_clear = remove_navy_squircle_field(icon_clear)

    write_png_rgba(OUT_ICON_DIR / "bomi-logo-icon-clear.png", icon_clear)
    write_png_rgba(OUT_ICON_DIR / "bomi-logo-app-icon-512.png", resize(icon_clear, 512))
    write_png_rgba(OUT_ICON_DIR / "bomi-logo-app-icon-192.png", resize(icon_clear, 192))

    write_png_rgba(OUT_MARK_DIR / "bomi-logo-mark-clear.png", mark_clear)
    write_png_rgba(OUT_MARK_DIR / "bomi-logo-mark-clear-256.png", resize(mark_clear, 256))
    write_png_rgba(OUT_MARK_DIR / "bomi-logo-mark-clear-96.png", resize(mark_clear, 96))

    for size in (96, 128, 180, 256):
        write_png_rgba(OUT_ICON_DIR / f"bomi-logo-icon-{size}.png", resize(icon_clear, size))

    favicon_16 = favicon_from_icon(icon_clear, 16)
    favicon_32 = favicon_from_icon(icon_clear, 32)

    write_png_rgba(OUT_EXPORTS / "favicon-16.png", favicon_16)
    write_png_rgba(OUT_EXPORTS / "favicon-32.png", favicon_32)
    write_png_rgba(OUT_EXPORTS / "favicon-48.png", favicon_from_icon(icon_clear, 48))
    write_png_rgba(OUT_EXPORTS / "apple-touch-icon-180.png", resize(icon_clear, 180))
    write_png_rgba(OUT_EXPORTS / "icon-192.png", resize(icon_clear, 192))
    write_png_rgba(OUT_EXPORTS / "icon-512.png", resize(icon_clear, 512))

    favicon_ico = OUT_EXPORTS / "favicon.ico"
    favicon_32.save(
        favicon_ico,
        format="ICO",
        sizes=[(32, 32), (16, 16)],
        append_images=[favicon_16],
    )

    web_public = REPO / "apps" / "web" / "public" / "brand" / "bomi"
    web_app = REPO / "apps" / "web" / "src" / "app"
    web_root_public = REPO / "apps" / "web" / "public"
    web_public.mkdir(parents=True, exist_ok=True)

    copies: list[tuple[Path, Path]] = [
        (OUT_EXPORTS / "favicon.ico", web_public / "favicon.ico"),
        (OUT_EXPORTS / "favicon.ico", web_root_public / "favicon.ico"),
        (OUT_EXPORTS / "favicon-16.png", web_public / "favicon-16.png"),
        (OUT_EXPORTS / "favicon-32.png", web_public / "favicon-32.png"),
        (OUT_EXPORTS / "apple-touch-icon-180.png", web_public / "apple-touch-icon.png"),
        (OUT_EXPORTS / "icon-192.png", web_public / "icon-192.png"),
        (OUT_EXPORTS / "icon-512.png", web_public / "icon-512.png"),
        (OUT_ICON_DIR / "bomi-logo-icon-96.png", web_public / "bomi-icon-96.png"),
        (OUT_ICON_DIR / "bomi-logo-icon-128.png", web_public / "bomi-icon-128.png"),
        (OUT_MARK_DIR / "bomi-logo-mark-clear-96.png", web_public / "bomi-mark-clear-96.png"),
        (OUT_ICON_DIR / "bomi-logo-app-icon-512.png", web_public / "bomi-app-icon-512.png"),
        (OUT_EXPORTS / "favicon-32.png", web_app / "icon.png"),
        (OUT_EXPORTS / "apple-touch-icon-180.png", web_app / "apple-icon.png"),
    ]
    for src, dest in copies:
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(src.read_bytes())

    print(f"Generated BOMI logo assets under {ROOT}")


if __name__ == "__main__":
    main()