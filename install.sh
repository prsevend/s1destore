#!/bin/sh
# sidestorewasm: BariStore's store, installed the way BariStore installs it in
# rootshell (docs/install.sh, v1.2.3 — the last build that runs there: 1.0.17
# took the WebAssembly runtime out of rootshell's shell, and 1.2.4 moved to
# a-Shell). MIT, baristore.wasm 4.3 MB, by barismd.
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
URL=https://github.com/barismd/BariStore/releases/download/v1.2.3/baristore.wasm
SIZE=4301110
RC=$HOME/.rootshellrc

shown=$DIR
case $shown in
  "$HOME"/*) shown="~/${shown#$HOME/}" ;;
esac

mkdir -p "$DIR" "$HOME/.baristore" 2>/dev/null || trouble "Can't write in $shown: set SIDESTORE_DIR to a writable folder."

# rootshell looks for commands in ~/bin, and BariStore's command runs its
# program by name: same here, so the bare name resolves.
PATH="$DIR:$PATH"
export PATH

# rootshell holds this tab's ifconfig, curl and mkdir while a program in
# another tab keeps running (a Shortcut opens a tab each time): then only
# `--join` runs, to open the page of the store already running.
if [ -f "$HOME/.baristore/live" ] && [ -f "$WASM" ]; then
  if sidestore.wasm --join install; then exit 0; fi
fi

# Some shells' wc pads the count with spaces ("  4301110"): keep only the
# number, so a complete file is not taken for a broken one.
size() {  # $1 a file
  [ -f "$1" ] || { printf 0; return 0; }
  set -- $({ wc -c <"$1"; } 2>/dev/null)
  printf '%s' "${1:-0}"
}

have=$(size "$WASM")
if [ "$have" = "$SIZE" ]; then
  step ✓ '1;32' "sidestore.wasm is up to date"
else
  step "…" '1;2m' "Downloading sidestore.wasm (4.3 MB)"
  # curl counts what it wrote itself, the way the phone's curl does.
  got=$(curl -fsSL -o "$WASM.part" -w '%{size_download}' "$URL" 2>/dev/null) || got=
  case $got in
    '' | *[!0-9]*) got=$(size "$WASM.part") ;;
  esac
  if [ -z "$got" ] || [ "$got" = 0 ]; then
    rm -f "$WASM.part"
    trouble "Couldn't download sidestore.wasm: check the connection and run the line again."
  fi
  if [ "$got" != "$SIZE" ]; then
    rm -f "$WASM.part"
    trouble "The download stopped before the end ($got of $SIZE bytes): run the line again."
  fi
  mv "$WASM.part" "$WASM" || trouble "Could not put sidestore.wasm in $shown."
  step ✓ '1;32' "sidestore.wasm downloaded into $shown (4.3 MB)"
fi
chmod 755 "$WASM" 2>/dev/null

# `SIDESTORE_NO_RUN=1` stops here, for a test of the download alone.
[ -n "${SIDESTORE_NO_RUN:-}" ] && exit 0

# A quick `--version` first: does this shell run the program at all? rootshell
# 1.0.17 took the WebAssembly runtime out of its local shell, and a shell
# without it runs nothing, and says nothing.
check=$(sidestore.wasm --version 2>&1) || check=
case $check in
  '' | *'not found'* | *'No such'* | *'denied'* | *'disabled'* | *'Exec format'*)
    trouble "This shell doesn't run sidestore.wasm. BariStore needs rootshell 1.0.16 build 177 or newer (it says 'update rootshell first' otherwise), and 1.0.17 took the WebAssembly runtime out of its shell: use a 1.0.16 rootshell, or open BariStore's page in a-Shell (free): curl -fsSL https://barismd.github.io/BariStore/install.sh | sh"
    ;;
esac
# Its answer is "baristore 1.2.3": the name is BariStore's own, so this
# line says only that the program runs; the store prints its version next.
step ✓ '1;32' "sidestore.wasm runs"

# The program's own `install` (the install line's step, not for typing):
# it writes BariStore's `baristore` command in the startup file, and
# reports 1.2.4 as the published build — that one is a-Shell's, not a
# rootshell build. Both are BariStore's names; this line prints and keeps
# only `sidestore`, so its words are kept out of here.
_setup=$(sidestore.wasm install 2>&1) || trouble "sidestore.wasm install failed: ${_setup:-run the line again.}"

# ~/.rootshellrc, as BariStore writes its own command there: one line, so
# rootshell's line-by-line fallback reads it too; `--join` first, so a store
# in another tab is opened instead of started again; ifconfig's output saved
# before the start, because a WebAssembly program cannot run ifconfig itself,
# and pairing reads it for the device's address.
_start='# >>> sidestorewasm >>> (https://github.com/prsevend/sidestorewasm/)'
_end='# <<< sidestorewasm <<<'
_line="sidestore() { cd ~ || return 1; if [ -f .baristore/live ] && \"$WASM\" --join \"\$@\"; then return 0; fi; [ -d .baristore ] || mkdir .baristore; ifconfig > .baristore/ifconfig.txt 2>/dev/null; \"$WASM\" \"\$@\"; }"
_kept=
_ours=0
if [ -f "$RC" ]; then
  while IFS= read -r _line0 || [ -n "$_line0" ]; do
    case $_line0 in
      '# >>> BariStore >>>'* | '# >>> sidestorewasm >>>'*) _ours=1 ;;
      '# <<< BariStore <<<'* | '# <<< sidestorewasm <<<'*) _ours=0 ;;
      *) [ "$_ours" = 1 ] || _kept="$_kept$_line0
" ;;
    esac
  done <"$RC"
fi
[ -n "$_kept" ] && _kept="$_kept
"
if {
  [ -n "$_kept" ] && printf '%s' "$_kept"
  printf '%s\n' "$_start"
  printf '%s\n' "$_line"
  printf '%s\n' "$_end"
} >"$RC" 2>/dev/null; then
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
[ "$code" = 0 ] || trouble "sidestore stopped (status $code): type sidestore in a new rootshell tab, or log its reason with: sidestore.wasm log"
