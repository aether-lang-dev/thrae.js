#!/bin/sh
# reference/three-WxH.png (the pose), three-WxH-dots.png (the pose without
# the lines: showLines off) and three-WxH-lines.png (without the points:
# showDots off): ref.html's pictures, the reference pose drawn by three.js's
# own WebGLRenderer in a headless Chromium, W x H pixels (the size
# spec_drawrange.ae printed: "drawrange pose ... at WxH"), on SwiftShader,
# as the earlier pages' references are drawn.
#   sae-port/drawrange/reference/make_ref.sh 776 350
# With RASTER=llvmpipe: three-WxH-llvmpipe{,-dots,-lines}.png, the same
# pictures drawn by three.js on Mesa's llvmpipe (ANGLE on OpenGL), the
# rasteriser sae's GPU helper draws on in the lanes; it needs an X display
# (xvfb-run). README, "Held to three.js's picture", says why there are two.
# Needs python3 and chromium (CHROMIUM=...); serves the three.js checkout on
# 127.0.0.1 only, on PORT (default 18995), for as long as it takes.
set -eu
W=${1:?width}; H=${2:?height}
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../../.." && pwd)
PORT=${PORT:-18995}
CHROMIUM=${CHROMIUM:-chromium}
RASTER=${RASTER:-swiftshader}
case $RASTER in
    swiftshader) ANGLE="--use-angle=swiftshader --enable-unsafe-swiftshader"; TAG="" ;;
    llvmpipe) ANGLE="--use-angle=gl --ignore-gpu-blocklist"; TAG="-llvmpipe" ;;
    llvmpipe-mesa23) ANGLE="--use-angle=gl --ignore-gpu-blocklist"; TAG="-llvmpipe-mesa23" ;;
    *) echo "make_ref.sh: RASTER is swiftshader, llvmpipe or llvmpipe-mesa23" >&2; exit 2 ;;
esac
python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$root" >/dev/null 2>&1 &
server=$!
dom=$(mktemp)
trap 'kill $server 2>/dev/null; rm -f "$dom"' EXIT
sleep 1
# shellcheck disable=SC2086
"$CHROMIUM" --headless=new --no-sandbox --disable-gpu-sandbox $ANGLE \
    --window-size="$W,$H" --virtual-time-budget=60000 --dump-dom \
    "http://127.0.0.1:$PORT/sae-port/drawrange/reference/ref.html?w=$W&h=$H" > "$dom" 2>/dev/null
python3 -I - "$dom" "$here/three-${W}x${H}${TAG}" <<'PY'
import base64, re, sys
page = open(sys.argv[1]).read()
for name, tail in (('pose', ''), ('dots', '-dots'), ('lines', '-lines')):
    m = re.search(r'<pre id="' + name + r'">data:image/png;base64,([A-Za-z0-9+/=]+)', page)
    if not m: sys.exit("make_ref.sh: ref.html drew no " + name + " picture")
    out = sys.argv[2] + tail + '.png'
    open(out, 'wb').write(base64.b64decode(m.group(1)))
    print(out)
m = re.search(r'<pre id="said">([^<]*)', page)
if m: print('drawn:', m.group(1))
PY
