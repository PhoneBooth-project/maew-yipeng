#!/bin/bash
# make.sh            builds lanna.glb and lanna.json and checks them (about half a minute when a Blender slot is free)
# make.sh pictures   takes the kept pictures from the finished file (about six minutes)
set -euo pipefail; cd "$(dirname "$0")"; B=("${BLENDER:-blender}" -b); UV="uv run --quiet --no-project"
if [ "${1:-build}" = build ]; then "${B[@]}" --factory-startup --python build.py -- samples=96 | grep -E 'LANNA|Error|Traceback' ; $UV --with numpy python check.py; exit; fi
mkdir -p scratch/shots pictures; cp lanna.glb scratch/shots/all.glb; cp lanna.json scratch/shots/all.json
"${B[@]}" --factory-startup --python build.py -- build=0 shots=cards | grep -E 'LANNA|Error'
"${B[@]}" --factory-startup --python build.py -- build=0 out=scratch/shots/all shots=all:cat@day,all:cat@dusk | grep -E 'LANNA|Error'
"${B[@]}" --factory-startup --python build.py -- build=0 out=scratch/shots/all shots=all:street@day,all:top@day,all:far@day | grep -E 'LANNA|Error'
N="viharn_l viharn_m ubosot teak_hall ho_trai sala kuti_l kuti_s bell_tower gate_khong wall chedi_bell chedi_gold chedi_niches chedi_burmese chedi_ruin"
sheet() { local f=(); for n in $N; do f+=("scratch/shots/$2-$n-$3.png"); done; $UV --with pillow python sheet.py "pictures/$1.jpg" "$4" "$5" "$6" "${f[@]}"; }
sheet all-kitten-day cat day 4 480 300; sheet all-kitten-dusk cat dusk 4 480 300; sheet all-street-day street day 4 480 300; sheet all-above-day top day 4 480 300; sheet all-near-far-150m far day 4 480 254
for p in pictures/*.png; do $UV --with pillow python -c "import sys; from PIL import Image; Image.open(sys.argv[1]).convert('RGB').save(sys.argv[1][:-4]+'.jpg', quality=90, optimize=True)" "$p"; mv "$p" scratch/shots/; done
