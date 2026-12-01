import utils.net
import utils.clients
import utils.http_session
import utils.transport
import utils.session
import os
import struct
import zlib

# Tiny pure-Python PNG generator for crisp 192x192 and 512x512 PWA app icons (blue->teal gradient + rounded badge + crisp "WS" mark)
def write_png(path, size):
    w = h = size
    # Simple 5x7 pixel font for W and S
    GLYPHS = {
        "W": [
            "10001",
            "10001",
            "10001",
            "10101",
            "10101",
            "11011",
            "10001",
        ],
        "S": [
            "01111",
            "10000",
            "10000",
            "01110",
            "00001",
            "00001",
            "11110",
        ],
    }

    scale = max(4, size // 22)
    gw = 5 * scale
    gh = 7 * scale
    gap = scale
    total_w = gw * 2 + gap
    ox = (w - total_w) // 2
    oy = (h - gh) // 2 - size // 18
    bar_y0 = oy + gh + size // 12
    bar_y1 = bar_y0 + max(6, size // 26)
    bar_x0 = (w - int(w * 0.46)) // 2
    bar_x1 = w - bar_x0

    def in_glyph(x, y):
        if oy <= y < oy + gh:
            gy = (y - oy) // scale
            if ox <= x < ox + gw:
                gx = (x - ox) // scale
                return GLYPHS["W"][gy][gx] == "1"
            if ox + gw + gap <= x < ox + total_w:
                gx = (x - (ox + gw + gap)) // scale
                return GLYPHS["S"][gy][gx] == "1"
        return False

    radius = size // 5
    rows = []
    for y in range(h):
        row = bytearray([0])  # filter type 0
        t_y = y / (h - 1)
        for x in range(w):
            t_x = x / (w - 1)
            t = 0.5 * (t_x + t_y)
            # Rounded corner mask against warm paper background (#f6f1e7)
            cx = min(max(x, radius), w - 1 - radius)
            cy = min(max(y, radius), h - 1 - radius)
            if (x - cx) ** 2 + (y - cy) ** 2 > radius ** 2:
                r, g, b, a = 246, 241, 231, 0
            elif in_glyph(x, y):
                r, g, b, a = 255, 255, 255, 255
            elif bar_y0 <= y <= bar_y1 and bar_x0 <= x <= bar_x1:
                r, g, b, a = 255, 255, 255, 220
            else:
                r = int(31 * (1 - t) + 15 * t)
                g = int(111 * (1 - t) + 118 * t)
                b = int(235 * (1 - t) + 110 * t)
                a = 255
            row.extend((r, g, b, a))
        rows.append(bytes(row))

    raw = b"".join(rows)

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


out_dir = os.path.join(os.path.dirname(__file__), "..", "icons")
os.makedirs(out_dir, exist_ok=True)
write_png(os.path.join(out_dir, "icon-192.png"), 192)
write_png(os.path.join(out_dir, "icon-512.png"), 512)
print("Generated icon-192.png and icon-512.png")
