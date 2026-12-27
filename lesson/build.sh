#!/bin/bash
# build.sh: the lesson as plain files -> dist/
set -eo pipefail; cd "$(dirname "$0")"; mkdir -p dist; cp -R web/ dist/; bun build src/main.js --target=browser --minify --banner '/* three.js is under the MIT licence: assets/THREE.txt */' --outfile dist/lesson.js; du -sh dist
