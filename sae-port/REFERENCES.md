# Reference pictures: three.js's own WebGLRenderer, per rasteriser

Each page's reference pose is held to a picture of the same scene drawn by
three.js's own `WebGLRenderer` in a headless Chromium (`<page>/reference/ref.html`,
made into PNGs by `<page>/reference/make_ref.sh W H`). Which rasteriser Chromium
draws on matters: two rasterisers part by a few levels on lit surfaces and by
more where a texture is filtered across a slant, so a page is held to
three.js on the SAME rasteriser sae's GPU helper (ae3d) draws on, and
printed against the others.

| `RASTER=` (make_ref.sh) | file tag | Chromium draws on | spec switch `SAE_<PAGE>_RASTER=` | held on |
|---|---|---|---|---|
| `swiftshader` (default) | none (`three-776x460.png`) | SwiftShader (ANGLE Vulkan), any host | none | every lane (whole picture; some pages print only) |
| `llvmpipe` | `-llvmpipe` | the host's Mesa llvmpipe through ANGLE's GL backend | `llvmpipe` | cachyos (Mesa 26.3.x, LLVM 21+) |
| `llvmpipe-mesa23` | `-llvmpipe-mesa23` | the same, on Mesa 23.2.1 / LLVM 15 | `llvmpipe-mesa23` | `ae-x64` (Ubuntu 22.04) |

The switch names, one per page: `SAE_GEOMS_RASTER`, `SAE_DISPLACEMENT_RASTER`,
`SAE_HELMET_RASTER`, `SAE_CUBEMAP_RASTER`, `SAE_TEXT_RASTER`,
`SAE_INTERACTIVE_RASTER`, `SAE_TERRAIN_RASTER`, `SAE_DRAWRANGE_RASTER`,
`SAE_MCUBES_RASTER` (marchingcubes), `SAE_CLEARCOAT_RASTER`, `SAE_SHEEN_RASTER`, `SAE_TRANSMISSION_RASTER`. With a switch unset, or on any lane whose
Mesa is not the one a reference was drawn on, the llvmpipe numbers are
printed and not held (the lane's Mesa is not the reference's). A page with no
llvmpipe pictures (cube, crate, horse, spotlight, hemisphere, pointlight,
instancing) is held to SwiftShader only.

Why a second llvmpipe picture: Mesa 23.2's llvmpipe filters a slanted texture
(anisotropy 16) in a way of its own, so sae on ae-x64 against Mesa 26.3's
picture was 65.7% of the geometries page within 6/255, and against
three.js on ae-x64's own llvmpipe it is every pixel within 1/255.

## Making them

On cachyos (system Chromium):

```sh
cd sae-port/<page>/reference
RASTER=llvmpipe CHROMIUM=chromium xvfb-run -a -s "-screen 0 1280x1024x24" sh make_ref.sh 776 460
```

On `ae-x64`: Ubuntu 22.04's `chromium-browser` is a transitional package for
a snap, which carries its own Mesa, so it would not be the host's llvmpipe
(not installed). Chrome for Testing is used instead, unpacked in the lab, no
system install:

```sh
# once (done 2026-12-10, 159.0.8154.59, linux64, sha256 90a50ae501264dcba9ebacf3986475a8ca4fc42c455d06e431da85bea4cca423):
mkdir -p ~/aether-lab/tools/chromium ~/aether-lab/tools/dl && cd ~/aether-lab/tools/dl
curl -fsSL -O https://storage.googleapis.com/chrome-for-testing-public/159.0.8154.59/linux64/chrome-linux64.zip
unzip -q chrome-linux64.zip -d ~/aether-lab/tools/chromium
sudo apt-get install -y libatk1.0-0 libatk-bridge2.0-0 libatspi2.0-0     # the only missing libraries
# every time:
cd sae-port/<page>/reference
RASTER=llvmpipe-mesa23 CHROMIUM=$HOME/aether-lab/tools/chromium/chrome-linux64/chrome \
  xvfb-run -a -s "-screen 0 1280x1024x24" sh make_ref.sh 776 460
```

`make_ref.sh` passes `--use-angle=gl --ignore-gpu-blocklist --headless=new
--no-sandbox --disable-gpu-sandbox`: ANGLE's GL backend over the system
libGL, under Xvfb. Proof that it is the host's Mesa (2026-12-10): a page
reading `WEBGL_debug_renderer_info` says `ANGLE (Mesa, llvmpipe (LLVM 15.0.7
256 bits), OpenGL 4.5)` with anisotropy 16; the GPU process maps
`/usr/lib/x86_64-linux-gnu/dri/swrast_dri.so` (dpkg: `libgl1-mesa-dri`
23.2.1-1ubuntu3.1~22.04.4), `libGL.so.1`, `libGLX_mesa.so.0` and
`libLLVM-15.so.1`, and `xvfb-run glxinfo` on the host prints
`Mesa 23.2.1-1ubuntu3.1~22.04.4`. Each `make_ref.sh` prints the renderer
string it drew on (`drawn: ... ANGLE (Mesa, llvmpipe ...)`): look at it.

The sizes (`W H`) are the ones each spec prints (`... at WxH`): geometries,
displacement, cubemap, text, interactive, terrain, clearcoat, sheen, transmission 776 460; helmet 776 410;
drawrange, marchingcubes 776 350; text takes the words as a third argument
(`three.js`, `sae`).

## Running the specs on ae-x64 against them

```sh
# sae and sae-gfx built on ae-x64 in your own lab dir (AEB_NO_UPTODATE=1 ./build.sh,
# AETHER_UI_WITH_DRIVER=1 ./build.sh, gfx/build.sh with AE3D_DIR at an ae3d clone
# of main), the page bundles with ESBUILD=... <page>/build.sh (esbuild 0.25 from npm).
export AETHER_HOME=$HOME/.aether   # a non-interactive ssh gets an older one
SAE_GEOMS_RASTER=llvmpipe-mesa23 SAE_GEOMS_DIR=$P/geometries SAE_PAGE_TIME_MS=120000 \
  SAE_TEST_WAIT_SCALE=6 SAE_TEST_FLAGS=--uncontained-gfx \
  xvfb-run -a tests/run_spec.sh $P/geometries/spec_geometries.ae $P/geometries/page
```

(`SAE_<PAGE>_DIR` names the page's directory as in the READMEs' commands.)

## A reference that waits for everything

A reference page draws after its textures are in. A page that loads two
cubes (marchingcubes' reflection and refraction ones) must wait for both:
the liquid drew black on ae-x64's Chrome while it passed on cachyos's, because
the refraction cube's images came in after the first picture. `ref.html`
now waits for both.
