#!/bin/sh
# sidestorewasm 1.2 — install the SideStore-styled BariStore page.
#
# Paste this into rootshell (iOS 27+) or any POSIX shell:
#   sh -c "$(curl -fsSL https://raw.githubusercontent.com/prsevend/sidestorewasm/main/install.sh)"
#
# Puts the page in ~/sidestorewasm (override with SIDESTORE_DIR=/some/path)
# and runs the bundled `sidestore install`, so the next thing you type is
# `sidestore`. The files are fetched one at a time with curl, falling back to
# jsDelivr per file: no tar, no python3, no unzip, and no `command -v`
# (rootshell's `sh -c` does not answer it normally). Run it again to update.
#
# Set SIDESTORE_REF to install another branch or tag.

set -u

VERSION=1.2
OWNER=prsevend
REPO=sidestorewasm
REF=${SIDESTORE_REF:-main}
DIR=${SIDESTORE_DIR:-$HOME/sidestorewasm}

RAW="https://raw.githubusercontent.com/$OWNER/$REPO/$REF"
CDN="https://cdn.jsdelivr.net/gh/$OWNER/$REPO@$REF"
FILES="index.html css/sidestore.css js/data.js js/app.js sidestore README.md install.sh
assets/icons/altstore.png assets/icons/baristore.svg assets/icons/delta.png
assets/icons/dolphinos.png assets/icons/ish.png assets/icons/kodi.png
assets/icons/livecontainer.png assets/icons/ppsspp.png assets/icons/provenance.png
assets/icons/sidestore.png assets/icons/utmse.png"

say() { printf '%s\n' "$*"; }
err() { printf 'install: %s\n' "$*" >&2; }

say "sidestorewasm $VERSION"
say "Installing into $DIR"

if ! mkdir -p "$DIR/css" "$DIR/js" "$DIR/assets/icons" 2>/dev/null; then
  err "Cannot write in $DIR."
  err "Run the same line with sudo, or set SIDESTORE_DIR to a writable folder."
  exit 1
fi

for file in $FILES; do
  if curl -fsSL -o "$DIR/$file" "$RAW/$file" 2>/dev/null; then
    say "  $file"
  elif curl -fsSL -o "$DIR/$file" "$CDN/$file" 2>/dev/null; then
    say "  $file (jsDelivr)"
  else
    err "Could not download $file. Check the connection and run the line again."
    exit 1
  fi
done

chmod 755 "$DIR/sidestore"

# Source the launcher instead of starting a new shell: some iOS shells ship
# no sh/dash to run a script file, and `sh` may be a wrapper for a missing
# dash. Sourcing uses the shell that is already running this installer.
if ( SIDESTORE_SELF="$DIR/sidestore"; set -- install; . "$DIR/sidestore" ); then
  say ""
  say "Installed. Type sidestore and press Return to open the store."
  # rootshell reads ~/.rootshellrc when it starts a tab; sourcing it here also
  # puts the new function in this tab, so the next line typed works.
  if [ -f "$HOME/.rootshellrc" ]; then
    . "$HOME/.rootshellrc" 2>/dev/null || true
  fi
else
  err "The page is in $DIR, but the sidestore command was not linked."
  err "Try: . $DIR/sidestore install"
  exit 1
fi
