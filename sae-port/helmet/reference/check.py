#!/usr/bin/env python3
# The held pose as sae drew it (spec_helmet.ae's SAE_HELMET_GRID: "W H",
# then every pixel as AARRGGBB hex, a line each; or a PNG) held to the same
# pose as three.js's own WebGLRenderer drew it (make_ref.sh's
# three-WxH.png), every pixel: the background (the Ultra HDR image's cube)
# and the helmet, ACES Filmic tone mapped:
#
# - the whole picture: the largest channel difference, at most CLOSE/255 for
#   at least SHARE of the pixels, the median at most MEDIAN/255;
# - the helmet on its own (the pixels where three.js's picture differs from
#   its picture of the same view without it, three-WxH-flat.png, by more
#   than FOUND/255): the same, at least HELMET_SHARE of them within
#   CLOSE/255, the median at most MEDIAN/255.
#
# With --whole (the blurred pose, three-WxH-blur.png) only the first.
# Edges differ by a pixel where two rasterisers round a triangle's edge
# differently, and a colour by a few levels (a GPU's pow and exp2, two JPEG
# decoders, two choices of mipmap level); anything more is a difference in
# the maths.
#   reference/check.py <sae grid or png> <three.png> <three-flat.png> [diff.png]
#   reference/check.py --whole <sae grid or png> <three-blur.png> [diff.png]
# Exit 0 when it holds. MIT.
import struct
import sys
import zlib

CLOSE = 6
SHARE = 0.97
HELMET_SHARE = 0.97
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


def read_any(path):
    if open(path, 'rb').read(8) == b'\x89PNG\r\n\x1a\n':
        return read_png(path)
    return read_grid(path)


def main():
    args = sys.argv[1:]
    whole = args[0] == '--whole'
    if whole:
        args = args[1:]
    sw, sh, sae = read_any(args[0])
    tw, th, three = read_png(args[1])
    empty = None
    if not whole:
        ew, eh, empty = read_png(args[2])
        if (ew, eh) != (tw, th):
            sys.exit(f'check.py: three.js drew {tw}x{th} and {ew}x{eh}')
    if (sw, sh) != (tw, th):
        sys.exit(f'check.py: sae drew {sw}x{sh}, three.js {tw}x{th}')
    every, mine_d = [], []
    diff_rows = []
    for y in range(sh):
        row = []
        for x in range(sw):
            d = far(sae[y][x], three[y][x])
            every.append(d)
            mine = empty is not None and far(three[y][x], empty[y][x]) > FOUND
            if mine:
                mine_d.append(d)
            row.append((min(255, d * 8), 0, 0) if d > CLOSE else ((0, 96, 255) if mine else (0, 64, 0)))
        diff_rows.append(row)
    out = None
    if whole and len(args) > 2:
        out = args[2]
    if not whole and len(args) > 3:
        out = args[3]
    if out:
        write_png(out, sw, sh, diff_rows)
    close, median, p99, worst = stats(every)
    ok = close >= SHARE and median <= MEDIAN
    print(f'{sw}x{sh}, every pixel: within {CLOSE}/255 {close:.2%} (at least {SHARE:.0%}); median {median}/255 (at most {MEDIAN}); '
          f'99th {p99}/255, worst {worst}/255')
    if not whole:
        if not mine_d:
            sys.exit('check.py: three.js drew no helmet')
        hclose, hmedian, hp99, hworst = stats(mine_d)
        ok = ok and hclose >= HELMET_SHARE and hmedian <= MEDIAN
        print(f'  the helmet, {len(mine_d)} pixels: within {CLOSE}/255 {hclose:.2%} (at least {HELMET_SHARE:.0%}); '
              f'median {hmedian}/255 (at most {MEDIAN}); 99th {hp99}/255, worst {hworst}/255')
    print('  holds' if ok else '  DOES NOT HOLD')
    sys.exit(0 if ok else 1)


main()
