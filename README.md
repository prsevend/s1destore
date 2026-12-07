# sidestore

**An app store for iPhone and iPad that runs inside a-Shell.** It pairs with
the device it runs on, signs apps with your own free Apple ID and installs
them, all on the device itself — no computer, no AltServer, no account of
ours. Python 3, running in [a-Shell](https://apps.apple.com/app/id1473805438)
(or a-Shell mini), with its page in a-Shell's own web view.

<<<<<<< HEAD
This is the **public** channel: the stable release (version 1.4.0-public). The
**beta** channel (the `beta` branch) holds the newest builds.
=======
This is the **public** channel: the stable release (version 1.4.0-public). The
**beta** channel (the `beta` branch) holds the newest builds.

## The website

The project's page is [index.html](index.html) — what it is, how to install
it, and the pictures of the store's own page. It is the repository's front
door.

## The docs

Seven short pages, in [docs/](docs/README.md):

| | |
|---|---|
| [Start here](docs/README.md) | what sidestorewasm is, and where to begin |
| [Install and update](docs/install.md) | the one line, the two channels, updating, removing it |
| [Pairing](docs/pairing.md) | Developer Mode, LocalDevVPN, the pairing code, Wi-Fi |
| [How it works](docs/how-it-works.md) | from the pairing code to the installed app |
| [Commands](docs/commands.md) | everything the terminal takes |
| [The Shortcut](docs/shortcut.md) | refreshing from the Shortcuts app, in the background |
| [When it does not work](docs/troubleshooting.md) | the messages, and what each of them means |
>>>>>>> beta

## Install it

Open a-Shell (or a-Shell mini, both free on the App Store) and run one line:

```sh
curl -fsSL https://raw.githubusercontent.com/prsevend/sidestorewasm/main/install.sh | sh
```

It downloads the branch, puts the store in `Documents/.sidestore/app` and the
`sidestore` command in `Documents/bin` (a-Shell looks for commands there),
<<<<<<< HEAD
and prints `sidestore 1.4.0-public`. Then type `sidestore` and press Return. The
=======
and prints `sidestore 1.4.0-public`. Then type `sidestore` and press Return. The
>>>>>>> beta
store opens its page in a-Shell's web view; the terminal stays behind it and
`quit` in the terminal closes the store.

Run the line again to install the newest build; `sidestore update` does the
same from inside the store. `sidestore updated` shows the running store's
page again (a window that has gone reopens it): an install that finished runs
it by itself. A store whose window was closed stops on its own rather than
holding the port with nothing to show.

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

<<<<<<< HEAD
Two channels exist: `public` (this branch, the stable releases) and `beta`
(the `beta` branch, the newest builds). `sidestore --uninstall` closes the
store and removes it, its settings, its pairing and its command; the apps it
installed stay on the device and the files it exported stay in
`~/Documents/sidestore`.
=======
Two channels exist: `beta` (this branch, the newest builds) and `public` (the
`main` branch, stable releases). `sidestore --uninstall` closes the store and
removes it, its settings, its pairing and its command; the apps it installed
stay on the device and the files it exported stay in `~/Documents/sidestore`.
>>>>>>> beta

Typed in the store's own window: `quit` closes it, `log` prints the report,
`--log` prints the log.

Every log line carries a tag — `[ERROR]`, `[OK]` or `[INFO]` — and the
terminal colours the tag alone: `[ERROR]` is red, `[OK]` green, `[INFO]`
grey. The same log is under Settings › Techy Things › Error Log in the
page, and `sidestore --log` prints the same lines in the terminal.

## Releases

Every push to `beta` or `main` runs the checks and publishes a release named
after the version it holds and its channel: `v1.40-beta.2` on beta,
`v1.4.0-public` on main. The beta release is a pre-release, the public one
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
index.html               The project's website: what it is, and the pictures
study.html               The interface study: SideStore's own page, with demo
                         state (js/data.js) — not what the store serves
docs/                    The documentation (docs/README.md is the index)
artifacts/site/          The pictures the website shows
css/site.css             The website's own stylesheet
css/, js/, assets/       The interface study's stylesheet, script and icons
sidestore/               The store (the a-Shell build, named sidestore)
  page.html              Its page: Browse, My Apps, Settings
  web.py                 The page's server on 127.0.0.1, under a random path
  main.py, install.py    Commands, the checklist, the install step
  pairing/, device/      Pairing, the tunnel, signing
  update.py              The newest build from this repo, swapped in place
install.sh               The line above: download, install, print the version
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
