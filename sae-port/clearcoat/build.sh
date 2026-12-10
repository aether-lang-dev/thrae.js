#!/bin/sh
# dist/three-sae.js: three-sae.js as one ES module, for the clearcoat page to
# import (copied to page/three-sae.js); `three`, which three.js's examples
# import, is three.js's core, and `document`, which FlakesTexture names, is
# dom.js's. And dist/profile.js: the same as a classic script, the example's
# six pisaHDR faces as base64 strings, and profile.js after it, for Node or
# sae's saejs, which have no files (README, "Its JavaScript's time").
#   ESBUILD=/path/to/esbuild sae-port/clearcoat/build.sh
set -eu
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
ESBUILD=${ESBUILD:-esbuild}
mkdir -p "$here/dist"
"$ESBUILD" "$root/sae-port/clearcoat/three-sae.js" --bundle --format=esm --target=es2020 --log-level=warning \
    --alias:three="$root/src/Three.Core.js" --inject:"$root/sae-port/clearcoat/dom.js" --outfile="$here/dist/three-sae.js"
cp "$here/dist/three-sae.js" "$here/page/three-sae.js"
"$ESBUILD" "$root/sae-port/clearcoat/three-sae.js" --bundle --format=iife --global-name=THREE --target=es2020 --log-level=warning \
    --alias:three="$root/src/Three.Core.js" --inject:"$root/sae-port/clearcoat/dom.js" --outfile="$here/dist/three-sae.iife.js"
python3 -I -c '
import base64, json, sys
faces = {}
for f in ("px", "nx", "py", "ny", "pz", "nz"):
    faces[f] = base64.b64encode(open(sys.argv[1] + "/" + f + ".hdr", "rb").read()).decode()
print("const PISA_HDR = " + json.dumps(faces) + ";")' "$root/examples/textures/cube/pisaHDR" > "$here/dist/pisa.js"
cat "$here/dist/three-sae.iife.js" "$here/dist/pisa.js" "$here/profile.js" > "$here/dist/profile.js"
