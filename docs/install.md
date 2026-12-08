# Install and update

## What you need

- An iPhone or iPad with iOS 16 or later (Developer Mode, which the pairing
  needs, arrived in iOS 16).
- [a-Shell](https://apps.apple.com/app/id1473805438) or
  [a-Shell mini](https://apps.apple.com/app/id1495419828), both free on the
  App Store. s1destore runs *inside* a-Shell: it is a Python program that
  a-Shell carries, with its page in a-Shell's own web view.
- For the first pairing: **LocalDevVPN** (free, from the App Store), and
  Developer Mode turned on.

Nothing else. There is no computer in the loop, and no account of ours.

## Install

Open a-Shell, and in its terminal run one line:

```sh
curl -fsSL \
  https://raw.githubusercontent.com/prsevend/s1destore/main/install.sh \
  | sh
```

That downloads the store, puts it in `~/Documents/.sidestore/app`, puts the
`sidestore` command in `~/Documents/bin` (a-Shell looks for commands there),
and prints the version it installed. Then:

```sh
sidestore
```

opens the store. The terminal stays behind it; `quit` in the terminal closes
the store.

> If your terminal is not a-Shell's, the line says so and stops, sidestore
> needs a-Shell's own Python, not the system's.

### The beta channel

The line above installs the **public** channel. For the newest builds, use the
`beta` branch instead:

```sh
curl -fsSL https://raw.githubusercontent.com/prsevend/s1destore/beta/install.sh | sh
```

The two channels differ in the version they carry, not in what they do. See
[The two channels](#the-two-channels) below.

## Update

An installed store updates itself:

```sh
sidestore update
```

That installs the newest build **of the channel the running build belongs to**:
a beta build stays on beta, a public build stays on public. To see what is out
there without changing anything:

```sh
sidestore update --check
```

It answers with the version and the build hash it found, and whether that is
newer than the one you are running:

```
sidestore 1.40-beta.2 (hash 19f794) is up to date.
Another channel: sidestore 1.40-beta.2 (hash 36c24e). Type 'sidestore update beta' to switch to it.
```

To move to the other channel:

```sh
sidestore update public
sidestore update beta
```

The store swaps the new build in place and starts it again; the page comes
back by itself.

## Which version am I running?

```sh
sidestore -v
```

```
sidestore 1.40-beta.2 (hash 19f794)
```

The version names the channel and the build; the hash is the first six
characters of the commit the build came from. The page says the same under
**Settings › About › Version**.

## Uninstall

```sh
sidestore --uninstall
```

That closes the store and removes it, its settings, its pairing and its
command. The apps it installed **stay on the device**, and the files it
exported stay in `~/Documents/sidestore`.

## What the installer puts where

| Where | What |
|---|---|
| `~/Documents/.sidestore/app` | the store itself |
| `~/Documents/.sidestore/state` | the settings, the pairing, the certificates, the log |
| `~/Documents/bin/sidestore` | the command |
| `~/Documents/sidestore` | what you save: exported IPAs, pairing files |

`~/Documents/.sidestore` is a dot-folder, which the Files app does not show.
To see what is in it, in a-Shell:

```sh
ls -a ~/Documents/.sidestore
```

## See also

- [Pairing](pairing.md), the first thing to do after installing.
- [Commands](commands.md), everything else the terminal takes.
- [When it does not work](troubleshooting.md), if the line above does not run.
