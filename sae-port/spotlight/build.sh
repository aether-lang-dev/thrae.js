#!/bin/sh
# dist/three-sae.js: three-sae.js as one ES module, for the spotlight page to
# import (copied to page/three-sae.js), and dist/ply-worker.js, the worker
# that parses Lucy (copied to page/ply-worker.js). `three`, which three.js's
# examples import, is three.js's core.
#   ESBUILD=/path/to/esbuild sae-port/crate/build.sh
set -eu
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
ESBUILD=${ESBUILD:-esbuild}
mkdir -p "$here/dist"
"$ESBUILD" "$here/three-sae.js" --bundle --format=esm --target=es2020 --log-level=warning \
    --alias:three="$root/src/Three.Core.js" --outfile="$here/dist/three-sae.js"
cp "$here/dist/three-sae.js" "$here/page/three-sae.js"
# The worker that parses Lucy (ply-worker.js): a classic script, so one IIFE.
"$ESBUILD" "$here/ply-worker.js" --bundle --format=iife --target=es2020 --log-level=warning \
    --alias:three="$root/src/Three.Core.js" --outfile="$here/dist/ply-worker.js"
cp "$here/dist/ply-worker.js" "$here/page/ply-worker.js"
