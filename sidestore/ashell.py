"""What sidestore asks of a-Shell itself, through its own commands (Python's
subprocess runs them in a-Shell; read in holzschu/a-shell, 2026-11-30):

* `internalbrowser URL`: a-Shell's own web view, where the page lives. It
  must: a-Shell keeps running only while it is in front, or while media
  it plays plays (the pairing's Picture in Picture), and Safari would leave
  it in the background with nothing playing.
* `openurl URL`: UIApplication.open, for another app's URL scheme
  (livecontainer://, shortcuts://). a-Shell's web view loads every address
  itself and opens no other app, so the page cannot.
* `pbcopy`: the clipboard (the web view's clipboard API does not work in
  a-Shell's browser; the pairing lab used pbcopy on the device).
* `isForeground`: 0 while this window's scene is in front. Run from one of
  Python's threads it finds no window session and answers 0 every time
  (ExtraCommands.swift: `guard … else { return 0 }`), so it is no proof.

After openurl, a-Shell leaving the front is how sidestore knows the app
opened: the page says when it went hidden (a beacon on visibilitychange),
and a gap in time says iOS stopped a-Shell meanwhile (owner, 1.2.4-alpha.1
and alpha.3: LiveContainer opened, sidestore said it did not)."""

import os
import subprocess
import time


def is_ashell():
    """a-Shell names itself in TERM_PROGRAM (Util/CommandEnvironment.swift),
    a-Shell mini too."""
    return os.environ.get("TERM_PROGRAM") == "a-Shell"


def app_name():
    """The app as the device names it (Files, Settings, Shortcuts): a-Shell
    or a-Shell mini (APPNAME, its bundle name: a-Shell or a-Shell-mini)."""
    return "a-Shell mini" if os.environ.get("APPNAME") == "a-Shell-mini" else "a-Shell"


def _run(args, timeout=10, data=None):
    """The command's exit status, or None outside a-Shell (tests, a
    computer). a-Shell's commands are no files on a PATH: they are run
    through subprocess by name, as `ifconfig` was on the device."""
    if not is_ashell():
        return None
    try:
        return subprocess.run(args, input=data, capture_output=True, timeout=timeout).returncode
    except (OSError, subprocess.SubprocessError):
        return None


def copy(text):
    """Puts `text` on the clipboard; whether it could."""
    return _run(["pbcopy"], data=text.encode()) == 0


def show_page(url):
    """Opens the page in a-Shell's own web view; whether it could."""
    return _run(["internalbrowser", url]) == 0


def _output(args, timeout=5):
    """The line a command prints, or None outside a-Shell (tests, a
    computer) and when it cannot be run: `isForeground` answers with 0 or 1,
    which the exit status does not carry."""
    if not is_ashell():
        return None
    try:
        done = subprocess.run(args, capture_output=True, timeout=timeout)
    except (OSError, subprocess.SubprocessError):
        return None
    return (done.stdout or b"").decode("utf-8", "replace").strip()


def foreground():
    """Whether a-Shell's window is in front: True (it is), False (isForeground
    answered and it is not), None (cannot be told: outside a-Shell, or no
    window session). `isForeground` prints 0 while the window's scene is in
    front (ExtraCommands.swift), and run from the main thread it finds that
    window: serve() asks from its own loop, never from a worker."""
    answer = _output(["isForeground"])
    if answer is None:
        return None
    answer = answer.strip()
    return True if answer == "0" else False if answer == "1" else None


def reopen_store():
    """Runs `sidestore updated`, which brings the a-Shell window back with the
    store's page: the installer calls this when it has finished (a window
    closed mid-install would otherwise leave the page nowhere). Started, not
    waited for: `updated` finds this store and answers at once, and a store
    that had lost its window must not hold this one's task. Whether it could
    start."""
    if not is_ashell():
        return False
    try:
        subprocess.Popen(["sidestore", "updated"], stdin=subprocess.DEVNULL,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return True
    except (OSError, subprocess.SubprocessError):
        return False


def open_url(url, hidden_at=lambda: 0.0):
    """Hands `url` to iOS; whether the app it names opened: within four
    seconds the page went hidden (`hidden_at()`: when it last did, wall
    time), isForeground said a-Shell is not in front, or a-Shell was stopped
    meanwhile."""
    sent = time.time()
    if _run(["openurl", url]) is None:
        return False
    last = time.monotonic()
    for _ in range(16):
        time.sleep(0.25)
        if hidden_at() >= sent:
            return True
        now = time.monotonic()
        if now - last > 1.5 or _run(["isForeground"]) == 1 or time.monotonic() - now > 1.5:
            return True
        last = time.monotonic()
    return hidden_at() >= sent
