#!/usr/bin/env python3
"""Generate PNG icons with no third-party deps (stdlib zlib + struct).

Draws a rounded-square badge with a stylized "M↓" (markdown down-arrow) motif.
Run from repo root:  python3 tools/gen_icons.py
"""
import os
import struct
import zlib

OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "icons")

# Notion-ish dark badge + white glyph.
BG = (35, 131, 226, 255)   # blue
FG = (255, 255, 255, 255)  # white glyph
TRANSPARENT = (0, 0, 0, 0)


def make_canvas(size):
    return [[TRANSPARENT for _ in range(size)] for _ in range(size)]


def rounded_rect(canvas, size, radius):
    for y in range(size):
        for x in range(size):
            # rounded-corner test
            cx = min(x, size - 1 - x)
            cy = min(y, size - 1 - y)
            if cx < radius and cy < radius:
                dx = radius - cx
                dy = radius - cy
                if dx * dx + dy * dy > radius * radius:
                    continue
            canvas[y][x] = BG


def fill_rect(canvas, x0, y0, x1, y1, color, size):
    for y in range(max(0, y0), min(size, y1)):
        for x in range(max(0, x0), min(size, x1)):
            canvas[y][x] = color


def draw_glyph(canvas, size):
    """Draw an 'M' from two vertical strokes + a 'V', plus a down arrow."""
    s = size
    unit = max(1, s // 16)
    # M occupies left 60% of width, arrow on the right.
    left = int(s * 0.18)
    top = int(s * 0.30)
    bottom = int(s * 0.70)
    midx_l = int(s * 0.32)
    midx_r = int(s * 0.44)
    # left vertical
    fill_rect(canvas, left, top, left + unit, bottom, FG, s)
    # right vertical of M
    fill_rect(canvas, midx_r, top, midx_r + unit, bottom, FG, s)
    # the two diagonals of M -> approximate with a small dip block
    fill_rect(canvas, left, top, midx_r + unit, top + unit, FG, s)
    fill_rect(canvas, midx_l, top, midx_l + unit, int(s * 0.5), FG, s)

    # Down arrow on the right side.
    ax = int(s * 0.66)
    aw = unit
    fill_rect(canvas, ax, top, ax + aw, int(s * 0.62), FG, s)
    # arrow head: simple triangle approximation
    head_top = int(s * 0.55)
    for i in range(unit * 3):
        y = head_top + i
        if y >= bottom:
            break
        shrink = i
        fill_rect(canvas, ax - unit * 2 + shrink, y, ax + aw + unit * 2 - shrink, y + 1, FG, s)


def write_png(path, canvas, size):
    raw = bytearray()
    for y in range(size):
        raw.append(0)  # filter type 0
        for x in range(size):
            r, g, b, a = canvas[y][x]
            raw += bytes((r, g, b, a))

    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        c += struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        return c

    sig = b"\x89PNG\r\n\x1a\n"
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)  # 8-bit RGBA
    idat = zlib.compress(bytes(raw), 9)
    with open(path, "wb") as f:
        f.write(sig)
        f.write(chunk(b"IHDR", ihdr))
        f.write(chunk(b"IDAT", idat))
        f.write(chunk(b"IEND", b""))


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for size in (16, 48, 128):
        canvas = make_canvas(size)
        rounded_rect(canvas, size, max(2, size // 6))
        draw_glyph(canvas, size)
        out = os.path.join(OUT_DIR, "icon%d.png" % size)
        write_png(out, canvas, size)
        print("wrote", os.path.relpath(out))


if __name__ == "__main__":
    main()
