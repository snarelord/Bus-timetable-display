#!/bin/sh
# Export every printable part and render preview images.
#   stl/        the current case: Dupont jumpers inside, 36 mm deep
#   stl/slim/   the slim case: wires soldered straight to both boards, ~16 mm deep
# Needs OpenSCAD 2025 or newer (brew install --cask openscad@snapshot).
set -e
cd "$(dirname "$0")"
OPENSCAD="${OPENSCAD:-openscad}"
mkdir -p stl/slim preview

export_parts() { # wiring, output folder
  for part in body back stand wall fit_test; do
    "$OPENSCAD" --backend=manifold --export-format=binstl -D "wiring=\"$1\"" -D "part=\"$part\"" \
      -o "$2/$part.stl" bus_board_case.scad
  done
}
export_parts dupont stl
export_parts soldered stl/slim

view() { # image name, wiring, part, camera tilt, camera turn
  "$OPENSCAD" -D "wiring=\"$2\"" -D "part=\"$3\"" --imgsize=1600,1000 --colorscheme=Tomorrow --viewall --autocenter \
    --camera="0,0,0,$4,0,$5,0" -o "preview/$1.png" bus_board_case.scad
}
view front dupont assembly 70 20
view back dupont assembly 65 160
view inside dupont inside 50 200
view inside_slim soldered inside 50 200
view cutaway dupont cutaway 35 25
view cutaway_slim soldered cutaway 35 25
