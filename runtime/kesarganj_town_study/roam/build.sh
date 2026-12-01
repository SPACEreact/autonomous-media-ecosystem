#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 1 ]]; then
  echo "Usage: bash roam/build.sh OUTPUT_DIRECTORY" >&2
  exit 2
fi
output=$(realpath -m -- "$1")
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
actor=$(realpath ../../pages/out/world/cast3d/rhea.glb)
mkdir -p "$output"
blender_args=(-t "${BLENDER_THREADS:-8}" --python-exit-code 1)
blender -b "${blender_args[@]}" --python scene.py -- "$output/stone" --stone-study --no-render --save-blend
blender -b "$output/stone/Kesarganj - Town Blockout.blend" "${blender_args[@]}" --python rhea_ghat.py -- "$actor" "$output/rhea"
blender -b "$output/rhea/rhea-stair.blend" "${blender_args[@]}" --python storybook_ghat.py -- "$output/story" --skip-render
blender -b "$output/story/storybook-ghat.blend" "${blender_args[@]}" --python storybook_finish.py -- "$output/finish" --skip
blender -b "$output/finish/monsoon-finish.blend" "${blender_args[@]}" --python storybook_air.py -- "$output/air" skip moderate
blender -b "$output/air/monsoon-air.blend" "${blender_args[@]}" --python roam/export_roam.py -- . "$output/roam" "$output/finish/finish-checks.json"
build="$output/roam"
html="$build/Kesarganj.html"
python3 roam/pack.py "$build" "$html"
node roam/test.mjs "$build/route.json"
node roam/foot-test.mjs "$build/walk.json" "$build/route.json"
node roam/ui-test.mjs "$html"
node roam/grove-test.mjs "$build/route.json"
node roam/river-test.mjs "$build/route.json"
node roam/wildlife-test.mjs "$build/route.json"
