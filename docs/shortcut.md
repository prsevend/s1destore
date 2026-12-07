# The Shortcut

The store's page has the recipes (Settings › About › **Shortcuts**), with the
commands ready to copy. This page says what they are for and how to make
them.

A Shortcut is the way to do things with sidestorewasm **without opening the
store**: a refresh that runs every morning while the phone charges, or an app
that starts with JIT, with one tap on the Home Screen.

## What you need

- The **Shortcuts** app (free, on the App Store).
- sidestorewasm installed in a-Shell (see
  [Install and update](install.md)).
- **LocalDevVPN** — every recipe below either connects it first or tells you
  to.

The Shortcuts app runs a-Shell's commands with *Execute Command*:
**Shortcuts › App Actions › Execute Command**, with a-Shell chosen as the app
and the command as the text.

## 1. sidestore on the Home Screen

Opens the store with one tap, like an app of its own.

1. *Execute Command* → `sidestore` → *Show More* › *Open the app*: **Yes**.
2. (Optional) *Connect LocalDevVPN* first, then *Wait: 1 second* — then
   LocalDevVPN needs no tap of its own.
3. Name the shortcut `sidestore`, then ⓘ › **Add to Home Screen**.

While the store is running, the shortcut opens the running one instead of
starting a second.

## 2. Refresh all

Renews every installed app for seven more days, in the background, with no
window in the way.

1. *Connect LocalDevVPN*
2. *Wait: 3 seconds*
3. *Execute Command* → `sidestore refresh` → *Open the app*: **No**
4. (Optional) *Show Result* — sidestore's answer.

It needs Wi-Fi. If Apple asks something only you can answer (which App ID to
use, say), the question waits for the store's page: open the store to answer
it, and the refresh carries on.

## 3. Refresh by itself

Runs *Refresh all* every day, without you thinking about it.

1. Make the *Refresh all* shortcut first.
2. *Automation › New Automation* → **Time of Day**, **Daily** (or *When
   Charger Is Connected*), *Run Immediately*.
3. *Get Network Details* → **Network**: Wi-Fi, **Detail**: Network Name.
4. *If Network Details has any value* → off Wi-Fi, the automation does
   nothing.
5. *Run Shortcut*: **Refresh all**, inside the If.

## 4. Open an app with JIT

Starts an app with the JIT entitlement at once — LiveContainer and most
emulators want it.

1. *Connect LocalDevVPN*
2. *Wait: 3 seconds*
3. *Execute Command* → `sidestore openjit com.example.app` → *Open the app*:
   **Yes**

The bundle identifier is the one shown under *Show App IDs* in My Apps. The
page's Shortcuts sheet can fill it in for you: pick the app there, copy the
command, and paste it into the Shortcut.

## Why the Shortcuts app and not the store's page

Because a Shortcut can run **in the background**, while the store's page
cannot: iOS stops a-Shell when it is not in front, and the Picture in Picture
window is what keeps it alive. A Shortcut that runs a command is enough to
keep a-Shell going for the length of the command ✓ — which is why the recipes
connect LocalDevVPN and wait a moment before the command runs.

## See also

- [Commands](commands.md) — what the commands in the recipes do.
- [Pairing](pairing.md) — what LocalDevVPN is for.
