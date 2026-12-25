#!/bin/sh
# Rebuilds every generated asset: textures -> map -> light bake -> packed files. About 3 minutes on two cores.
# Needs python3 (numpy, opencv-python), node 18+, gcc. Usage: tools/build.sh [quality, default 8]
set -e; cd "$(dirname "$0")/.."; mkdir -p build assets
python3 tools/make_textures.py > /dev/null
node tools/gen_map.mjs
gcc -O3 -march=native -ffast-math -o build/bake tools/bake.c -lm -lpthread
./build/bake "${1:-8}"
python3 tools/encode.py
