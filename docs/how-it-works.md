# How it works

What s1destore actually does, from the moment you tap *Install* to the
moment the app is on the phone. Every step runs on the device, in a-Shell.
The one place it leaves the phone is Apple: signing in, asking Apple who you
are, and asking Apple for an App ID and a profile. There is no server of ours
in any of it.

## The parts

| Part | Where | What it does |
|---|---|---|
| the page | a-Shell's web view | Browse, My Apps, Settings, the store's interface |
| the server | `~/Documents/.sidestore/app`, Python | the work: pairing, signing, installing |
| the tunnel | LocalDevVPN | carries the connection to the phone's own services |
| the store | `~/Documents/.sidestore/state` | the settings, the certificates, the pairing, the log |

The page and the server talk over the device's own loopback, on a port and a
path that change from run to run (they are written to `running` in the state
folder, so a page that was left open finds the store again). Nothing listens
outside the device.

## Installing an app

1. **The page asks.** You tap *GET* on an app in Browse (or *+* to add an IPA
   of your own). The page sends the request to the server.

2. **The server gets a job.** It opens the tunnel to the device's pairing
   service (LocalDevVPN, `10.7.0.1`), and asks Apple who you are: your Apple
   ID, your team, and the device's UDID, the last one from the pairing.

3. **Apple is asked what it will give.** The server calls Apple's portal and
   asks for a *shared* set of App IDs, the IDs the apps need. This is the
   step that can ask you a question (an App ID that is taken, or two apps that
   want the same one), and the question is shown in the page as a sheet.

4. **The app is downloaded.** The IPA comes from the source it was listed in
   (Apple's own catalog, a source you added, or a sidestore release) and is
   kept in `~/Documents/.sidestore/state/ipas`.

5. **The app is signed.** s1destore signs the app itself, on the device:
   it makes the App ID, asks Apple for the profile, signs the bundle with the
   certificate it made for your team, and puts the profile in. The progress
   is shown in the page (and, if you asked for it, in a Picture in Picture
   window).

6. **The app is installed.** The signed IPA is uploaded to the device's
   installation service over the same tunnel, and iOS puts the app on the
   Home Screen.

7. **It is remembered.** The store writes down what it installed, with which
   certificate, until when, and which App IDs the app uses, so My Apps can
   show it and refresh it later.

### The limits of a free Apple ID

- **Three apps** at a time are signed by one free Apple ID.
- Each certificate is good for **seven days**.

s1destore keeps an eye on both: My Apps shows the days each app has left,
and *Refresh all* renews them before they run out. When a free Apple ID has
signed three apps, s1destore says so and stops, rather than signing an app
that Apple would refuse.

### App IDs

An App ID is the name a signed app carries (it is often the app's bundle
identifier, but it can be different). s1destore asks Apple for the App IDs
it needs, and shows them under **Show App IDs** in My Apps, they are only
asked for when you want to see them, not at start-up.

## Refreshing

A refresh is the same work, without the download: the profiles are renewed,
and an app whose certificate is nearly over is signed again.

- **Refresh all** renews the profiles for every installed app.
- **The pill on an app** refreshes that one app, quietly: no sheet, no
  waiting, the pill fills as the work goes and turns green when it is done.
- If it fails, the page says what went wrong and offers **Retry**.

## The tunnel, in one paragraph

LocalDevVPN gives the phone an address (`10.7.0.1`) that leads back to the
device's own pairing service. The store connects there, asks the device to
pair (that is the *pairing* step, once), and afterwards uses the same route
for signing and installing. The device's services refuse requests that did
not come over Wi-Fi, so installing and refreshing want Wi-Fi. The port the
pairing service listens on is normally 49152, but iOS sometimes takes it to
another dynamic port; sidestore looks for it there too, and remembers where it
found it.

## What is stored where

| Where | What |
|---|---|
| `~/Documents/.sidestore/state` | settings, pairing record, certificates, App IDs, the installed apps, the log |
| `~/Documents/.sidestore/state/ipas` | the IPAs it downloaded, so a refresh does not download again |
| `~/Documents/.sidestore/state/icons` | the app icons it fetched, made small |
| `~/Documents/sidestore` | what you exported: pairing files, IPAs |

The Apple ID password is used while signing and is never written down.

## The log

Every line the store writes carries a tag:

```
[INFO]  store: sidestore 1.40-beta.2 (hash 19f794)
[OK]    device: the pairing service answers on 49213
[INFO]  task: Asking Apple for new profiles
[OK]    profiles: 4 renewed
[ERROR] install: LiveContainer: the app is already installed
```

`[ERROR]` is red, `[OK]` green, `[INFO]` grey, in the terminal and in the
page (Settings › Techy Things › **Error Log**). `sidestore --log` prints the
same lines; `sidestore log` prints the diagnostics report instead.

## See also

- [Pairing](pairing.md), the step everything else waits for.
- [Commands](commands.md), the terminal's side of all this.
- [The Shortcut](shortcut.md), refreshing without opening the store.
