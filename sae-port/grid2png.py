#!/usr/bin/env python3
# The specs' screenshots helper (MIT).
#   grid2png.py <grid> <out.png>   a spec's pose grid ("W H", then every pixel
#                                  as AARRGGBB hex, a line each) as a PNG
#   grid2png.py --is-png <file>    exit 0 when the file is a non-empty PNG
#                                  (the 8-byte signature, then an IHDR)
import struct
import sys
import zlib

SIGNATURE = b'\x89PNG\r\n\x1a\n'


def read_grid(path):
    lines = open(path).read().split('\n')
    w, h = map(int, lines[0].split())
    px = [l for l in lines[1:] if len(l) >= 8]
    if len(px) != w * h:
        sys.exit(f'grid2png.py: {path} has {len(px)} pixels, not {w}x{h}')
    return w, h, px


def write_png(path, w, h, px):
    raw = b''.join(b'\x00' + b''.join(bytes.fromhex(px[y * w + x][2:8]) for x in range(w)) for y in range(h))

    def chunk(t, d):
        return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    open(path, 'wb').write(SIGNATURE + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
                           + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


if len(sys.argv) == 3 and sys.argv[1] == '--is-png':
    try:
        data = open(sys.argv[2], 'rb').read()
    except OSError:
        sys.exit(1)
    sys.exit(0 if data[:8] == SIGNATURE and data[12:16] == b'IHDR' and len(data) > 33 else 1)
elif len(sys.argv) == 3:
    w, h, px = read_grid(sys.argv[1])
    write_png(sys.argv[2], w, h, px)
else:
    sys.exit(__doc__)
