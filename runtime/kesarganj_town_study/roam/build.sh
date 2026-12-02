#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 1 ]]; then
  echo "Usage: bash roam/build.sh OUTPUT_DIRECTORY" >&2
  exit 2
fi
exec python3 "$(dirname -- "${BASH_SOURCE[0]}")/build.py" --out "$1"
