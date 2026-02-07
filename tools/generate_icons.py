#!/usr/bin/env python3
"""Generate simple PNG icons without external deps.

This repo intentionally has no build step. This script exists purely so
`icons/*.png` can be regenerated deterministically.

PNG writing is done via the standard library (struct + zlib).
"""

from __future__ import annotations

import os
import struct
import zlib


def _chunk(chunk_type: bytes, data: bytes) -> bytes:
    length = struct.pack(">I", len(data))
    crc = zlib.crc32(chunk_type)
    crc = zlib.crc32(data, crc)
    crc_bytes = struct.pack(">I", crc & 0xFFFFFFFF)
    return length + chunk_type + data + crc_bytes


def write_png_rgba(path: str, w: int, h: int, pixels_rgba: bytes) -> None:
    if len(pixels_rgba) != w * h * 4:
        raise ValueError("pixels_rgba must be w*h*4 bytes")

    signature = b"\x89PNG\r\n\x1a\n"

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)  # 8-bit, RGBA

    # Each scanline: filter byte (0) + RGBA row.
    raw = b"".join(
        b"\x00" + pixels_rgba[y * w * 4 : (y + 1) * w * 4] for y in range(h)
    )
    idat = zlib.compress(raw, level=9)

    png = (
        signature
        + _chunk(b"IHDR", ihdr)
        + _chunk(b"IDAT", idat)
        + _chunk(b"IEND", b"")
    )

    with open(path, "wb") as f:
        f.write(png)


def lerp(a: int, b: int, t: float) -> int:
    return int(round(a + (b - a) * t))


def gen_gradient_icon(size: int) -> bytes:
    # Repo palette-ish
    start = (34, 197, 94)
    end = (96, 165, 250)

    pixels = bytearray(size * size * 4)

    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1) if size > 1 else 1)
            r = lerp(start[0], end[0], t)
            g = lerp(start[1], end[1], t)
            b = lerp(start[2], end[2], t)

            # Darken a bit so it doesn't look like a Fisher-Price toy.
            r = int(r * 0.85)
            g = int(g * 0.85)
            b = int(b * 0.85)

            # Subtle border
            border = 1 if size <= 32 else 2
            if x < border or y < border or x >= size - border or y >= size - border:
                r = int(r * 0.55)
                g = int(g * 0.55)
                b = int(b * 0.55)

            i = (y * size + x) * 4
            pixels[i + 0] = r
            pixels[i + 1] = g
            pixels[i + 2] = b
            pixels[i + 3] = 255

    return bytes(pixels)


def main() -> int:
    os.makedirs("icons", exist_ok=True)

    for size in (16, 32, 48, 128):
        px = gen_gradient_icon(size)
        write_png_rgba(f"icons/icon{size}.png", size, size, px)

    print("Generated icons: icons/icon{16,32,48,128}.png")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
