#!/bin/sh
# dist/three-sae.js: three-sae.js as one ES module, for the normal-map side
# page to import (copied to page/three-sae.js); `three` is three.js's core.
#   ESBUILD=/path/to/esbuild sae-port/normalside/build.sh
set -eu
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
ESBUILD=${ESBUILD:-esbuild}
mkdir -p "$here/dist"
"$ESBUILD" "$root/sae-port/normalside/three-sae.js" --bundle --format=esm --target=es2020 --log-level=warning \
    --alias:three="$root/src/Three.Core.js" --outfile="$here/dist/three-sae.js"
cp "$here/dist/three-sae.js" "$here/page/three-sae.js"
