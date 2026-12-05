#!/bin/sh
# sidestore for a-Shell and a-Shell mini (free on the App Store):
#   curl -fsSL https://raw.githubusercontent.com/prsevend/sidestorewasm/main/install.sh | sh
#
# Puts sidestore in Documents/.sidestore/app and the `sidestore` command in
# Documents/bin (a-Shell looks for commands there). Run it again to install
# the newest build; `sidestore update` does the same from the store itself.
#
# a-Shell's `sh` without -c is dash, so a piped script runs as it is. No `exit`
# in a-Shell (it could close a-Shell's window), no `cd` (the terminal would
# stay in the folder it went to), no `python3 -c` (ios_system joins and splits
# a command's arguments again). The store is not started from here: it would
# read this pipe instead of the terminal.
#
# Why a-Shell: the page lives in a-Shell's own web view (`internalbrowser`),
# in the same app that runs the store, so the two are in front together.
# Safari would leave the terminal in the background with nothing playing and
# the page would stop answering. BariStore, which this is, and siboot both
# run there now for that reason; rootshell 1.0.17 took WebAssembly out.

if [ "$TERM_PROGRAM" != "a-Shell" ]; then
  echo "sidestore runs in a-Shell or a-Shell mini (free on the App Store)."
  echo "Open one of them, then run this line in its terminal:"
  echo "  curl -fsSL https://raw.githubusercontent.com/prsevend/sidestorewasm/main/install.sh | sh"
  exit 0
fi

DOCS="$HOME/Documents"
REPOSITORY="prsevend/sidestorewasm"
BRANCH="main"
BUILD_HASH="${SIDESTORE_HASH:-}"
if [ -z "$BUILD_HASH" ]; then
  BUILD_HASH=$(printf '%s\n' "$SIDESTORE_TARBALL" | sed -n 's#.*/\([0-9a-f]\{40\}\).*#\1#p')
fi
if [ -z "$BUILD_HASH" ]; then
  BUILD_HASH=$(curl -fsSL "https://api.github.com/repos/$REPOSITORY/git/ref/heads/$BRANCH" 2>/dev/null \
    | sed -n 's/.*"sha" *: *"\([0-9a-f]\{40\}\).*/\1/p' | head -1)
fi
if [ -z "$BUILD_HASH" ]; then
  BUILD_HASH=$(curl -fsSL "https://github.com/$REPOSITORY/commits/$BRANCH.atom" 2>/dev/null \
    | sed -n 's#.*Commit/\([0-9a-f]\{40\}\).*#\1#p' | head -1)
fi
if [ -n "$BUILD_HASH" ]; then
  TARBALL="${SIDESTORE_TARBALL:-https://codeload.github.com/$REPOSITORY/tar.gz/$BUILD_HASH}"
else
  TARBALL="${SIDESTORE_TARBALL:-https://codeload.github.com/$REPOSITORY/tar.gz/refs/heads/$BRANCH}"
fi
APP="$DOCS/.sidestore/app"
WORK="$DOCS/.sidestore/install"

ok=1
rm -rf "$WORK"
if ! mkdir -p "$WORK" "$DOCS/bin" 2>/dev/null; then
  echo "Cannot write in $DOCS."
  ok=0
fi
if [ "$ok" = 1 ]; then
  echo "Downloading sidestore..."
  curl -fsSL -o "$WORK/sidestore.tar.gz" "$TARBALL" || { echo "The download failed: check the connection and run the line again."; ok=0; }
fi
if [ "$ok" = 1 ]; then
  tar -xzf "$WORK/sidestore.tar.gz" -C "$WORK" || { echo "The download is damaged: run the line again."; ok=0; }
fi
SRC=""
if [ "$ok" = 1 ]; then
  for d in "$WORK"/*/sidestore; do
    [ -f "$d/__init__.py" ] && [ -f "$d/command.py" ] && SRC="$d"
  done
  [ -n "$SRC" ] || { echo "The download holds no sidestore."; ok=0; }
fi
if [ "$ok" = 1 ]; then
  rm -rf "$APP.old"
  [ -d "$APP" ] && mv "$APP" "$APP.old"
  mkdir -p "$APP" && mv "$SRC" "$APP/sidestore" && cp "$APP/sidestore/command.py" "$DOCS/bin/sidestore" && chmod 755 "$DOCS/bin/sidestore" || ok=0
  if [ "$ok" = 1 ]; then
    rm -rf "$APP.old"
  else
    echo "Could not put sidestore in place."
    [ -d "$APP.old" ] && rm -rf "$APP" && mv "$APP.old" "$APP"
  fi
fi
rm -rf "$WORK"
if [ "$ok" = 1 ]; then
  if [ -n "$BUILD_HASH" ]; then
    printf '%s\n' "$BUILD_HASH" > "$DOCS/.sidestore/build-hash"
  else
    rm -f "$DOCS/.sidestore/build-hash"
  fi
  # The pairing tool older a-Shell builds kept here; the store's own files stay.
  rm -rf "$DOCS/sidestore/pair.py" "$DOCS/sidestore/page.html" "$DOCS/sidestore/pairing"
  python3 "$DOCS/bin/sidestore" --version
  echo "Installed. Type sidestore and press Return to open the store."
fi
