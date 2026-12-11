#!/bin/sh
# dist/three-sae.js: three-sae.js as one ES module, for the transmission page
# to import (copied to page/three-sae.js). And dist/profile.js: the same as a
# classic script, the example's Ultra HDR image (royal_esplanade_2k.hdr.jpg)
# as base64, and profile.js after it, for Node or sae's saejs, which have no
# files (README, "Its JavaScript's time").
#   ESBUILD=/path/to/esbuild sae-port/transmission/build.sh
set -eu
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
ESBUILD=${ESBUILD:-esbuild}
mkdir -p "$here/dist"
"$ESBUILD" "$here/three-sae.js" --bundle --format=esm --target=es2020 --log-level=warning \
    --alias:three="$root/src/Three.Core.js" --outfile="$here/dist/three-sae.js"
cp "$here/dist/three-sae.js" "$here/page/three-sae.js"
"$ESBUILD" "$here/three-sae.js" --bundle --format=iife --global-name=THREE --target=es2020 --log-level=warning \
    --alias:three="$root/src/Three.Core.js" --outfile="$here/dist/three-sae.iife.js"
python3 -I -c '
import base64, sys
print("const ROYAL_HDR = \"" + base64.b64encode(open(sys.argv[1], "rb").read()).decode() + "\";")' "$root/examples/textures/equirectangular/royal_esplanade_2k.hdr.jpg" > "$here/dist/hdr.js"
cat "$here/dist/three-sae.iife.js" "$here/dist/hdr.js" "$here/profile.js" > "$here/dist/profile.js"
