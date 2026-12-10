#!/bin/sh
# reference/three-WxH.png (the pose), three-WxH-flat.png (the same view
# without the helmet, the background alone) and three-WxH-blur.png (the
# pose with scene.backgroundBlurriness 0.5): ref.html's pictures, drawn by
# three.js's own WebGLRenderer in a headless Chromium, W x H pixels (the
# size spec_helmet.ae printed: "helmet pose ... at WxH"), on SwiftShader,
# as the earlier pages' references are drawn.
#   sae-port/helmet/reference/make_ref.sh 776 410
# With RASTER=llvmpipe: three-WxH-llvmpipe{,-flat,-blur}.png, the same
# pictures drawn by three.js on Mesa's llvmpipe (ANGLE on OpenGL), the
# rasteriser sae's GPU helper draws on in the lanes; it needs an X display
# (xvfb-run). README, "Held to three.js's picture", says why there are two.
# Needs python3 and chromium (CHROMIUM=...). Its own small server serves the
# three.js checkout on 127.0.0.1 only, on PORT (default 18994), takes the
# pictures the page posts, and holds the page's load open till the last one
# comes (decoding the HDR image and the helmet's maps outlasts what
# --dump-dom waits for otherwise).
set -eu
W=${1:?width}; H=${2:?height}
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../../.." && pwd)
PORT=${PORT:-18994}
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
names = {'pose': '', 'flat': '-flat', 'blur': '-blur'}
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
        elif name == 'camera':
            print('camera at', body, flush=True)
        elif name == 'gpu':
            print('drawn by', body, flush=True)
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
    "http://127.0.0.1:$PORT/sae-port/helmet/reference/ref.html?w=$W&h=$H" > /dev/null 2>&1
wait $server
for s in "" -flat -blur; do test -s "$here/three-${W}x${H}$TAG$s.png" || { echo "make_ref.sh: no three-${W}x${H}$TAG$s.png"; exit 1; }; done
