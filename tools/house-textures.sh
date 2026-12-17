#!/usr/bin/env bash
# Pack luminance detail, not the source images. R tiles, G masonry, B timber.
set -euo pipefail
root="${1:-$HOME/Projetos/Pirates-assets-extra/freestylized/textures}"
mkdir -p src/assets
magick "$root"/roof_tiles_02/files/*/*color* "$root"/stones_wall_02/files/*/*color* "$root"/wood_planks_12/files/*/*color* \
  -resize 512x512 -colorspace Gray -contrast-stretch 1%x1% -combine -set colorspace sRGB -depth 8 -strip -define webp:lossless=true src/assets/cottages.webp
