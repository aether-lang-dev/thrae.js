#!/bin/sh
# reference/three-WxH.png (the pose: the example's parameters),
# three-WxH-thick.png (thickness 5, ior 2), three-WxH-rough.png (roughness
# 0.4), three-WxH-tinted.png (colour 0xff9966, transmission 0.6, opacity
# 0.7, specularColor 0x66ccff) and three-WxH-mask.png (the sphere's pixels,
# red): ref.html's pictures, drawn by three.js's own
# WebGLRenderer in a headless Chromium, W x H pixels (the size
# spec_transmission.ae printed: "transmission pose pose at WxH"), on
# SwiftShader, as the earlier pages' references are drawn.
#   sae-port/transmission/reference/make_ref.sh 776 460
# With RASTER=llvmpipe: three-WxH-llvmpipe{,-thick,-rough,-tinted,-mask,...}.png,
# the same pictures drawn by three.js on Mesa's llvmpipe (ANGLE on OpenGL),
# the rasteriser sae's GPU helper draws on in the lanes; it needs an X
# display (xvfb-run); with RASTER=llvmpipe-mesa23, *-llvmpipe-mesa23*.png,
# the same on ae-x64's Mesa 23.2.1 (sae-port/REFERENCES.md). Needs python3
# and chromium (CHROMIUM=...); serves the three.js checkout on 127.0.0.1
# only, on PORT (default 18998), till ref.html says it is done.
set -eu
W=${1:?width}; H=${2:?height}
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../../.." && pwd)
PORT=${PORT:-18998}
CHROMIUM=${CHROMIUM:-chromium}
RASTER=${RASTER:-swiftshader}
case $RASTER in
    swiftshader) ANGLE="--use-angle=swiftshader --enable-unsafe-swiftshader"; TAG="" ;;
    llvmpipe) ANGLE="--use-angle=gl --ignore-gpu-blocklist"; TAG="-llvmpipe" ;;
    llvmpipe-mesa23) ANGLE="--use-angle=gl --ignore-gpu-blocklist"; TAG="-llvmpipe-mesa23" ;;
    *) echo "make_ref.sh: RASTER is swiftshader, llvmpipe or llvmpipe-mesa23" >&2; exit 2 ;;
esac
python3 -I - "$root" "$PORT" "$here" "$W" "$H" "$TAG" <<'PY' &
import base64, functools, http.server, sys, threading
root, port, here, w, h, tag = sys.argv[1], int(sys.argv[2]), sys.argv[3], sys.argv[4], sys.argv[5], sys.argv[6]
done = threading.Event()
names = {'pose': '', 'thick': '-thick', 'rough': '-rough', 'tinted': '-tinted', 'mask': '-mask'}
class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        if self.path.startswith('/wait.png'):
            done.wait(600)
            self.send_response(404); self.end_headers(); return
        super().do_GET()
    def do_POST(self):
        name = self.path.split('name=')[-1]
        body = self.rfile.read(int(self.headers['Content-Length'] or 0)).decode()
        if name in names:
            out = f'{here}/three-{w}x{h}{tag}{names[name]}.png'
            open(out, 'wb').write(base64.b64decode(body.split(',', 1)[1]))
            print(out, flush=True)
        elif name == 'gpu':
            print('drawn:', body, flush=True)
        self.send_response(200); self.end_headers()
        if name == 'done': done.set()
server = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Handler, directory=root))
threading.Thread(target=server.serve_forever, daemon=True).start()
done.wait(600)
server.shutdown()
PY
server=$!
trap 'kill $server 2>/dev/null || true' EXIT
sleep 1
# shellcheck disable=SC2086
"$CHROMIUM" --headless=new --no-sandbox --disable-gpu-sandbox $ANGLE \
    --window-size="$W,$H" --dump-dom \
    "http://127.0.0.1:$PORT/sae-port/transmission/reference/ref.html?w=$W&h=$H" > /dev/null 2>&1
wait $server
for s in "" -thick -rough -tinted -mask; do
    test -s "$here/three-${W}x${H}$TAG$s.png" || { echo "make_ref.sh: no three-${W}x${H}$TAG$s.png"; exit 1; }
done
