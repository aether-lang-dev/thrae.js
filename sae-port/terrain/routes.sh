#!/bin/sh
# The terrain page's start-up with sae's accelerator routes (sae's
# docs/accelerator-routes.md), three ways, Linux with Xvfb (it opens
# windows):
#   A  sae (a default build: no routes), the bundle as written
#   C  sae-accel (a build with the routes) --no-accel-routes, the bundle
#      marked: the globals there, every marked call falling back
#   D  sae-accel, routes on, the bundle marked
# each R times, a sae each, under the page's own time limit (sae's 5 s an
# entry unless SAE_PAGE_TIME_MS says otherwise), until the page says its
# first picture was shown, or that the limit stopped it ("interrupted"), or
# 300 s pass. Prints each run's "terrain start-up" and "terrain first
# picture" lines, and how each way ended.
#
#   SAE=~/scm/sae ACCEL=<accel build out> ESBUILD=/path/to/esbuild R=3 sae-port/terrain/routes.sh
#
# SAE: a sae checkout with target/build/bin/sae, target/build/bin/sae-accel
# (SAE_ACCEL_ROUTES=$ACCEL ./build.sh), sae-gfx and target/pageserver.
# ACCEL: the `accel build` sae-accel's table was made from (sae-accelerators'
# harness/thrae.sh makes target/build-thrae-loop): its marked copy of this
# tree is bundled here, so the bundle's route indices are the table's.
# BUNDLES=<dir>: its plain.js and marked.js are the two bundles, made
# elsewhere (a host without esbuild). Writes dist/routes/ (the two pages,
# the runs' output). MIT.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
SAE=$(cd "${SAE:?SAE: a sae checkout}" && pwd)
ACCEL=$(cd "${ACCEL:?ACCEL: the accel build sae-accel was made with}" && pwd)
ESBUILD=${ESBUILD:-esbuild}
R=${R:-3}
OUT=$here/dist/routes
rm -rf "$OUT"
mkdir -p "$OUT/out"
marked="$ACCEL/github.com/aether-lang-dev/thrae.js"
[ -f "$marked/sae-port/terrain/three-sae.js" ] || { echo "routes.sh: no marked thrae.js under $ACCEL" >&2; exit 1; }
bundle() {   # tree, out
    "$ESBUILD" "$1/sae-port/terrain/three-sae.js" --bundle --format=esm --target=es2020 --log-level=warning \
        --alias:three="$1/src/Three.Core.js" --inject:"$1/sae-port/terrain/dom.js" --outfile="$2"
}
for v in plain marked; do
    mkdir -p "$OUT/$v"
    cp "$here/page/index.ts" "$OUT/$v/"
done
if [ -n "${BUNDLES:-}" ]; then
    cp "$BUNDLES/plain.js" "$OUT/plain/three-sae.js"
    cp "$BUNDLES/marked.js" "$OUT/marked/three-sae.js"
else
    bundle "$root" "$OUT/plain/three-sae.js"
    bundle "$marked" "$OUT/marked/three-sae.js"
fi

# run <bin> <page dir> <port> <out> [flags]: one sae under its own Xvfb,
# stopped once <out> says the first picture was shown or the page was
# interrupted, at most 300 s
run() {
    bin=$1 dir=$2 port=$3 out=$4
    shift 4
    (cd "$SAE" && target/pageserver "$dir" "$port") > "$out.server" 2>&1 &
    sp=$!
    sleep 1
    : > "$out"
    xvfb-run -a -s "-screen 0 1280x1024x24" sh -c '
        out=$1; shift
        "$@" > "$out" 2> "$out.err" &
        p=$!
        n=0
        while ! grep -q -e "terrain first picture" -e "interrupted" "$out" "$out.err" && kill -0 $p 2>/dev/null && [ $n -lt 300 ]; do sleep 1; n=$((n + 1)); done
        sleep 1
        kill $p 2>/dev/null
        wait $p 2>/dev/null
        exit 0' run "$out" "$SAE/target/build/bin/$bin" "http://127.0.0.1:$port/" --uncontained-gfx "$@"
    kill $sp 2>/dev/null
    wait $sp 2>/dev/null || true
}
way() {   # A|C|D -> bin, page, flags
    case $1 in
        A) echo "sae plain" ;;
        C) echo "sae-accel marked --no-accel-routes" ;;
        D) echo "sae-accel marked" ;;
    esac
}
cd "$OUT/out"
port=18950
i=1
while [ $i -le "$R" ]; do
    for w in A C D; do
        set -- $(way $w)
        bin=$1 page=$2; shift 2
        port=$((port + 1))
        run "$bin" "$OUT/$page" $port "$OUT/out/$w-$i.txt" "$@"
        s=$(grep -h '^terrain start-up' "$w-$i.txt" | head -1)
        f=$(grep -h '^terrain first picture' "$w-$i.txt" | head -1)
        x=$(grep -h -i 'interrupted' "$w-$i.txt" "$w-$i.txt.err" | head -1)
        echo "$w $i: ${s:-no start-up line}${f:+; $f}${x:+; $x}"
    done
    i=$((i + 1))
done
