#!/bin/sh
# sidestorewasm: the store rootshell runs, named sidestore. It is BariStore
# 1.2.3 — the last build rootshell runs (1.0.17 took the WebAssembly runtime
# out of its shell; 1.2.4 moved to a-Shell) — with its own name replaced by
# "sidestore", letter for letter, so its splash, its page and its own command
# read sidestore. MIT, by barismd. The program is sidestore-v1.2.3-idle.wasm
# here: the page it serves posts /api/use every 20 s by itself, so BariStore's
# 3-minute idle quit never lands while the page is open.
#
#   sh -c "$(curl -fsSL https://raw.githubusercontent.com/prsevend/sidestorewasm/main/install.sh)"
#
# Puts the program in ~/bin/sidestore.wasm (where rootshell looks for
# commands), has the program write the sidestore command in ~/.rootshellrc,
# and opens the store in Safari. Run it again to update.
# `SIDESTORE_DIR=/some/path` puts the program elsewhere; `SIDESTORE_NO_RUN=1`
# stops before starting it.

if [ -t 1 ] && [ -z "${NO_COLOR:-}" ] && [ "${TERM:-}" != dumb ]; then
  FANCY=1
else
  FANCY=
fi

# One line per step, as BariStore's own install line prints them.
step() {  # $1 the mark, $2 its colour, $3 the words
  if [ -n "$FANCY" ]; then
    printf '\r\033[2K  \033[%sm%s\033[0m %s\n' "$2" "$1" "$3"
  else
    printf '%s %s\n' "$1" "$3"
  fi
}
trouble() { step ✗ '1;31' "$1" >&2; exit 1; }

cd ~ || exit 1

DIR=${SIDESTORE_DIR:-$HOME/bin}
WASM=$DIR/sidestore.wasm
URL=https://raw.githubusercontent.com/prsevend/sidestorewasm/main/sidestore-v1.2.3-idle.wasm
SIZE=4301110
RC=$HOME/.rootshellrc
STATE=$HOME/.sidestore

# The program keeps its pairing, its apps and its ifconfig in ~/.sidestore.
# An install from before the rename kept them in ~/.baristore: move that
# folder over before anything is created, so nothing has to be paired again.
if [ -d "$HOME/.baristore" ] && [ ! -d "$STATE" ]; then
  mv "$HOME/.baristore" "$STATE" 2>/dev/null
fi

shown=$DIR
case $shown in
  "$HOME"/*) shown="~/${shown#$HOME/}" ;;
esac

mkdir -p "$DIR" "$STATE" 2>/dev/null || trouble "Can't write in $shown: set SIDESTORE_DIR to a writable folder."

# rootshell runs a command it finds by name in ~/bin, as BariStore's own
# command does: the program is never named by path.
PATH="$DIR:$PATH"
export PATH

# What is installed is remembered by a marker file, not by reading the
# program back: rootshell's shell runs a script line by line.
if [ -f "$WASM" ] && [ -f "$STATE/installed-v1.2.3-idle" ] && [ "$({ wc -c <"$WASM"; } 2>/dev/null)" -eq "$SIZE" ] 2>/dev/null; then
  step ✓ '1;32' "sidestore.wasm is up to date"
else
  step "…" '1;2m' "Downloading sidestore.wasm (4.3 MB)"
  got=$(curl -fsSL -o "$WASM.part" -w '%{size_download}' "$URL" 2>/dev/null) || got=
  case $got in
    '' | *[!0-9]*) got=$({ wc -c <"$WASM.part"; } 2>/dev/null) ;;
  esac
  if [ -z "$got" ] || [ "$got" = 0 ]; then
    rm -f "$WASM.part"
    trouble "Couldn't download sidestore.wasm: check the connection and run the line again."
  fi
  if ! [ "$got" -eq "$SIZE" ] 2>/dev/null; then
    rm -f "$WASM.part"
    trouble "The download stopped before the end ($got of $SIZE bytes): run the line again."
  fi
  mv "$WASM.part" "$WASM" || trouble "Could not put sidestore.wasm in $shown."
  : >"$STATE/installed-v1.2.3-idle"
  step ✓ '1;32' "sidestore.wasm downloaded into $shown (4.3 MB)"
fi
chmod 755 "$WASM" 2>/dev/null

# `SIDESTORE_NO_RUN=1` stops here, for a test of the download alone.
[ -n "${SIDESTORE_NO_RUN:-}" ] && exit 0

# A quick `--version` first: does this shell run the program at all?
check=$(sidestore.wasm --version 2>&1) || check=
case $check in
  '' | *'not found'* | *'No such'* | *'denied'* | *'disabled'*)
    trouble "This shell doesn't run sidestore.wasm: it needs rootshell 1.0.16 build 177 or newer, and 1.0.17 took the WebAssembly runtime out of its shell: update rootshell to a build that runs WebAssembly, and run the line again."
    ;;
esac
step ✓ '1;32' "sidestore.wasm runs"

# The command, written by the program itself — `sidestore.wasm install`, the
# step BariStore's own install line runs. A WebAssembly program writes
# ~/.rootshellrc where this shell may not: that file is rootshell's.
sidestore.wasm install

# The new command in this tab too, then the store: the program serves its
# page on this iPhone and Safari opens it. Without the command (the write
# above failed), the program runs here directly, which opens it just the same.
printf '\n'
# A `.` on a file that is not there ends a non-interactive shell, so look
# first: without the file the program runs here instead, below.
if [ -f "$RC" ]; then
  . "$RC" 2>/dev/null || true
fi
if type sidestore >/dev/null 2>&1; then
  sidestore
else
  sidestore.wasm
fi
code=$?
if [ "$code" != 0 ]; then
  step ✗ '1;31' "sidestore stopped (status $code): its log:" >&2
  sidestore.wasm log
  exit 1
fi
