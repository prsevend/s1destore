# Commands

Everything the terminal takes. They work in a-Shell's own terminal, and in
the Shortcuts app's *Execute Command* (see [The Shortcut](shortcut.md)).

## The list

```text
sidestore           open the store
sidestore refresh   refresh apps
sidestore openjit APP [universal|legacy|detach]
                    open an app with JIT
sidestore update [beta|public]
                    update sidestore, or switch to that channel
sidestore update --check
                    only say what is out there
sidestore updated   show the store's page again
sidestore log       print the log
sidestore --log     print the log with its tags
sidestore -v        show the version, channel and build hash
sidestore --uninstall
                    remove sidestore, its settings and its command
```

## The ones worth knowing

### `sidestore`

Opens the store: the page in a-Shell's web view, the server behind it. If a
store is already running, this one is told to show its page again instead of
starting a second one.

### `sidestore refresh`

Renews every installed app for another seven days. It works with no store
running (and in the background, where a-Shell gives the output to Shortcuts),
but it wants the tunnel up and the phone on Wi-Fi.

### `sidestore openjit APP`

Starts an app with the JIT entitlement at once — for the apps that need it
(LiveContainer, most emulators). `APP` is the bundle identifier, as it is
shown under *Show App IDs* in My Apps. The second word picks the JIT
mechanism: `universal` (the default), `legacy` or `detach`.

### `sidestore update [beta|public]`

Installs the newest build of the running build's channel, or — with a channel
named — of that one:

```sh
sidestore update          # the channel this build belongs to
sidestore update public   # the public channel
sidestore update beta     # the beta channel
```

The new build is swapped in place and started again; the page comes back by
itself.

`sidestore update --check` says what is out there and changes nothing:

```
sidestore 1.40-beta.2 (hash 19f794) is up to date.
Another channel: sidestore 1.40-beta.2 (hash 36c24e). Type 'sidestore update beta' to switch to it.
```

### `sidestore updated`

Shows the store's page again — for when the window was closed and the store
is still running.

### `sidestore log` and `sidestore --log`

Two different things:

- `sidestore log` prints the **diagnostics report**: what the store is, how it
  was installed, what it can see.
- `sidestore --log` (or `-log`) prints the **log**, with its tags coloured:
  `[ERROR]` red, `[OK]` green, `[INFO]` grey.

The same log is in the page, under Settings › Techy Things › **Error Log**.

### `sidestore -v`

```
sidestore 1.40-beta.2 (hash 19f794)
```

The version, the channel and the first six characters of the commit the build
came from.

### `sidestore --uninstall`

Closes the store and removes it, its settings, its pairing and its command.
The apps it installed stay on the device; the files it exported stay in
`~/Documents/sidestore`.

## In the store's own window

The store's window takes a few words of its own:

| Typed in the window | What it does |
|---|---|
| `quit` | closes the store |
| `log` | prints the diagnostics report |
| `--log` | prints the log, with its tags |

## See also

- [Install and update](install.md) — the line that puts the command in place.
- [When it does not work](troubleshooting.md) — what the answers mean.
