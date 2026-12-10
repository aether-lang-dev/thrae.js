#!/usr/bin/env python3
# The held pose as sae drew it (spec_cubemap.ae's grid: "W H", then every
# pixel as AARRGGBB hex, a line each) held to the same pose as three.js's
# own WebGLRenderer drew it (make_ref.sh's three-WxH*.png), every pixel,
# and each head on its own: the mask (three-WxH[-llvmpipe]-mask.png, the
# heads drawn plain red, green and blue on black by three.js) says which
# pixels are which head's; the rest is the background, the cube texture.
#
# - the whole picture: the largest channel difference, at most CLOSE/255
#   for at least SHARE of the pixels, the median at most MEDIAN/255;
# - each head (left, refracting: red in the mask; middle, reflecting,
#   Multiply: green; right, reflecting, its combine the picture's: blue):
#   the same, at least HEAD_SHARE of its pixels within CLOSE/255, the
#   median at most MEDIAN/255.
#
# Printed for each: within 1/255 and within CLOSE/255, the median, the
# 99th percentile and the worst. Edges differ by a pixel where two
# rasterisers round a triangle's edge differently, and a colour by a level
# or two (two JPEG decoders, a GPU's mipmaps and its choice of level);
# anything more is a difference in the maths.
#   reference/check.py [--whole] <sae grid> <three.png> <mask.png> [diff.png]
# --whole holds the whole picture alone (each head printed, not held): for
# a reference drawn by another rasteriser (SwiftShader), where three.js's
# own pictures on the two differ by more than this holds (README).
# Exit 0 when it holds. MIT.
import struct
import sys
import zlib

CLOSE = 6
SHARE = 0.97
HEAD_SHARE = 0.97
MEDIAN = 2
HEADS = (('the refracting head (left)', 0), ('the reflecting head, Multiply (middle)', 1), ('the reflecting head, its combine (right)', 2))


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
    return (sum(1 for d in diffs if d <= 1) / n, sum(1 for d in diffs if d <= CLOSE) / n,
            diffs[n // 2], diffs[int(n * 0.99)], diffs[-1])


def which(m):
    # The mask's pixel: 0, 1 or 2 for a head (red, green, blue), -1 for none.
    k = max(range(3), key=lambda c: m[c])
    return k if m[k] > 128 and all(m[c] < 64 for c in range(3) if c != k) else -1


def line(what, n, s):
    one, close, median, p99, worst = s
    return (f'{what}, {n} pixels: within 1/255 {one:.2%}, within {CLOSE}/255 {close:.2%}; '
            f'median {median}/255, 99th {p99}/255, worst {worst}/255')


def main():
    whole = sys.argv[1] == '--whole'
    if whole:
        del sys.argv[1]
    sw, sh, sae = read_grid(sys.argv[1])
    tw, th, three = read_png(sys.argv[2])
    mw, mh, mask = read_png(sys.argv[3])
    if (sw, sh) != (tw, th) or (sw, sh) != (mw, mh):
        sys.exit(f'check.py: sae drew {sw}x{sh}, three.js {tw}x{th}, the mask is {mw}x{mh}')
    every, heads, background = [], ([], [], []), []
    diff_rows = []
    for y in range(sh):
        row = []
        for x in range(sw):
            d = far(sae[y][x], three[y][x])
            every.append(d)
            k = which(mask[y][x])
            (heads[k] if k >= 0 else background).append(d)
            row.append((min(255, d * 8), 0, 0) if d > CLOSE else ((0, 96, 255) if k >= 0 else (0, 64, 0)))
        diff_rows.append(row)
    if len(sys.argv) > 4:
        write_png(sys.argv[4], sw, sh, diff_rows)
    s = stats(every)
    ok = s[1] >= SHARE and s[2] <= MEDIAN
    print(f'{sw}x{sh}: ' + line('every pixel', len(every), s) + f' (held: {SHARE:.0%} within {CLOSE}/255, median at most {MEDIAN})')
    print('  ' + line('the background', len(background), stats(background)))
    for name, k in HEADS:
        if not heads[k]:
            print(f'  {name}: no pixels in the mask')
            ok = False
            continue
        hs = stats(heads[k])
        if not whole:
            ok = ok and hs[1] >= HEAD_SHARE and hs[2] <= MEDIAN
        print('  ' + line(name, len(heads[k]), hs) + (' (printed, not held)' if whole else f' (held: {HEAD_SHARE:.0%})'))
    print('  holds' if ok else '  DOES NOT HOLD')
    sys.exit(0 if ok else 1)


main()
