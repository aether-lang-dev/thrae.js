#!/bin/sh
# dist/three-sae.js: three-sae.js as one ES module, for the glTF loader page
# to import (copied to page/three-sae.js). `three`, which three.js's examples
# import, is three-core.js: three.js's core with AeTextureLoader as its
# TextureLoader.
#   ESBUILD=/path/to/esbuild sae-port/helmet/build.sh
# With HDR_PIXELS=<dist/hdr-pixels.js> (hdr_pixels.py's), also dist/hdr-time.js:
# three.js's UltraHDRLoader's own decoding loop timed on a JavaScript engine
# (README, "The Ultra HDR image on QuickJS").
set -eu
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
ESBUILD=${ESBUILD:-esbuild}
mkdir -p "$here/dist"
"$ESBUILD" "$here/three-sae.js" --bundle --format=esm --target=es2020 --log-level=warning \
    --alias:three="$here/three-core.js" --outfile="$here/dist/three-sae.js"
cp "$here/dist/three-sae.js" "$here/page/three-sae.js"
if [ -n "${HDR_PIXELS:-}" ]; then
    "$ESBUILD" "$here/hdr-time.js" --bundle --format=iife --target=es2020 --log-level=warning \
        --alias:three="$root/src/Three.Core.js" --outfile="$here/dist/hdr-time.iife.js"
    cat "$HDR_PIXELS" "$here/dist/hdr-time.iife.js" > "$here/dist/hdr-time.js"
fi
