#!/usr/bin/env python3
# The held pose as sae drew it (spec_drawrange.ae's grid: "W H", then every
# pixel as AARRGGBB hex, a line each) held to the same pose as three.js's
# own WebGLRenderer drew it (make_ref.sh's three-WxH*.png), every pixel: a
# black background, the box's outline, the points and the lines, each added
# to what is there:
#
# - the whole picture: the largest channel difference, at most CLOSE/255 for
#   at least SHARE of the pixels, the median at most MEDIAN/255;
# - what is drawn on its own (the pixels where either picture is brighter
#   than FOUND/255 in a channel): the same, at least DRAWN_SHARE of them
#   within CLOSE/255, the median at most MEDIAN/255.
#
# A line one pixel wide moves by a pixel where two rasterisers step along
# it differently, and a colour by a level where WebGL rounds each draw's
# sum to a byte and ae3d keeps it in a float till the end; anything more is
# a difference in the maths.
#   reference/check.py [--whole] <sae grid> <three.png> [diff.png]
# --whole holds the whole picture alone (what is drawn printed, not held):
# against a picture drawn by another rasteriser, where a line one pixel
# wide steps differently (README, "Held to three.js's picture").
# Exit 0 when it holds. MIT.
import struct
import sys
import zlib

CLOSE = 6
SHARE = 0.97
DRAWN_SHARE = 0.97
MEDIAN = 2
FOUND = 3


def read_png(path):
    data = open(path, 'rb').read()
    at, idat = 8, b''
    w = h = kind = 0
    while at < len(data):
        n = struct.unpack('>I', data[at:at + 4])[0]
        tag, body = data[at + 4:at + 8], data[at + 8:at + 8 + n]
        at += 12 + n
        if tag == b'IHDR':
            w, h, depth, kind = struct.unpack('>IIBB', body[:10])
        elif tag == b'IDAT':
            idat += body
    bpp = {2: 3, 6: 4}[kind]
    raw = zlib.decompress(idat)
    stride = w * bpp
    rows, prev, pos = [], bytearray(stride), 0
    for _ in range(h):
        f = raw[pos]
        line = bytearray(raw[pos + 1:pos + 1 + stride])
        pos += 1 + stride
        for x in range(stride):
            a = line[x - bpp] if x >= bpp else 0
            b = prev[x]
            c = prev[x - bpp] if x >= bpp else 0
            if f == 1:
                line[x] = (line[x] + a) & 255
            elif f == 2:
                line[x] = (line[x] + b) & 255
            elif f == 3:
                line[x] = (line[x] + (a + b) // 2) & 255
            elif f == 4:
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                line[x] = (line[x] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        rows.append([tuple(line[x * bpp:x * bpp + 3]) for x in range(w)])
        prev = line
    return w, h, rows


def read_grid(path):
    lines = open(path).read().split('\n')
    w, h = map(int, lines[0].split())
    px = [l for l in lines[1:] if len(l) >= 8]
    if len(px) != w * h:
        sys.exit(f'check.py: {path} has {len(px)} pixels, not {w}x{h}')
    return w, h, [[tuple(bytes.fromhex(px[y * w + x][2:8])) for x in range(w)] for y in range(h)]


def write_png(path, w, h, rows):
    raw = b''.join(b'\x00' + b''.join(bytes(p) for p in row) for row in rows)
    def chunk(t, d):
        return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
                           + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


def far(a, b):
    return max(abs(x - y) for x, y in zip(a, b))


def stats(diffs):
    diffs = sorted(diffs)
    n = len(diffs)
    return sum(1 for d in diffs if d <= CLOSE) / n, diffs[n // 2], diffs[int(n * 0.99)], diffs[-1]


def main():
    whole = sys.argv[1] == '--whole'
    if whole:
        del sys.argv[1]
    sw, sh, sae = read_grid(sys.argv[1])
    tw, th, three = read_png(sys.argv[2])
    if (sw, sh) != (tw, th):
        sys.exit(f'check.py: sae drew {sw}x{sh}, three.js {tw}x{th}')
    every, drawn = [], []
    sae_lit = three_lit = 0
    diff_rows = []
    for y in range(sh):
        row = []
        for x in range(sw):
            d = far(sae[y][x], three[y][x])
            every.append(d)
            a = max(sae[y][x]) > FOUND
            b = max(three[y][x]) > FOUND
            sae_lit += a
            three_lit += b
            if a or b:
                drawn.append(d)
            row.append((min(255, d * 8), 0, 0) if d > CLOSE else ((0, 96, 255) if a or b else (0, 64, 0)))
        diff_rows.append(row)
    if len(sys.argv) > 3:
        write_png(sys.argv[3], sw, sh, diff_rows)
    if not drawn:
        sys.exit('check.py: neither picture has anything drawn')
    close, median, p99, worst = stats(every)
    dclose, dmedian, dp99, dworst = stats(drawn)
    ok = close >= SHARE and median <= MEDIAN and (whole or (dclose >= DRAWN_SHARE and dmedian <= MEDIAN))
    print(f'{sw}x{sh}, every pixel: within {CLOSE}/255 {close:.2%} (at least {SHARE:.0%}); median {median}/255 (at most {MEDIAN}); '
          f'99th {p99}/255, worst {worst}/255')
    print(f'  what is drawn, {len(drawn)} pixels (sae {sae_lit}, three.js {three_lit}): within {CLOSE}/255 {dclose:.2%} (at least {DRAWN_SHARE:.0%}); '
          f'median {dmedian}/255 (at most {MEDIAN}); 99th {dp99}/255, worst {dworst}/255' + (' (printed, not held)' if whole else ''))
    print('  holds' if ok else '  DOES NOT HOLD')
    sys.exit(0 if ok else 1)


main()
