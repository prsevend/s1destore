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

# siboot's install screen: a coloured ✓ (or ▲, ✗) in front of each line,
# with the line redrawn in place. NO_COLOR or a dumb terminal keeps the
# lines plain, and a piped run gets no escape sequences.
FANCY=
if [ -t 1 ] && [ "${TERM:-}" != dumb ] && [ -z "${NO_COLOR:-}" ]; then
  FANCY=1
fi

step() {  # $1 mark, $2 colour, $3 text
  if [ -z "$FANCY" ]; then
    printf '%s\n' "$3"
    return 0
  fi
  printf '\r\033[2K  \033[%sm%s\033[0m %s\n' "$2" "$1" "$3"
}
trouble() { step ✗ '1;31' "$1" >&2; exit 1; }

# The one line that redraws while the files arrive, as siboot's bar does.
progress() {
  [ -n "$FANCY" ] || return 0
  printf '\r\033[2K  \033[2m%s\033[0m' "$1"
}

shown=$DIR
case $shown in
  "$HOME"/*) shown="~/${shown#"$HOME"/}" ;;
esac

total=0
for file in $FILES; do
  total=$((total + 1))
done

if ! mkdir -p "$DIR/css" "$DIR/js" "$DIR/assets/icons" 2>/dev/null; then
  trouble "Can't write in $shown: run the line with sudo, or set SIDESTORE_DIR to a writable folder."
fi

n=0
mirror=
for file in $FILES; do
  n=$((n + 1))
  progress "Downloading sidestorewasm $n/$total  $file"
  if curl -fsSL -o "$DIR/$file" "$RAW/$file" 2>/dev/null; then
    :
  elif curl -fsSL -o "$DIR/$file" "$CDN/$file" 2>/dev/null; then
    mirror=" from jsDelivr"
  else
    trouble "Couldn't download $file: check the connection and run the line again."
  fi
done

chmod 755 "$DIR/sidestore"
step ✓ '1;32' "sidestorewasm $VERSION downloaded$mirror into $shown ($total files)"

# Source the launcher instead of starting a new shell: some iOS shells ship
# no sh/dash to run a script file, and `sh` may be a wrapper for a missing
# dash. Sourcing uses the shell that is already running this installer.
if ( SIDESTORE_SELF="$DIR/sidestore"; set -- install; . "$DIR/sidestore" ); then
  # rootshell reads ~/.rootshellrc when it starts a tab; sourcing it here also
  # puts the new function in this tab, so the next line typed works.
  if [ -f "$HOME/.rootshellrc" ]; then
    . "$HOME/.rootshellrc" 2>/dev/null || true
  fi
else
  trouble "The page is in $shown, but the sidestore command wasn't set up: run . $DIR/sidestore install"
fi
