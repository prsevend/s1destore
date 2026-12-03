# sidestorewasm

BariStore's store page, wearing SideStore's interface.

BariStore is a ~4 MB WebAssembly program that runs inside the rootshell terminal
app and serves its store as a web page Safari opens. Its UI is its own; this
folder replaces that page with a SideStore-shaped one — same tab bar, same
featured card, same lavender app rows and green `7 DAYS` pills, same News cards,
same grouped Settings — written as plain CSS instead of UIKit.

It also carries the two idle mechanisms the stores actually use: BariStore's own
`/api/use` heartbeat, and siboot's silent-audio keepalive.

```
sidestorewasm/
├── index.html          News · Browse · My Apps · Settings, sheets, idle overlay
├── css/sidestore.css   SideStore's look: tokens, tab bar, cards, rows, switches
├── js/data.js          Bundled demo store (sources, featured app, apps, news)
├── js/app.js           Rendering, installation, /api/use, idle + keepalive
├── assets/icons/       App and source icons, from each project's own repository
├── sidestore-v1.2.3-idle.wasm  The program: serves the page, posts /api/use by itself
├── sidestore           Serve this folder and run the install command
├── install.sh          One-command download (what the line below runs)
└── README.md
```

No build step, no dependencies, no network calls except `POST /api/use` to the
host that served the page.

## Run it

One command, from anywhere on the device:

```sh
sh -c "$(curl -fsSL https://raw.githubusercontent.com/prsevend/sidestorewasm/main/install.sh)"
```

It is BariStore 1.2.3 — the last build rootshell runs (MIT, 4.3 MB; 1.2.4 moved
to a-Shell) — with its own name replaced by `sidestore`, letter for letter:
`BariStore` and `sidestore` are both nine bytes, so the replacement keeps every
length and offset the same. That is why the program's own splash reads
`sidestore 1.2.3` and `▶ Open sidestore`, and why its page's title does too.
The program is in this repository, `sidestore-v1.2.3-idle.wasm`, and the line
downloads it from there. The build is stock BariStore 1.2.3 except for one line
added to the page it serves: that page posts `/api/use` every 20 s by itself, so
the 3-minute idle quit never lands (see “Idling longer” below).

Both spellings are replaced, upper and lower case, so
the program's own state folder is `~/.sidestore`, the command it writes is
`sidestore()`, and every line it prints says sidestore.

Its page is WebAssembly, and rootshell used to run these: the program serves the
page on this iPhone's loopback and Safari opens it. Nothing else can do that —
the shell ships no `python3`, no `busybox httpd` and no `sh` for a script — so
this install runs the program rather than pretending a shell script could serve a
page there.

One thing changed under it: **rootshell 1.0.17, build 184 (2026-11-28), took the
WebAssembly runtime out of its local shell.** A shell with the runtime runs the
program; one without runs nothing and says nothing, which is what "it does
nothing" looks like. BariStore, built the same way, stopped installing on
rootshell on 2026-12-01 and moved to a-Shell.

So the line checks before it sets anything up: it runs `sidestore.wasm --version`
and stops with the reason, instead of leaving a `sidestore` command that cannot
work, when the shell does not run it. On a rootshell that does, it installs and
opens the store as described below.

It follows BariStore's own rootshell installer, line by line. It downloads the
program into `~/bin` as `sidestore.wasm` (override with `SIDESTORE_DIR=/some/path`),
where rootshell looks for commands and where the bare name `sidestore.wasm`
resolves; and it checks the byte count.

Nothing is read back, and the startup file is not written here either:
rootshell's shell prints such a write and then fails on it (`couldn't write
…/.rootshellrc`), and the tab then has no `sidestore` command at all. BariStore
never writes that file from a shell — its program does, in its own install step
— so this line runs `sidestore.wasm install`, which is the step BariStore's own
line runs, and sources what it wrote. When the file is not there, the program
runs in the tab directly, which opens the store just the same. What is
installed is a marker file, `~/.sidestore/installed-v1.2.3`.

Then it writes `sidestore` there the way BariStore writes its own command — one
line, so rootshell's line-by-line fallback reads it too:

```sh
sidestore() { cd ~ || return 1; if [ -f .sidestore/live ] && sidestore.wasm --join "$@"; then return 0; fi; [ -d .sidestore ] || mkdir .sidestore; ifconfig > .sidestore/ifconfig.txt 2>/dev/null; sidestore.wasm "$@"; }
```

Three details in it are the ones that matter on a device. `--join` first: when a
store already runs in another rootshell tab (a Shortcut opens one each time),
rootshell holds the new tab's `mkdir` and `ifconfig` until that one ends, so the
command opens the running store's page instead of starting a second one.
`ifconfig`'s output saved before the start: a WebAssembly program cannot run a
command, and the program reads `~/.sidestore/ifconfig.txt` for whether the device
is on Wi-Fi and for the address pairing announces. And the program by name
(`sidestore.wasm`), never by path: rootshell runs a command it finds through
`~/bin` on the path, and a path is handed to `exec` instead.

Then it sources the startup file and runs `sidestore`: the store is served and
opens in Safari, and stays up for as long as the page is open — its page keeps
saying `/api/use` by itself — with ⏻ on its page or Ctrl-C to quit.

Every line says `sidestore`: the install's steps, the store's own splash, its
page, and the command and state folder inside the program. An older
`~/.baristore` is moved to `~/.sidestore` before anything starts, so the
pairing, the apps and the certificate carry over.

BariStore's page is compiled into that program, so the page in this repository
(the SideStore-styled one described below) is not what the command opens: it is
the interface study it was built from, and any static server serves it where
one exists.

There is a `sidestore` command next to the page. It serves this folder on
`127.0.0.1:8787` and opens it — `uiopen` in rootshell, `open`/`xdg-open`
elsewhere:

```sh
./sidestore              # serve + open
./sidestore --port 9000  # another port
./sidestore status       # running?
./sidestore stop         # stop it
./sidestore install      # symlink into the first writable bin dir on PATH
```

`install` picks `${PREFIX}/bin`, then `/var/jb/usr/bin`, `/usr/local/bin`,
`/usr/bin`, `~/bin` — whichever is writable. So on a jailbroken device:

```sh
cd /var/mobile/sidestorewasm
sudo ./sidestore install
sidestore                 # from anywhere
```

It is plain `sh` with no dependencies beyond `python3` (or `busybox httpd` as a
fallback) and opens the URL with the first of `uiopen`, `open`, `xdg-open`,
`termux-open` it finds. It only listens on loopback.

The launcher's small server also answers `POST …/api/use` with **204**, the same
contract BariStore's host has, so the idle keepalive below works locally instead
of switching itself off after one failed request. `/api/use` under a
`/<key>/api/use` path answers too; any other POST gets 405.

Without the launcher, any static server works — the page just stops using
`/api/use` once a request fails:

```sh
cd sidestorewasm
python3 -m http.server 8000
# open http://localhost:8000
```

Or serve it from the Wasm host: the host needs to serve this directory at its
store URL, exactly where it served its own page. The page's own addresses are
relative, so it also works under BariStore's random `/<key>/` path.

## Where the SideStore pieces came from

| SideStore (UIKit) | Here (CSS) |
| --- | --- |
| `TabBarController` | `.tabbar` / `.tab` — News, Browse, My Apps, Settings; SF-ish inline SVGs, purple active tint |
| `FeaturedViewController` | `.featured` — amber-tinted card, `FREE` badge, caption, screenshot strip |
| `BrowseViewController` | `.banner` rows with a centred subtitle under each, plus a search field behind the nav magnifier |
| `AppBannerView` | `.banner`, `.icon`, `.pill-free` (navy pill in both themes, like SideStore) |
| `PillButton` | `.btn-primary`, `.btn-activate`, `.expiry`, `.updates-pill` |
| `MyAppsViewController` | `.large-title`, `.updates-pill`, Active rows with purple gradient, Inactive rows with `ACTIVATE` |
| `NewsViewController` | `.news-card` — tinted header block, body, art, date |
| `SettingsViewController` | `.group` / `.row` / `.switch` / `.select` — iOS grouped inset list |
| App detail sheet | `.sheet` — slides up with a grabber, install pill, screenshots, info grid, changelog |

Design notes:

- Tint is SideStore's own `#A405FA` (from `sidestore.io/apps-v2.json`), with
  `#B45CFF` for links and the active tab.
- Dark mode is the default; `data-theme="light"` gives the white page with
  lavender rows and the cream featured card. **Settings › Appearance** switches
  between Automatic, Dark and Light, and Automatic follows
  `prefers-color-scheme`.
- Type is the system stack (`-apple-system` → SF Pro in Safari).
- Screenshot tiles are drawn in CSS, not shipped as images: nothing to download,
  nothing to break offline.
- Above 520 px the page is centred in a phone-sized frame; on a phone it is
  full-bleed.

## Idling longer: the real mechanisms

### 1. BariStore's `/api/use` (copied from v1.2, `src/web.rs`)

```rust
const IDLE: Duration = Duration::from_secs(180);

// A tap or a key on the page (sent at most every 20 s): in use.
("POST", "/api/use") => { used(); ... }
```

`quit_when_idle` wakes every 5 s, counts a running task as use, and ends the
store once `LAST_USE` is 180 s old. **Nothing else resets that timer** — a page
that never posts `/api/use` gets quit 3 minutes after the last tap, whatever its
own clock says.

**The program's page now posts it by itself.** `sidestore-v1.2.3-idle.wasm` is
the same build with one line added to the page it serves:
`setInterval(using, 20000)` at boot, before the first `/api/state`. `using()` is
BariStore's own `/api/use` poster, so the store counts as in use at least every
20 s and the 3-minute quit never lands while the page is open. A long signing
certificate, team or App IDs load is no longer cut off, and no tap is needed. A
page closed or hidden stops posting; ⏻ on the page and Ctrl-C still quit.

So this page:

- POSTs `api/use` (relative, so it works under `/<key>/`) on every tap, key or
  scroll, throttled to one every 20 s — exactly BariStore's own rule;
- while the chosen idle timeout is longer than 3 minutes (or **Never**), it
  keeps POSTing every 20 s while visible, so the 3-minute quit never lands;
- stops on **Quit session**, on the idle overlay, and whenever the page is
  hidden — no timers and no requests in the background;
- switches itself off after one non-OK answer, so a plain static server doesn't
  get a stream of failed requests.

| Setting | Idle before the session ends | `/api/use` |
| --- | --- | --- |
| 3 minutes (BariStore) | 180 000 ms | on each tap only |
| 15 minutes | 900 000 ms | every 20 s while visible |
| **30 minutes (default)** | 1 800 000 ms | every 20 s while visible |
| 1 hour | 3 600 000 ms | every 20 s while visible |
| Never | no idle quit | every 20 s while visible |

Consumption stays low: one `setTimeout` for the page's own clock, one 20 s
interval only while visible and only for windows over 3 minutes, and a 30 s
repaint. Nothing runs when hidden; elapsed time is worked out from a single
timestamp on return. Optional `navigator.wakeLock` only with **Keep screen
awake**.

The page also announces `{type:"session.keepalive", idleMs}` on boot/resume/
change (via `postMessage`, a `CustomEvent` and `window.BariStore.session()`), so
a host that would rather enforce the window itself can. That is extra; `/api/use`
is the part BariStore already understands.

### 2. siboot's keepalive (copied from `minis/src/keepalive.rs`)

siboot keeps Open Minis alive behind Settings while pairing by playing silence
through the host's background audio:

- `PAIRING_SECONDS = 16 * 60` — sixteen minutes;
- an 8 kHz, 8-bit unsigned mono PCM WAV, every sample `0x80`, ~470 KB a minute;
- replayed if the player stops.

**Settings › Background keepalive** generates the same WAV (7.7 MB, in memory),
loops it through an `<audio>` element, and resumes it when the page comes back
to the front. It is off by default: it only helps a host that keeps background
audio (Open Minis did; rootshell uses Location Diary Mode instead), and it costs
battery. It has to start from a tap, so a page opened with it already on waits
for the first tap.

## Actions

- Tabs switch screens; Browse has search, sources and app detail.
- **Install** adds the app to My Apps with a 7-day profile; **Activate** on an
  expired row signs it again; **Refresh All** renews every active profile
  without re-downloading anything (as BariStore does).
- Settings persists appearance, idle timeout, keep-awake and keepalive in
  `localStorage`.
- State is demo state: `js/data.js` is the bundled stand-in for the Wasm side.
  Replace the reads with host calls to drive the same views from real data.

## Not included

- No signing, pairing or Apple ID logic — that stays in the host.
- No service worker: the page's only runtime assets are the bundled icons, and
  caching is the host's call.
- Screenshots and app metadata are illustrative; publisher URLs are not
  downloaded from this page.

BariStore is MIT, by [barismd](https://github.com/barismd/BariStore). SideStore
is AGPL-3.0, by the SideStore team. siboot is by
[FrizzleM](https://github.com/FrizzleM/siboot). This is an interface port, not
affiliated with any of them or with Apple.
