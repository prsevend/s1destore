#!/bin/sh
# sidestorewasm — BariStore's rootshell build, installed as `sidestore`.
#
# Paste this into rootshell (iOS 27+) or any POSIX shell:
#   sh -c "$(curl -fsSL https://raw.githubusercontent.com/prsevend/sidestorewasm/main/install.sh)"
#
# BariStore's page is a WebAssembly program: rootshell runs those, the program
# serves the page on this iPhone's loopback and Safari opens it. This is that
# program (BariStore for rootshell, MIT, github.com/barismd/BariStore, v1.2.4),
# because rootshell ships neither python3 nor busybox httpd: a shell script
# cannot serve a page there, a Wasm program can.
#
# It downloads into ~/sidestorewasm (override with SIDESTORE_DIR=/some/path)
# and sets up the `sidestore` command the way BariStore sets up `baristore`: a
# function in ~/.rootshellrc. Run it again to update.

set -u

VERSION=1.2
OWNER=barismd
TAG=v1.2.4
WASM_URL="https://github.com/$OWNER/BariStore/releases/download/$TAG/baristore.wasm"
WASM_SIZE=4380814
DIR=${SIDESTORE_DIR:-$HOME/sidestorewasm}
WASM=$DIR/sidestore.wasm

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

# The one line that redraws while the download runs.
progress() {
  [ -n "$FANCY" ] || return 0
  printf '\r\033[2K  \033[2m%s\033[0m' "$1"
}

# rootshell's shell ends a quoted word at the " inside ${x#"$y"/}, so the
# pattern is unquoted here: $HOME has no character % or # takes for a pattern.
shown=$DIR
case $shown in
  "$HOME"/*) shown="~/${shown#$HOME/}" ;;
esac

mkdir -p "$DIR" 2>/dev/null || trouble "Can't write in $shown: run the line with sudo, or set SIDESTORE_DIR to a writable folder."

# Some shells' wc pads the count with spaces ("  4380814"): keep only the
# number, so a complete file is not taken for a broken one.
size() {  # $1 a file
  [ -f "$1" ] || { printf 0; return 0; }
  set -- $({ wc -c <"$1"; } 2>/dev/null)
  printf '%s' "${1:-0}"
}

have=$(size "$WASM")
if [ "$have" = "$WASM_SIZE" ]; then
  step ✓ '1;32' "sidestore.wasm is up to date"
else
  progress "Downloading sidestore.wasm (4.4 MB)"
  # curl counts what it wrote itself, the way the phone's curl does.
  got=$(curl -fsSL -o "$WASM.part" -w '%{size_download}' "$WASM_URL" 2>/dev/null) || got=
  case $got in
    '' | *[!0-9]*) got=$(size "$WASM.part") ;;
  esac
  if [ -z "$got" ] || [ "$got" = 0 ]; then
    rm -f "$WASM.part"
    trouble "Couldn't download sidestore.wasm: check the connection and run the line again."
  fi
  if [ "$got" != "$WASM_SIZE" ]; then
    rm -f "$WASM.part"
    trouble "The download stopped before the end ($got of $WASM_SIZE bytes): run the line again."
  fi
  mv "$WASM.part" "$WASM"
  step ✓ '1;32' "sidestore.wasm downloaded into $shown (4.4 MB)"
fi
chmod 755 "$WASM" 2>/dev/null

# `SIDESTORE_NO_RUN=1` stops here, for a test of the download alone.
[ -n "${SIDESTORE_NO_RUN:-}" ] && exit 0

# A quick `--version`: does this shell run the program at all? rootshell
# 1.0.17, build 184 (2026-11-28), took the WebAssembly runtime out of its
# local shell: it runs nothing, and says nothing. BariStore, built the same
# way, stopped installing there on 2026-12-01 and moved to a-Shell.
check=$("$WASM" --version 2>&1) || check=
case $check in
  '' | *'not found'* | *'No such'* | *'denied'* | *'disabled'* | *'Exec format'*)
    trouble "This shell doesn't run sidestore.wasm. rootshell 1.0.17 took the WebAssembly runtime out of its local shell, and BariStore — built the same way — moved to a-Shell on 2026-12-01: use a rootshell that still runs it, or open BariStore's page in a-Shell (free): curl -fsSL https://barismd.github.io/BariStore/install.sh | sh"
    ;;
esac
step ✓ '1;32' "sidestore.wasm runs ($check)"

# ~/.rootshellrc, as BariStore writes its own command there: rootshell reads
# it in every new tab, and a function needs no shebang, no `sh`, and no
# writable bin directory.
_rc="$HOME/.rootshellrc"
_start="# >>> sidestorewasm >>>"
_end="# <<< sidestorewasm <<<"
_kept=
_ours=0
if [ -f "$_rc" ]; then
  while IFS= read -r _line || [ -n "$_line" ]; do
    case $_line in
      "$_start"*) _ours=1 ;;
      "$_end"*) _ours=0 ;;
      *) [ "$_ours" = 1 ] || _kept="$_kept$_line
" ;;
    esac
  done <"$_rc"
fi
[ -n "$_kept" ] && _kept="$_kept
"
if {
  [ -n "$_kept" ] && printf '%s' "$_kept"
  printf '%s (%s)\n' "$_start" "https://github.com/prsevend/sidestorewasm"
  printf 'sidestore() { cd "%s" || return 1; ./sidestore.wasm "$@"; }\n' "$DIR"
  printf '%s\n' "$_end"
} >"$_rc" 2>/dev/null; then
  step ✓ '1;32' "sidestore command set up (in $_rc)"
else
  step ▲ '1;33' "couldn't write $_rc"
fi

# The new function in this tab too, so the next line typed works.
if [ -f "$_rc" ]; then
  . "$_rc" 2>/dev/null || true
fi

# Now: the program serves its page on this iPhone and Safari opens it, the
# way `baristore` does.
printf '\n'
cd "$DIR" || trouble "Can't enter $shown."
step ● '1;36' "starting sidestore.wasm"
./sidestore.wasm "$@"
code=$?
[ "$code" = 0 ] || trouble "sidestore.wasm stopped (status $code): open $shown in Files and run sidestore.wasm there."
