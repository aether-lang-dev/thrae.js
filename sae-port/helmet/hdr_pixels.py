#!/usr/bin/env python3
# dist/hdr-pixels.js for hdr-time.js: royal_esplanade_2k.hdr.jpg (its bytes)
# and its two JPEGs (the primary image and the gain map, each found by its
# start-of-image marker after the first) decoded to RGBA by Pillow's
# libjpeg-turbo, as a browser's createImageBitmap would hand them to
# UltraHDRLoader, each as base64 in a global.
#   python3 sae-port/helmet/hdr_pixels.py <the .hdr.jpg> <out.js>
# Needs Pillow. MIT.
import base64
import io
import sys

from PIL import Image

data = open(sys.argv[1], 'rb').read()
second = data.find(b'\xff\xd8\xff', 2)
if second < 0:
    sys.exit('hdr_pixels.py: no second image (a gain map) in the file')
parts = []
for blob in (data[:second], data[second:]):
    im = Image.open(io.BytesIO(blob)).convert('RGBA')
    parts.append((im.size, im.tobytes()))
(w, h), sdr = parts[0]
(gw, gh), gain = parts[1]
if (gw, gh) != (w, h):
    sys.exit(f'hdr_pixels.py: the gain map is {gw}x{gh}, the image {w}x{h}; hdr-time.js wants them one size')
with open(sys.argv[2], 'w') as out:
    out.write(f'globalThis.HDR_SIZE = [{w}, {h}];\n')
    for name, raw in (('HDR_FILE', data), ('HDR_SDR', sdr), ('HDR_GAIN', gain)):
        out.write(f'globalThis.{name} = "{base64.b64encode(raw).decode()}";\n')
print(f'{sys.argv[2]}: {w}x{h}')
