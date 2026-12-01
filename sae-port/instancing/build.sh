#!/bin/sh
# dist/three-sae.js: three-sae.js as one ES module, for the dynamic instancing page
# to import (copied to page/three-sae.js). `three`, which three.js's examples
# import, is three.js's core.
#   ESBUILD=/path/to/esbuild sae-port/instancing/build.sh
set -eu
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
ESBUILD=${ESBUILD:-esbuild}
mkdir -p "$here/dist"
"$ESBUILD" "$here/three-sae.js" --bundle --format=esm --target=es2020 --log-level=warning \
    --alias:three="$root/src/Three.Core.js" --outfile="$here/dist/three-sae.js"
cp "$here/dist/three-sae.js" "$here/page/three-sae.js"
# dist/profile.js: the same as a classic script with profile.js after it,
# for Node or tools/saejs (README, "Its JavaScript's time").
"$ESBUILD" "$here/three-sae.js" --bundle --format=iife --global-name=THREE --target=es2020 --log-level=warning \
    --alias:three="$root/src/Three.Core.js" --outfile="$here/dist/three-sae.iife.js"
cat "$here/dist/three-sae.iife.js" "$here/profile.js" > "$here/dist/profile.js"
