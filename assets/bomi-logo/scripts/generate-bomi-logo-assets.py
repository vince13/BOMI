#!/usr/bin/env python3
"""Generate BOMI logo raster variants from the approved concept PNG."""

from __future__ import annotations

import math
import struct
import zlib
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
REPO = ROOT.parents[1]
SOURCE_PATH = REPO / "Bomi_Logo.png"

OUT_SOURCE = ROOT / "source" / "bomi-logo-concept-source.png"
OUT_APP = ROOT / "app-icon" / "bomi-logo-app-icon-512.png"
OUT_MARK = ROOT / "mark" / "bomi-logo-mark-transparent.png"
OUT_EXPORTS = ROOT / "exports"


def dist_rgb(a: tuple[int, int, int], b: tuple[int, int, int]) -> float:
    return math.sqrt(sum((x - y) ** 2 for x, y in zip(a, b)))


def remove_squircle_background(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    pixels = rgba.load()
    w, h = rgba.size

    # Sample corner background (navy squircle exterior).
    corners = [
        pixels[2, 2][:3],
        pixels[w - 3, 2][:3],
        pixels[2, h - 3][:3],
        pixels[w - 3, h - 3][:3],
    ]
    bg = tuple(sum(c[i] for c in corners) // len(corners) for i in range(3))

    for y in range(h):
        for x in range(w):
            r, g, b, a = pixels[x, y]
            if a == 0:
                continue
            # Dark navy field and soft vignette near edges.
            if dist_rgb((r, g, b), bg) < 42 and max(r, g, b) < 95:
                pixels[x, y] = (r, g, b, 0)
            elif x < 8 or y < 8 or x >= w - 8 or y >= h - 8:
                if dist_rgb((r, g, b), bg) < 55 and max(r, g, b) < 110:
                    pixels[x, y] = (r, g, b, 0)

    bbox = rgba.getbbox()
    if bbox:
        rgba = rgba.crop(bbox)

    # Uniform padding for UI placement.
    pad = max(8, int(min(rgba.size) * 0.06))
    padded = Image.new("RGBA", (rgba.width + pad * 2, rgba.height + pad * 2), (0, 0, 0, 0))
    padded.paste(rgba, (pad, pad), rgba)
    return padded


def resize(img: Image.Image, size: int) -> Image.Image:
    return img.resize((size, size), Image.Resampling.LANCZOS)


def write_png_rgba(path: Path, img: Image.Image) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, format="PNG", optimize=True)


def app_icon_from_source(img: Image.Image, size: int = 512) -> Image.Image:
    """Keep full squircle mark for PWA / app icon."""
    square = img.convert("RGBA")
    w, h = square.size
    side = min(w, h)
    left = (w - side) // 2
    top = (h - side) // 2
    square = square.crop((left, top, left + side, top + side))
    return resize(square, size)


def main() -> None:
    if not SOURCE_PATH.is_file():
        raise SystemExit(f"Missing source logo at {SOURCE_PATH}")

    source = Image.open(SOURCE_PATH)
    OUT_SOURCE.parent.mkdir(parents=True, exist_ok=True)
    write_png_rgba(OUT_SOURCE, source.convert("RGBA"))

    write_png_rgba(OUT_APP, app_icon_from_source(source, 512))
    write_png_rgba(OUT_APP.with_name("bomi-logo-app-icon-192.png"), app_icon_from_source(source, 192))

    mark = remove_squircle_background(source)
    write_png_rgba(OUT_MARK, mark)
    write_png_rgba(OUT_MARK.with_name("bomi-logo-mark-transparent-256.png"), resize(mark, 256))
    write_png_rgba(OUT_MARK.with_name("bomi-logo-mark-transparent-96.png"), resize(mark, 96))

    flat_mark = ROOT / "mark" / "bomi-logo-mark-flat-64.png"
    # Prefer flat vector raster for smallest favicon sizes when present.
    favicon_base = (
        Image.open(flat_mark)
        if flat_mark.is_file()
        else resize(mark, 64)
    )

    favicon_16 = resize(favicon_base, 16)
    favicon_32 = resize(favicon_base, 32)

    write_png_rgba(OUT_EXPORTS / "favicon-16.png", favicon_16)
    write_png_rgba(OUT_EXPORTS / "favicon-32.png", favicon_32)
    write_png_rgba(OUT_EXPORTS / "favicon-48.png", resize(favicon_base, 48))
    write_png_rgba(OUT_EXPORTS / "apple-touch-icon-180.png", app_icon_from_source(source, 180))
    write_png_rgba(OUT_EXPORTS / "icon-192.png", app_icon_from_source(source, 192))
    write_png_rgba(OUT_EXPORTS / "icon-512.png", app_icon_from_source(source, 512))

    favicon_ico = OUT_EXPORTS / "favicon.ico"
    favicon_32.save(
        favicon_ico,
        format="ICO",
        sizes=[(32, 32), (16, 16)],
        append_images=[favicon_16],
    )

    web_public = REPO / "apps" / "web" / "public" / "brand" / "bomi"
    web_app = REPO / "apps" / "web" / "src" / "app"
    web_public.mkdir(parents=True, exist_ok=True)

    web_root_public = REPO / "apps" / "web" / "public"
    copies: list[tuple[Path, Path]] = [
        (OUT_EXPORTS / "favicon.ico", web_public / "favicon.ico"),
        (OUT_EXPORTS / "favicon.ico", web_root_public / "favicon.ico"),
        (OUT_EXPORTS / "favicon-16.png", web_public / "favicon-16.png"),
        (OUT_EXPORTS / "favicon-32.png", web_public / "favicon-32.png"),
        (OUT_EXPORTS / "apple-touch-icon-180.png", web_public / "apple-touch-icon.png"),
        (OUT_EXPORTS / "icon-192.png", web_public / "icon-192.png"),
        (OUT_EXPORTS / "icon-512.png", web_public / "icon-512.png"),
        (OUT_MARK.parent / "bomi-logo-mark-transparent-96.png", web_public / "bomi-mark-transparent-96.png"),
        (OUT_APP, web_public / "bomi-app-icon-512.png"),
        (ROOT / "mark" / "bomi-logo-mark.svg", web_public / "bomi-mark.svg"),
        (ROOT / "wordmark" / "bomi-logo-wordmark-horizontal.svg", web_public / "bomi-wordmark.svg"),
        (OUT_EXPORTS / "favicon-32.png", web_app / "icon.png"),
        (OUT_EXPORTS / "apple-touch-icon-180.png", web_app / "apple-icon.png"),
    ]
    for src, dest in copies:
        if src.is_file():
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(src.read_bytes())

    print(f"Generated BOMI logo assets under {ROOT}")


if __name__ == "__main__":
    main()