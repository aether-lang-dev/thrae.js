#!/bin/sh
# The instancing page's accelerator routes in sae (sae's
# docs/accelerator-routes.md), four ways, Linux with Xvfb (it opens windows):
#   A  sae (a default build: no routes), the bundle as written
#   B  sae, the bundle marked with the routes (every marked function falls
#      back: the page has no __ae_route or __ae_kernel)
#   C  sae-accel (a build with the routes) --no-accel-routes: the globals
#      there, every call falling back
#   D  sae-accel, routes on (--accel-stats: each route's counts)
# page/adversarial.ts must print the same lines all four ways (the globals'
# own calls: C and D alike), and page/bench.ts the same batches (every
# frame's batch hashed, with the bounding sphere and the dummy) all four
# ways, R runs each; its "bench js" lines are the frame's JavaScript.
#
#   SAE=~/scm/sae ACCEL=<accel build out> ESBUILD=/path/to/esbuild R=3 sae-port/instancing/routes.sh
#
# SAE: a sae checkout with target/build/bin/sae, target/build/bin/sae-accel
# (SAE_ACCEL_ROUTES=$ACCEL ./build.sh) and target/pageserver. ACCEL: the
# `accel build` sae-accel's table was made from (sae-accelerators'
# harness/thrae.sh makes target/build-thrae-loop): its marked copy of this
# tree is bundled here, so the bundle's route indices are the table's.
# Writes dist/routes/ (the two pages, the runs' output).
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
[ -f "$marked/sae-port/instancing/three-sae.js" ] || { echo "routes.sh: no marked thrae.js under $ACCEL" >&2; exit 1; }
for v in plain marked; do
    mkdir -p "$OUT/$v/textures"
    cp "$here/page/index.ts" "$here/page/bench.ts" "$here/page/adversarial.ts" "$OUT/$v/"
    cp "$root/examples/textures/edge3.jpg" "$OUT/$v/textures/"
done
bundle() {   # tree, out
    "$ESBUILD" "$1/sae-port/instancing/three-sae.js" --bundle --format=esm --target=es2020 --log-level=warning \
        --alias:three="$1/src/Three.Core.js" --outfile="$2"
}
bundle "$root" "$OUT/plain/three-sae.js"
bundle "$marked" "$OUT/marked/three-sae.js"

# run <bin> <page dir> <port> <path> <until> <out> [flags]: one sae under its
# own Xvfb, stopped once <out> (or its .err) says <until>, at most 900 s
run() {
    bin=$1 dir=$2 port=$3 path=$4 until=$5 out=$6
    shift 6
    (cd "$SAE" && target/pageserver "$dir" "$port") > "$out.server" 2>&1 &
    sp=$!
    sleep 1
    : > "$out"
    SAE_COARSE_CLOCKS=0 xvfb-run -a -s "-screen 0 1280x1024x24" sh -c '
        out=$1 until=$2; shift 2
        "$@" > "$out" 2> "$out.err" &
        p=$!
        n=0
        while ! grep -q "$until" "$out" "$out.err" && kill -0 $p 2>/dev/null && [ $n -lt 900 ]; do sleep 1; n=$((n + 1)); done
        kill $p 2>/dev/null
        wait $p 2>/dev/null
        exit 0' run "$out" "$until" "$SAE/target/build/bin/$bin" "http://127.0.0.1:$port/$path" "$@"
    kill $sp 2>/dev/null
    wait $sp 2>/dev/null || true
    grep -q "$until" "$out" "$out.err" || { echo "routes.sh: $bin /$path never said '$until' ($out)" >&2; return 1; }
}
way() {   # A|B|C|D -> bin, page, flags, until-suffix
    case $1 in
        A) echo "sae plain" ;;
        B) echo "sae marked" ;;
        C) echo "sae-accel marked --no-accel-routes" ;;
        D) echo "sae-accel marked --accel-stats" ;;
    esac
}
cd "$OUT/out"
port=18900
for w in A B C D; do
    set -- $(way $w)
    bin=$1 page=$2; shift 2
    port=$((port + 1))
    until="adv done"; [ $w = D ] && until="sae accel: route"
    run "$bin" "$OUT/$page" $port adversarial "$until" "$OUT/out/adv-$w.txt" "$@"
    awk '/^adv done/ { exit } /^adv / { print }' "adv-$w.txt" > "adv-$w.lines"
    grep -v '^adv globals\|^adv __ae_' "adv-$w.lines" > "adv-$w.cases"
done
cmp -s adv-A.cases adv-B.cases && cmp -s adv-B.cases adv-C.cases && cmp -s adv-C.cases adv-D.cases ||
    { echo "adversarial: the four ways differ"; diff adv-A.cases adv-D.cases | head; exit 1; }
grep '^adv __ae_' adv-C.lines > adv-C.direct; grep '^adv __ae_' adv-D.lines > adv-D.direct
cmp -s adv-C.direct adv-D.direct || { echo "adversarial: the globals' own calls differ, routes on and off"; diff adv-C.direct adv-D.direct | head; exit 1; }
echo "adversarial: $(wc -l < adv-A.cases) cases the same four ways, $(wc -l < adv-D.direct) calls of the globals the same routes on and off"
grep 'sae accel: route' adv-D.txt.err | grep -c 'disabled' > /dev/null && echo "adversarial: a route broke its contract" && exit 1
i=1
while [ $i -le "$R" ]; do
    for w in A B C D; do
        set -- $(way $w)
        bin=$1 page=$2; shift 2
        port=$((port + 1))
        until="bench done"; [ $w = D ] && until="sae accel: route"
        run "$bin" "$OUT/$page" $port bench "$until" "$OUT/out/bench-$w-$i.txt" "$@"
        grep '^bench batch' "bench-$w-$i.txt" > "bench-$w-$i.batches"
        cmp -s bench-A-1.batches "bench-$w-$i.batches" || { echo "bench: $w run $i's batches differ from A's"; exit 1; }
    done
    i=$((i + 1))
done
echo "bench: every batch byte-identical, 4 ways x $R runs, $(wc -l < bench-A-1.batches) frames each"
for w in A B C D; do
    echo "$w $(grep -h '^bench js' bench-$w-*.txt | sed 's/^bench js: \([0-9.]*\) ms.*/\1/' | sort -n | tr '\n' ' ')ms a frame (each run's median)"
done
grep -h '^bench js' bench-*-1.txt
