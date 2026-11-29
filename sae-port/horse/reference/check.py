#!/usr/bin/env python3
# The held pose as sae drew it (spec_horse.ae's SAE_HORSE_GRID: "W H", then
# every pixel as AARRGGBB hex, a line each) held to the same pose as
# three.js's own WebGLRenderer drew it (make_ref.sh's PNG):
#
# - the silhouette: the pixels that are the horse in one and the background
#   (#f0f0f0) in the other, at most SILHOUETTE of the horse's;
# - the shading: over the pixels that are the horse in both, the largest
#   channel difference, at most CLOSE/255 for at least SHARE of them, and
#   the median at most MEDIAN/255.
#
# Edges differ by a pixel where two rasterisers round a triangle's edge
# differently, and a flat triangle's colour by a few levels (half floats,
# a GPU's sRGB and exp2); anything more is a difference in the maths.
#   reference/check.py <sae grid> <three.png> [diff.png]
# Exit 0 when it holds. MIT.
import struct
import sys
import zlib

SILHOUETTE = 0.005
CLOSE = 6
SHARE = 0.97
MEDIAN = 2
BACKGROUND = (240, 240, 240)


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


def background(p):
    return max(abs(a - b) for a, b in zip(p, BACKGROUND)) <= 2


def main():
    sw, sh, sae = read_grid(sys.argv[1])
    tw, th, three = read_png(sys.argv[2])
    if (sw, sh) != (tw, th):
        sys.exit(f'check.py: sae drew {sw}x{sh}, three.js {tw}x{th}')
    both, only, diffs = 0, 0, []
    diff_rows = []
    for y in range(sh):
        row = []
        for x in range(sw):
            s, t = sae[y][x], three[y][x]
            sb, tb = background(s), background(t)
            if not sb and not tb:
                d = max(abs(a - b) for a, b in zip(s, t))
                both += 1
                diffs.append(d)
                row.append((min(255, d * 8), 0, 0) if d > CLOSE else (0, 64, 0))
            elif sb != tb:
                only += 1
                row.append((255, 255, 0))
            else:
                row.append((255, 255, 255))
        diff_rows.append(row)
    if len(sys.argv) > 3:
        write_png(sys.argv[3], sw, sh, diff_rows)
    if both == 0:
        sys.exit('check.py: no pixel is the horse in both')
    diffs.sort()
    close = sum(1 for d in diffs if d <= CLOSE) / both
    median = diffs[both // 2]
    edge = only / (both + only)
    ok = edge <= SILHOUETTE and close >= SHARE and median <= MEDIAN
    print(f'{sw}x{sh}: the horse in both {both} pixels, in one only {only} ({edge:.2%}, at most {SILHOUETTE:.1%})')
    print(f'  within {CLOSE}/255: {close:.2%} (at least {SHARE:.0%}); median {median}/255 (at most {MEDIAN}); '
          f'99th {diffs[int(both * 0.99)]}/255, worst {diffs[-1]}/255')
    print('  holds' if ok else '  DOES NOT HOLD')
    sys.exit(0 if ok else 1)


main()
