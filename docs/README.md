# s1destore, the docs

**s1destore** is a sideloader for iPhone and iPad that runs inside
[a-Shell](https://apps.apple.com/app/id1473805438) (or a-Shell mini). It pairs
the device with itself, signs apps with your own free Apple ID and installs
them, no computer, no AltServer, and no account of ours anywhere in the
middle. Its command is `sidestore`.

## Start here

| | |
|---|---|
| [Install and update](install.md) | The one line, the two channels, updating, removing it. |
| [Pairing](pairing.md) | Developer Mode, LocalDevVPN, the pairing code, and why Wi-Fi matters. |
| [How it works](how-it-works.md) | From the pairing code to the installed app, step by step. |
| [Commands](commands.md) | Everything the terminal takes, and what it answers. |
| [The Shortcut](shortcut.md) | Refreshing from the Shortcuts app, in the background. |
| [When it does not work](troubleshooting.md) | The messages, and what each of them means. |

The same pages, laid out for reading, are on the site:
<https://prsevend.github.io/s1destore/docs/>. They are built from the
Markdown in this folder, so the two say the same thing.

## The short version

1. Install [a-Shell](https://apps.apple.com/app/id1473805438) (free).
2. In a-Shell's terminal, run:

   ```sh
   curl -fsSL https://raw.githubusercontent.com/prsevend/s1destore/main/install.sh | sh
   ```

3. Type `sidestore` and press Return. The store opens in a-Shell's own web
   view.
4. Turn on **Settings › Privacy & Security › Developer Mode**, restart if iOS
   asks, then come back and tap **Pair with sidestore**.
5. Read the code in the little Picture in Picture window, type it in, and
   sidestore pairs the device with itself.
6. Sign in with a free Apple ID, and install what you want.

Full detail: [Install and update](install.md) and [Pairing](pairing.md).

## What it is made of

The store is a page and a small server, both inside a-Shell:

- **the page**, a web view a-Shell opens on the phone, with the store's
  interface: Browse, My Apps, Settings;
- **the server**, a small Python program that listens on the device's own
  loopback, and does the work: pairing, signing, installing, refreshing;
- **the tunnel**, LocalDevVPN, which carries the connection from the store
  to the phone's own pairing service.

Everything the store keeps is in `~/Documents/.sidestore`, which the Files app
does not show. What you save goes to `~/Documents/sidestore`, where Files can
show it.

## The two channels

| Channel | Branch | What it is |
|---|---|---|
| public | `main` | the stable release (`1.4.0-public`) |
| beta | `beta` | the newest builds (`1.40-beta.2`) |

`sidestore update` follows the channel of the build that is running, so a beta
build stays on beta and a public build stays on public. `sidestore update
public` and `sidestore update beta` switch. See
[Install and update](install.md).

## Licence and credits

s1destore is MIT. It is built on [BariStore](https://github.com/barismd/BariStore)
(MIT) by barismd, with ideas from [SideStore](https://sidestore.io) (AGPL-3.0)
and [siboot](https://github.com/FrizzleM/siboot). Not affiliated with Apple or
the SideStore team.
