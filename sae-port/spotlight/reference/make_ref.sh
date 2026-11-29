#!/bin/sh
# reference/three.png: ref.html's picture, the reference pose drawn by three.js's
# own WebGLRenderer in a headless Chromium, W x H pixels (the size
# spec_spotlight.ae printed: "spotlight pose ... at WxH").
#   sae-port/spotlight/reference/make_ref.sh 776 460 [out.png]
# Needs python3 and chromium (CHROMIUM=...); serves the three.js checkout on
# 127.0.0.1 only, on PORT (default 18990), for as long as it takes.
set -eu
W=${1:?width}; H=${2:?height}
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../../.." && pwd)
OUT=${3:-$here/three.png}
PORT=${PORT:-18990}
CHROMIUM=${CHROMIUM:-chromium}
python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$root" >/dev/null 2>&1 &
server=$!
trap 'kill $server 2>/dev/null' EXIT
sleep 1
dom=$(mktemp)
"$CHROMIUM" --headless=new --no-sandbox --disable-gpu-sandbox --use-angle=swiftshader --enable-unsafe-swiftshader \
    --window-size="$W,$H" --virtual-time-budget=60000 --dump-dom \
    "http://127.0.0.1:$PORT/sae-port/spotlight/reference/ref.html?w=$W&h=$H" > "$dom" 2>/dev/null
python3 - "$dom" "$OUT" <<'PY'
import base64, re, sys
m = re.search(r'data:image/png;base64,([A-Za-z0-9+/=]+)', open(sys.argv[1]).read())
if not m: sys.exit("make_ref.sh: ref.html drew nothing (no PNG in the page)")
open(sys.argv[2], 'wb').write(base64.b64decode(m.group(1)))
print(sys.argv[2])
PY
rm -f "$dom"
