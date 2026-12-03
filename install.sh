#!/bin/sh
# sidestorewasm: the store rootshell runs, named sidestore. It is BariStore
# 1.2.3 — the last build rootshell runs (1.0.17 took the WebAssembly runtime
# out of its shell; 1.2.4 moved to a-Shell) — with its own name replaced by
# "sidestore", letter for letter, so its splash and page read sidestore. MIT,
# by barismd; the program is in this repository (sidestore-1.2.3.wasm, 4.3 MB).
#
#   sh -c "$(curl -fsSL https://raw.githubusercontent.com/prsevend/sidestorewasm/main/install.sh)"
#
# Puts the program in ~/bin/sidestore.wasm (where rootshell looks for
# commands), the sidestore command in ~/.rootshellrc, and opens the store in
# Safari. Run it again to update. `SIDESTORE_DIR=/some/path` puts the program
# elsewhere; `SIDESTORE_NO_RUN=1` stops before starting it.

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
URL=https://raw.githubusercontent.com/prsevend/sidestorewasm/main/sidestore-1.2.3.wasm
SIZE=4301110
RC=$HOME/.rootshellrc
STATE=$HOME/.baristore

shown=$DIR
case $shown in
  "$HOME"/*) shown="~/${shown#$HOME/}" ;;
esac

mkdir -p "$DIR" "$STATE" 2>/dev/null || trouble "Can't write in $shown: set SIDESTORE_DIR to a writable folder."

# rootshell looks for commands in ~/bin, and the program's page is served on
# loopback: the bare name resolves and the address stays local.
PATH="$DIR:$PATH"
export PATH

# What is installed is remembered by a marker file, never by reading anything
# back: rootshell's shell runs a script line by line, so this line keeps to
# plain ones.
if [ -f "$WASM" ] && [ -f "$STATE/installed-1.2.3" ] && [ "$({ wc -c <"$WASM"; } 2>/dev/null)" -eq "$SIZE" ] 2>/dev/null; then
  step ✓ '1;32' "sidestore.wasm is up to date"
else
  step "…" '1;2m' "Downloading sidestore.wasm (4.3 MB)"
  # curl counts what it wrote itself, the way the phone's curl does.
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
  : >"$STATE/installed-1.2.3"
  step ✓ '1;32' "sidestore.wasm downloaded into $shown (4.3 MB)"
fi
chmod 755 "$WASM" 2>/dev/null

# `SIDESTORE_NO_RUN=1` stops here, for a test of the download alone.
[ -n "${SIDESTORE_NO_RUN:-}" ] && exit 0

# A quick `--version` first: does this shell run the program at all? rootshell
# 1.0.17 took the WebAssembly runtime out of its shell, and a shell without
# it runs nothing, and says nothing.
check=$(sidestore.wasm --version 2>&1) || check=
case $check in
  '' | *'not found'* | *'No such'* | *'denied'* | *'disabled'* | *'Exec format'*)
    trouble "This shell doesn't run sidestore.wasm: it needs rootshell 1.0.16 build 177 or newer, and 1.0.17 took the WebAssembly runtime out of its shell: update rootshell to a build that runs WebAssembly, and run the line again."
    ;;
esac
step ✓ '1;32' "sidestore.wasm runs"

# The command, as BariStore writes its own in ~/.rootshellrc: one line, so
# rootshell's line-by-line fallback reads it too; `--join` first, so a store
# in another tab is opened instead of started again; ifconfig's output saved
# before the start, because a WebAssembly program cannot run ifconfig itself,
# and pairing reads it for the device's address. Written once (the marker),
# so a run again adds no second copy.
_line="sidestore() { cd ~ || return 1; if [ -f .baristore/live ] && \"$WASM\" --join \"\$@\"; then return 0; fi; [ -d .baristore ] || mkdir .baristore; ifconfig > .baristore/ifconfig.txt 2>/dev/null; \"$WASM\" \"\$@\"; }"
if [ ! -f "$STATE/command-1.2.3" ]; then
  {
    printf '%s\n' '# >>> sidestorewasm >>> (https://github.com/prsevend/sidestorewasm/)'
    printf '%s\n' "$_line"
    printf '%s\n' '# <<< sidestorewasm <<<'
  } >>"$RC" 2>/dev/null && : >"$STATE/command-1.2.3"
fi
if [ -f "$STATE/command-1.2.3" ]; then
  step ✓ '1;32' "sidestore command set up (in $RC)"
else
  step ▲ '1;33' "couldn't write $RC"
fi

# The new command in this tab too, so the next line typed works.
. ./.rootshellrc 2>/dev/null || true

# Now, as BariStore's installer ends: the command runs the program, the
# program serves its page on this iPhone, and Safari opens it.
printf '\n'
sidestore
code=$?
if [ "$code" != 0 ]; then
  step ✗ '1;31' "sidestore stopped (status $code): its log:" >&2
  sidestore.wasm log
  exit 1
fi
