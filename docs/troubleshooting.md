# When it does not work

The messages the store gives, what they mean, and what to do about them. The
log behind any of them is one command away:

```sh
sidestore --log
```

and the same log is in the page, under Settings › Techy Things › **Error
Log**.

## The device

| Message | What it means | What to do |
|---|---|---|
| Not on Wi-Fi. Join Wi-Fi and try again. | The phone is on mobile data. The device's own services refuse those requests. | Join a Wi-Fi network and try again. |
| LocalDevVPN is not connected. Open it and tap Connect. | The tunnel is off. | Open LocalDevVPN and tap **Connect**. |
| No connection to the device. Join Wi-Fi and connect LocalDevVPN. | Neither the Wi-Fi nor the tunnel was there when the store checked. | Turn both on. |
| The device does not answer through LocalDevVPN. Try again in a moment. | The tunnel is up, but the device's pairing service did not answer. | Try again in a moment: sidestore looks for the service on the other dynamic ports too, and that takes a moment. |
| This device is not paired yet. | The pairing was never done, or was removed. | Pair it: [Pairing](pairing.md). |
| This device's UDID is unknown. Pair again. | The pairing record is gone or incomplete. | Pair again. |

## The Apple ID

| Message | What it means | What to do |
|---|---|---|
| Apple did not accept the saved sign-in. | The saved session expired or was refused. | Sign in again, in the page (Settings › Apple ID). |
| This Apple ID has no developer team. | The account is not free, and has no team of its own. | Use a free Apple ID, or an enterprise certificate. |
| Apple ID password is incorrect. | A wrong password. | Try again. |
| (Apple's own answers about App IDs) | Two apps want the same App ID, or an App ID is taken. | The page asks you which one to use; answer it in the sheet. |

## The device limit

A free Apple ID signs **three** apps at a time, each for **seven days**.

| Message | What to do |
|---|---|
| This device already has 3 apps signed with this Apple ID. | Refresh one of the three, or remove one, before installing another. My Apps shows which ones and when they run out. |
| The app is already installed. | Use **Refresh** (the pill on the app) rather than installing it again. |

## Installing

| Message | What it means | What to do |
|---|---|---|
| sidestore did not install this app. | The device refused the install. | Check the log (`sidestore --log`) for the line just before it; usually the app was signed with a certificate that has run out. |
| Its source does not offer that track. | The source has changed: the version asked for is gone. | Pick another version of the app. |
| The IPA this app was installed from is gone. | The store's copy was deleted. | Add the IPA again (*+* in My Apps), or install it from its source. |
| Cancelled. | You answered "Cancel" to a question. | — |

## The store itself

| Message | What it means | What to do |
|---|---|---|
| sidestore does not answer. | The server is not there — a-Shell was stopped, or the store was closed. | Run `sidestore` again. |
| The store's window shows a white page. | The page could not load. | Close the window and run `sidestore` again. |
| The page works but nothing installs. | The tunnel is off, or the phone is on mobile data. | Connect LocalDevVPN, join Wi-Fi. |

## The Picture in Picture window

The window that shows the pairing code is a video of a canvas, and iOS does
not always show that video (an iPad, in particular, may show an empty grey
window). sidestore notices and switches the window over to a WebRTC loopback,
which iOS does show; if it still does not, the pairing code is in the store's
page as well, and the store's log says what it saw.

## The build itself

| Message | What it means | What to do |
|---|---|---|
| Another channel: … Type 'sidestore update beta' to switch to it. | You are on one channel and the other has something newer. | Run the command it names, if that is what you want. |
| the branch holds sidestore 1.4.0, which this build cannot read: install the new one by hand | The build you are running is too old to read the new version's name. | Install the new build by hand: the line in [Install and update](install.md). |
| The device does not answer through LocalDevVPN (during an update) | The updater talks to the device too. | Connect LocalDevVPN and try again. |

## Still stuck?

- `sidestore log` prints the diagnostics report: what the store is, how it was
  installed and what it can see. It is the first thing to paste into an
  issue.
- `sidestore --log` prints the log with its tags: `[ERROR]` red, `[OK]` green,
  `[INFO]` grey.
- The [repository](https://github.com/prsevend/sidestorewasm) has the issues,
  and the releases.
