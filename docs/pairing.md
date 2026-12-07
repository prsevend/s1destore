# Pairing

Before sidestore can sign or install anything, it has to be *paired* with the
device it runs on. This page says what that means, how to do it, and why it
sometimes needs Wi-Fi.

## What pairing is

sidestorewasm runs inside a-Shell on the phone itself. To sign an app, it has
to ask the phone's own **pairing service** for a signature — the service that
Settings › Privacy & Security › Developer Mode uses when you tap *Pair with
…*.

That service only talks to a *pairable host*: a program on the same device
that announces itself over mDNS with a name, listens on a port, and answers
the handshake. sidestorewasm is that program. **The device pairs with
itself.**

## How to do it

1. **Turn on Developer Mode.** Settings › Privacy & Security › Developer
   Mode. On iOS 16 and later the phone asks for a restart — do it, and come
   back. (sidestorewasm cannot turn this on for you: only Settings can.)

2. **Open sidestorewasm** and tap **Pair with sidestore**. The store opens a
   small **Picture in Picture** window over Settings. That window shows a
   six-digit pairing code.

   > The window is not decoration: iOS stops a-Shell when it is not in front,
   > and a Picture in Picture that is playing keeps a-Shell alive in the
   > background. It is also the only way to show the code, since a-Shell
   > cannot post notifications.

3. **Type the code** into Settings. Settings asks for the iPhone's passcode
   as well. The window closes when the pairing has worked, and says *✓
   Paired*.

If the code is wrong, a new one is made and shown; there are three tries
before the run is given up. Tap **Pair with sidestore** again to start over.

## Why it can take a moment

Settings looks for the pairable host by asking mDNSResponder — the system's
own name resolver — who is on the network. a-Shell is not allowed to send
multicast, and iOS refuses the announcement when it is sent that way
(`EHOSTUNREACH`), so sidestorewasm sends it the ways iOS does allow:

- a datagram to the Wi-Fi subnet's **broadcast address**, port 5353;
- a datagram to one of the device's **own Wi-Fi addresses**, port 5353.

mDNSResponder, bound to `*:5353`, takes the records from those, and — while
Settings' Developer Mode page has a question of its own open — answers it.
That is why the entry *Pair with sidestore* appears in Settings at all: the
announcement is what puts it there.

The addresses that do **not** work, and are therefore not tried: the loopback
interface's own addresses (`127.0.0.1`, `::1`, `fe80::1%lo0` — the records
are tied to the interface they came in on, and Settings cannot reach a host on
`lo0`), LocalDevVPN's `10.7.0.1`, and the cellular, ipsec, `utun` and `awdl`
interfaces. Everything has to come in over **Wi-Fi**.

So: sidestorewasm on Wi-Fi, with the device on the same Wi-Fi, and the pairing
appears within a second or two.

## LocalDevVPN

LocalDevVPN (free, on the App Store) is the tunnel. It gives the phone an
address on `10.7.0.1` that leads back to the device's own services: the
pairing service answers there, on port 49152 by default.

- Open LocalDevVPN and tap **Connect** before pairing, and keep it connected
  while sidestore signs or installs.
- If the phone is on mobile data, LocalDevVPN still carries the connection,
  but the device's own services refuse requests that did not come over
  Wi-Fi. So **installing and refreshing want Wi-Fi**; reading the catalog,
  exporting a file and looking at the page work anywhere.

## When it does not work

| What you see | What it means |
|---|---|
| *Pair with sidestore* is not in Settings | Developer Mode is off, or the announcement did not arrive: check Wi-Fi, and that sidestorewasm is running. |
| The code is refused | A wrong code: a new one is made and shown. After three tries the run stops — tap **Pair with sidestore** again. |
| "Not on Wi-Fi. Join Wi-Fi and try again." | The phone is on mobile data. |
| "LocalDevVPN is not connected. Open it and tap Connect." | The tunnel is off. |
| "The device does not answer through LocalDevVPN. Try again in a moment." | The tunnel is up but the device's pairing service did not answer. Sidestore looks for it on the other dynamic ports, which takes a moment; try again. |

More in [When it does not work](troubleshooting.md).

## The pairing file

Once paired, the record is kept in `~/Documents/.sidestore/state` and the
device stays paired for good. **Settings › Privacy & Security › Developer
Mode › Pairing Options** still shows the pairing; the page can export the
pairing file (Settings › Export Pairing File) if you want to keep a copy or
move it to another device.

To pair a second device (an iPad, say), use the same store on it — the pairings
are per device.

## See also

- [How it works](how-it-works.md) — what happens after the pairing.
- [The Shortcut](shortcut.md) — connecting LocalDevVPN from a Shortcut.
