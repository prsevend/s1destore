# sidestorewasm

BariStore 1.40-beta.1 — its a-Shell build — with its own name replaced by
`sidestore`: an app store for iPhone and iPad that pairs with the device it
runs on, signs apps with your own free Apple ID and installs them, all on the
device itself. Python 3, running in [a-Shell](https://apps.apple.com/app/id1473805438)
(or a-Shell mini), with its page in a-Shell's own web view.

## Install it

Open a-Shell (or a-Shell mini, both free on the App Store) and run one line:

```sh
curl -fsSL https://raw.githubusercontent.com/prsevend/sidestorewasm/beta/install.sh | sh
```

It downloads the beta branch, puts the store in `Documents/.sidestore/app` and the
`sidestore` command in `Documents/bin` (a-Shell looks for commands there),
and prints `sidestore 1.40-beta.1` with its build hash. Then type `sidestore` and press Return. The
store opens its page in a-Shell's web view; the terminal stays behind it and
`quit` in the terminal closes the store.

Run the line again to install the newest build; `sidestore update` does the
same from inside the store. `sidestore updated` shows the running store's
page again (a window that has gone reopens it): an install that finished runs
it by itself. A store whose window was closed stops on its own rather than
holding the port with nothing to show.

Two channels exist: `beta` (this branch, the newest builds) and `public` (the
`main` branch, stable releases). `sidestore -v` shows which one is running and
`sidestore update` follows it; `sidestore update beta` and `sidestore update
public` switch to one, and `sidestore update --check` only asks what is out
there. `sidestore --uninstall` closes the store and removes it, its settings,
its pairing and its command; the apps it installed stay on the device and the
files it exported stay in `~/Documents/sidestore`.

## Why a-Shell, and not rootshell behind Safari

The store is a page and a server. a-Shell serves the page into **its own** web
view (`internalbrowser`), in the app that runs the server, so the two are in
front together and the page keeps answering while the store works.

Safari leaves the terminal in the background, where iOS suspends it, and the
page then stops answering (`Safari couldn't open the page`, "the server
stopped responding"). That is the rootshell build this folder used to carry:
rootshell 1.0.17 took WebAssembly out, BariStore stopped installing there on
2026-12-01, and siboot moved to a-Shell for the same reason. So this is the
a-Shell build now: same code, same page, renamed to `sidestore`.

## Commands

```sh
sidestore                 open the store
sidestore refresh         refresh every installed app
sidestore update          install the newest build of this build's channel
sidestore update beta     install the newest beta build (or switch to beta)
sidestore update public   install the newest public build (or switch to public)
sidestore update --check  only say what is out there, change nothing
sidestore log             print the diagnostics report
sidestore --log           print the log, with its tags in colour
sidestore -v              show the version, channel and build hash
sidestore --uninstall     remove sidestore, its settings and its command
```

The channel is the branch a build belongs to: `beta` or `public` (`main`).
`sidestore -v` says which one is running, and `sidestore update` follows it
without being told. `sidestore update beta` and `sidestore update public`
pick one instead, so the choice is always the user's; the page says the same
under Settings › Update channel.

Typed in the store's own window: `quit` closes it, `log` prints the report,
`--log` prints the log.

Every log line carries a tag — `[ERROR]`, `[OK]` or `[INFO]` — and the
terminal colours the tag alone: `[ERROR]` is red, `[OK]` green, `[INFO]`
grey. The same log is under Settings › Techy Things › Error Log in the
page, and `sidestore --log` prints the same lines in the terminal.

## Releases

Every push to `beta` or `main` runs the checks and publishes a release named
after the version in `sidestore/__init__.py`: `v1.40-beta.2` on beta,
`v1.3.9-public.1` on main. The beta release is a pre-release, the public one
is the latest. Each release holds the sources as a tarball and the notes of
what changed since the last release of that channel; a push that does not
change the version refreshes the release instead of making a new one.

## What it keeps

Everything is in `~/Documents/.sidestore`, which the Files app does not show:
the pairing record and the pairing file, the signing certificate and App ID,
the installed apps, `running` (the page's port and key, kept across restarts
so a page left open finds the store again), and the log. What you save goes to
`~/Documents/sidestore` (On My iPhone › a-Shell › sidestore), where Files can
show it. Nothing is sent to a sidestore server: the Apple ID password stays on
the device.

## In this repository

```
sidestore/             The store (the a-Shell build, named sidestore)
  page.html            Its page: Browse, My Apps, Settings
  web.py               The page's server on 127.0.0.1, under a random path
  main.py, install.py  Commands, the checklist, the install step
  pairing/, device/    Pairing, the tunnel, signing
  update.py            The newest build from this repo, swapped in place
install.sh             The line above: download, install, print the version
index.html, css/, js/, assets/
                       A SideStore-styled page: the interface study, with
                       demo state (js/data.js) — not what the store serves
```

The store serves BariStore's own page, renamed: it is the page that drives
the real store. The SideStore-styled page here stays the design study it was
built as — any static server shows it (`python3 -m http.server`, for
instance); its state is demo state in `js/data.js`.

## Not included

No remote server: pairing, signing and installing happen on the device. No
shortcuts, no account of ours, nothing to sign up for. BariStore is MIT, by
[barismd](https://github.com/barismd/BariStore); this is that code with the
name and the state folder changed, plus the study page. SideStore is
AGPL-3.0, by the SideStore team; siboot is by
[FrizzleM](https://github.com/FrizzleM/siboot). Not affiliated with any of
them or with Apple.
