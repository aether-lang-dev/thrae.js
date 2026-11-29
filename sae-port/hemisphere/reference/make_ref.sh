#!/bin/sh
# reference/three-WxH.png (and three-WxH-empty.png, the same scene without the
# flamingo): ref.html's pictures, the reference pose drawn by three.js's own
# WebGLRenderer in a headless Chromium, W x H pixels (the size
# spec_hemisphere.ae printed: "hemisphere pose ... at WxH").
#   sae-port/hemisphere/reference/make_ref.sh 776 410
# Needs python3 and chromium (CHROMIUM=...); serves the three.js checkout on
# 127.0.0.1 only, on PORT (default 18991), for as long as it takes.
set -eu
W=${1:?width}; H=${2:?height}
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../../.." && pwd)
PORT=${PORT:-18991}
CHROMIUM=${CHROMIUM:-chromium}
python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$root" >/dev/null 2>&1 &
server=$!
trap 'kill $server 2>/dev/null' EXIT
sleep 1
dom=$(mktemp)
"$CHROMIUM" --headless=new --no-sandbox --disable-gpu-sandbox --use-angle=swiftshader --enable-unsafe-swiftshader \
    --window-size="$W,$H" --virtual-time-budget=60000 --dump-dom \
    "http://127.0.0.1:$PORT/sae-port/hemisphere/reference/ref.html?w=$W&h=$H" > "$dom" 2>/dev/null
python3 - "$dom" "$here/three-${W}x${H}.png" "$here/three-${W}x${H}-empty.png" <<'PY'
import base64, re, sys
page = open(sys.argv[1]).read()
for name, out in (('pose', sys.argv[2]), ('empty', sys.argv[3])):
    m = re.search(r'<pre id="' + name + r'">data:image/png;base64,([A-Za-z0-9+/=]+)', page)
    if not m: sys.exit("make_ref.sh: ref.html drew no " + name + " picture")
    open(out, 'wb').write(base64.b64decode(m.group(1)))
    print(out)
PY
rm -f "$dom"
