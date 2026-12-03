#!/bin/sh
# dist/three-sae.js: three-sae.js as one ES module, for the terrain page to
# import (copied to page/three-sae.js); `three`, which three.js's examples
# import, is three.js's core, and `window` and `document`, which
# FirstPersonControls names, are dom.js's. And dist/profile.js: the same as a
# classic script with profile.js after it, for Node or sae's saejs (README,
# "Its JavaScript's time").
#   ESBUILD=/path/to/esbuild sae-port/terrain/build.sh
# THRAE_ROOT=<tree>: bundle that copy of thrae.js instead of this checkout,
# such as the one sae-accelerators' `accel build` marked with the routes
# (<out>/github.com/aether-lang-dev/thrae.js: README, "The accelerators").
set -eu
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "${THRAE_ROOT:-$here/../..}" && pwd)
ESBUILD=${ESBUILD:-esbuild}
mkdir -p "$here/dist"
"$ESBUILD" "$root/sae-port/terrain/three-sae.js" --bundle --format=esm --target=es2020 --log-level=warning \
    --alias:three="$root/src/Three.Core.js" --inject:"$root/sae-port/terrain/dom.js" --outfile="$here/dist/three-sae.js"
cp "$here/dist/three-sae.js" "$here/page/three-sae.js"
"$ESBUILD" "$root/sae-port/terrain/three-sae.js" --bundle --format=iife --global-name=THREE --target=es2020 --log-level=warning \
    --alias:three="$root/src/Three.Core.js" --inject:"$root/sae-port/terrain/dom.js" --outfile="$here/dist/three-sae.iife.js"
cat "$here/dist/three-sae.iife.js" "$here/profile.js" > "$here/dist/profile.js"
