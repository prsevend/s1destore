"""The `sidestore` command in a-Shell.

    sidestore                 open the store
    sidestore refresh         refresh apps
    sidestore openjit APP     open an app with JIT (its identifier)
    sidestore update          update sidestore
    sidestore updated         show the store's page again (the installer
                              runs it when it has finished)
    sidestore log             print the log
    sidestore --log           print the log with its tags
    sidestore -v              show the version and build hash
    sidestore --uninstall     remove sidestore and everything it keeps

The store runs in the a-Shell window it was started in and shows its page
in that window's own web view (`internalbrowser`). Typed in that window
while it runs: `quit` quits, `log` prints the log. An empty line does
nothing: a Shortcut's Execute Command can send one after the command
(owner, 1.2.4-alpha.1: the store quit the moment it started). A `sidestore`
run again (another window, a Shortcut) finds the running store and shows its
page there; `sidestore refresh` asks it to refresh. As Open Minis's
supervisor did, the store makes its page's listener again when iOS took it
(web.py), and starts again into a new build after an update, at the same
address (the page reloads by itself)."""

import os
import queue
import socket
import sys
import textwrap
import threading
import time

from . import BRANCH, VERSION, ashell, held, state
from .log import log

UPDATED = 75        # main()'s answer when the store is to start again into a new build

USAGE = """sidestore           open the store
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
                    remove sidestore, its settings and its command"""

BOLD, DIM, GREEN, RED, CYAN = "1", "2", "32", "31", "36"
WIDTH = 34          # lines fit the smallest iPhone upright


def say(text=""):
    """A line for the terminal; never fails (a closed window)."""
    try:
        print(text, flush=True)
    except (OSError, ValueError):
        pass


def style(code, text):
    return "\x1b[%sm%s\x1b[0m" % (code, text)


def lines(text, how=None):
    for line in textwrap.wrap(text, WIDTH) or [""]:
        say(style(how, line) if how else line)


# What to set once, before the first start (README and the page say the
# same in more words).
CHECKLIST = [
    "Before you start:",
    "",
    "1. Developer Mode: On",
    "   Settings › Privacy & Security",
    "2. LocalDevVPN: Connect, on Wi-Fi",
    "3. Local Network: Allow",
    "   (when a-Shell asks)",
    "4. Keep a-Shell open while",
    "   sidestore works. Pairing, JIT",
    "   and LiveContainer installs",
    "   keep it running with a",
    "   Picture in Picture.",
]


def read_line():
    """A line typed in the window, None at the input's end."""
    try:
        line = sys.stdin.readline()
    except (OSError, ValueError, KeyboardInterrupt):
        return None
    return line if line else None


def first_start():
    """The checklist, the first time sidestore starts, until Return."""
    seen = state.path("welcomed")
    if os.path.exists(seen):
        return
    for i, line in enumerate(CHECKLIST):
        say(style(BOLD + ";" + CYAN, line) if i == 0 else line)
    say()
    say(style(BOLD, "Press Return to open the store."))
    read_line()
    try:
        state.write_private(seen, b"")
    except OSError:
        pass
    say()


def local_network_first():
    """Before the first pairing: pairing announces sidestore on the local
    network, which iOS lets a-Shell do only once the user allowed it, and
    asks that only while a-Shell is in front (rootshell's issue #10: "no
    route"). So, unpaired and on Wi-Fi, one mDNS question to this device's
    own Wi-Fi address makes iOS ask now; refused, the window says where to
    allow it and waits for Return."""
    from .pairing import flow, netinfo
    if flow.load_record() is not None:
        return
    wifi = (netinfo.discover().get("wifi") or {}).get("addr")
    if not wifi:
        return
    if _ask_local_network(wifi):
        return
    say(style(BOLD + ";" + CYAN, "Local Network"))
    lines("Pairing needs it: tap Allow, or turn it on in Settings › Privacy & Security › Local Network.")
    say()
    say(style(BOLD, "Then press Return."))
    read_line()
    if _ask_local_network(wifi):
        log.ok("pair: Local Network allowed")
    else:
        say(style(RED, "✗ Still off: pairing cannot work."))
    say()


def _ask_local_network(addr):
    from .pairing import mdns
    question = mdns.header(0, flags=0, questions=1) + mdns.name("_remotepairing._tcp.local") + b"\x00\x0c\x00\x01"
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.sendto(question, (addr, mdns.PORT))
        return True
    except OSError as e:
        log.error("pair: no Local Network access yet (%s)" % e)
        return False
    finally:
        s.close()


class Running:
    """Where the store answers: "<port> <key>" in ~/.sidestore/running, kept
    from one run to the next (while the port is free), so a page left open,
    or restored by a-Shell after iOS ended it, finds the next run."""

    def __init__(self, port, key):
        self.port, self.key = port, key

    @classmethod
    def load(cls):
        parts = state.read_text("running").split()
        try:
            return cls(int(parts[0]), parts[1]) if len(parts) == 2 and len(parts[1]) == 32 else None
        except ValueError:
            return None

    def save(self):
        try:
            state.write_private(state.path("running"), "%d %s" % (self.port, self.key))
        except OSError:
            pass

    def url(self):
        return "http://127.0.0.1:%d/%s/" % (self.port, self.key)

    def ask(self, path, body=None, timeout=4):
        """A JSON answer of the running store, or None."""
        from . import http
        try:
            c = http.Client(timeout=timeout, fresh=True)
            r = c.post(self.url() + path, json=body) if body is not None else c.get(self.url() + path)
            return r.json() if r.ok else None
        except Exception:
            return None


def free_port(saved):
    def taken(p):
        # Bound as the page's server binds (SO_REUSEADDR): the last run's
        # closed connections on that port do not make it taken.
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        try:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            s.bind(("127.0.0.1", p))
            return False
        except OSError:
            return True
        finally:
            s.close()

    if saved and not taken(saved):
        return saved
    while True:
        p = 49200 + int.from_bytes(os.urandom(2), "big") % 12000
        if p != 62078 and not taken(p):
            return p


def show_page(url):
    if not ashell.show_page(url):
        say("Open this address in a browser:")
        say(url)


def leave_group_folder():
    """A command a Shortcut runs starts in a-Shell's shared App Group folder:
    the window then stays there after sidestore. Documents instead, where the
    terminal starts."""
    try:
        if "/Shared/AppGroup/" in os.getcwd():
            os.chdir(os.path.dirname(state.home()))
    except OSError:
        pass


def build_hash():
    """The Git commit this build came from.

    An installed a-Shell build has no .git folder, so the installer keeps the
    hash beside it. A checkout finds its own hash with git.
    """
    from . import update
    return update.current_hash()


def version_label():
    """The version to show: 1.4.0-public, 1.40-beta.2.

    The version on its own leaves the channel out (1.4.0 says which
    release it is; the channel says which one of them).
    """
    from . import update
    return update.version_label(VERSION, BRANCH)


def print_log(count=400):
    """The log, as the terminal shows it: a timestamp, and the tag in
    colour. Only the tag is coloured; the rest of the line is plain."""
    entries = log.tail(count)
    if not entries:
        say("Nothing has been logged yet.")
        return
    for entry in entries:
        stamp, tag, text = log.split(entry)
        parts = []
        if stamp:
            parts.append(style(DIM, stamp))
        if tag:
            colour = log.COLORS.get(tag)
            parts.append(style(colour, "[%s]" % tag) if colour else "[%s]" % tag)
        if text:
            parts.append(text)
        say(" ".join(parts))


def version_line():
    """The version and commit hash, as `sidestore -v` shows them.

    The version carries its channel and build: 1.40-beta.1.
    """
    from . import update
    commit = build_hash()
    version = update.version_label(VERSION, BRANCH)
    return "sidestore %s (hash %s)" % (version, update.short_hash(commit) or "unknown")


def main(argv, restarted=False, kept=None):
    os.makedirs(state.home(), exist_ok=True)
    leave_group_folder()
    command = argv[0] if argv else None
    if command in ("--version", "-V", "-v"):
        say(version_line())
        return 0
    if command in ("--uninstall", "uninstall"):
        return uninstall()
    if command == "log":
        from . import app, doctor
        say(doctor.report(app.App(), False))
        return 0
    if command in ("--log", "-log"):
        print_log()
        return 0
    if command not in (None, "refresh", "update", "updated", "openjit") or (command == "openjit" and len(argv) < 2):
        say(USAGE)
        return 0
    running = Running.load()
    there = running if running and running.ask("api/ping") else None
    if command == "refresh":
        return refresh_there(there) if there else refresh()
    if command == "openjit":
        return open_jit(argv[1], argv[2] if len(argv) > 2 else None, there)
    if command == "update":
        try:
            branch, check = update_options(argv[1:])
        except ValueError as e:
            say(style(RED, "✗ %s" % e))
            say(USAGE)
            return 0
        if check:
            return update_check(branch)
        if there:
            say(style(BOLD, "sidestore is running:"))
            say("it updates itself now.")
            request = {"action": "update"}
            if branch:
                request["branch"] = branch
            there.ask("api/action", request)
            show_page(there.url())
            return 0
        return update(branch)
    if command == "updated":
        return reopen(there)
    if there and not restarted:
        say(style(BOLD, "sidestore is already running."))
        show_page(there.url())
        return 0
    return serve(running, restarted, {} if kept is None else kept)


def open_jit(name, script, there):
    """`sidestore openjit APP [script]`: a Shortcut on the Home Screen opens
    an app with JIT, through the running store or here. Here, a served app is
    served until it detaches or quits before the command ends (a Shortcut's
    window keeps it)."""
    from . import app as app_mod
    from .device import jit
    e = app_mod.installed_app(name)
    if e is None:
        say("Can't open %s with JIT: sidestore did not install it." % name)
        return 1
    if script is not None and script not in jit.SCRIPTS:
        say(USAGE)
        return 1
    failing = "Can't open %s with JIT" % e.name
    if there:
        return follow_there(there, {"action": "jit", "bundle_id": e.bundle_id, "name": e.name, "script": script or ""},
                            failing)
    held.start()
    store = app_mod.App()
    store.spawn("JIT for %s" % e.name, None, lambda a: a.enable_jit(e.bundle_id, script))
    code = follow_here(store, failing)
    for t in jit.serving():
        t.join()
    return code


def update_options(args):
    """What `sidestore update` was asked: the channel (none = this build's)
    and whether it only wants to know what is out there."""
    branch = None
    check = False
    for arg in args:
        low = str(arg).strip().lower()
        if low in ("--check", "-n"):
            check = True
        elif low in ("beta", "public", "main"):
            branch = low
        else:
            raise ValueError("unknown update option %s" % arg)
    return branch, check


def update_check(branch=None):
    """`sidestore update --check`: what the channel holds, without changing
    anything."""
    from . import update as updater
    try:
        info = updater.status(branch)
    except RuntimeError as e:
        say(style(RED, "✗ %s" % e))
        return 1
    where = info["branch"]
    name = updater.channel_name(where)
    commit = " (hash %s)" % updater.short_hash(info["hash"]) if info["hash"] else ""
    if info["available"]:
        if where != BRANCH:
            say(style(BOLD, "Another channel:") + " sidestore %s%s." % (updater.version_label(info["version"], where), commit))
            say("Type `sidestore update %s` to switch to it." % name)
        else:
            say(style(BOLD, "Update available:") + " sidestore %s%s." % (updater.version_label(info["version"], where), commit))
    else:
        say("sidestore %s%s is up to date." % (updater.version_label(VERSION, BRANCH), commit))
    return 0


def update(branch=None):
    from . import update as updater
    try:
        version = updater.download_and_replace(lambda step: say(step), branch)
    except RuntimeError as e:
        say(style(RED, "✗ %s" % e))
        return 1
    if version is None:
        say("sidestore %s is the newest." % version_label())
    else:
        say(style(GREEN, "✓") + " " + style(BOLD, "Updated to %s." % version))
        say("Type sidestore to open it.")
    return 0


def uninstall():
    """`sidestore --uninstall`: the store is closed, its code, its settings
    and its command are removed. The apps it installed stay on the device,
    and the files the user exported stay in ~/Documents/sidestore."""
    running = Running.load()
    if running and running.ask("api/ping"):
        say("Closing the running store…")
        running.ask("api/action", {"action": "quit"})
        for _ in range(20):
            if not running.ask("api/ping"):
                break
            time.sleep(0.2)
    home = state.home()
    command = os.path.join(os.path.dirname(home), "bin", "sidestore")
    for name in ("app.new", "app.old"):
        state.remove_tree(state.path(name))
    state.remove_tree(state.path("app"))
    state.remove_tree(home)
    if os.path.isfile(command):
        try:
            os.remove(command)
        except OSError as e:
            log.error("uninstall: %s not removed: %s" % (command, e))
    say(style(GREEN, "✓") + " " + style(BOLD, "sidestore was uninstalled."))
    say("Its settings, pairing and app list were removed with it.")
    say("The apps you installed stay on the device; your exported files stay in ~/Documents/sidestore.")
    return 0


def one_line(text):
    return " ".join(str(text).split())


def ended(task, failing, asked=None):
    """The answer of a task the command followed, in one plain line (a
    Shortcut gets the command's output: owner, 1.2.4-alpha.1); whether it
    went well."""
    error = task.get("error") or ""
    if asked:
        say("%s: %s needs an answer on sidestore's page. Open sidestore and try there." % (failing, asked))
    elif error:
        error = one_line(error)
        say("%s: %s" % (failing, error[:1].lower() + error[1:]))
    else:
        say(one_line(task.get("step") or "Done."))
    return not error and not asked


def follow_here(store, failing):
    """A task of a store without the page (no store ran): its answer. A
    question it asks (a certificate to revoke, an App ID to reuse) needs the
    page: it is answered with Cancel and said."""
    asked = None
    while True:
        time.sleep(0.3)
        snapshot = store.snapshot()
        q = snapshot.get("question")
        if q:
            asked = q.get("title") or "A question"
            store.answer(q["id"], None)
        task = snapshot.get("task")
        if task and task.get("done"):
            return 0 if ended(task, failing, asked) else 1


def follow_there(r, request, failing):
    """A task of the running store: started there, its answer here; its page
    shows a question it asks."""
    if (r.ask("api/ping") or {}).get("busy"):
        say("%s: sidestore is busy with another task." % failing)
        return 1
    if (r.ask("api/action", request, timeout=8) or {}).get("ok") is not True:
        say("%s: sidestore did not answer." % failing)
        return 1
    lost, asked = 0, False
    while True:
        time.sleep(0.5)
        snapshot = r.ask("api/state", timeout=8)
        if snapshot is None:
            lost += 1
            if lost == 10:
                say("%s: sidestore stopped answering." % failing)
                return 1
            continue
        lost = 0
        if snapshot.get("question") and not asked:
            asked = True
            show_page(r.url())
        task = snapshot.get("task")
        if task and task.get("done"):
            return 0 if ended(task, failing) else 1


def refresh():
    """`sidestore refresh` with no store running: Refresh all, without the
    page (the Refresh all Shortcut, docs/shortcut.md; in the background too,
    where a-Shell gives the output to Shortcuts)."""
    from . import app
    log("sidestore %s refreshing all apps, without the page" % version_label())
    held.start()
    store = app.App()
    store.spawn("Refreshing all apps", None, lambda a: a.refresh_all())
    return follow_here(store, "Can't refresh")


def refresh_there(r):
    """`sidestore refresh` while a store runs: that store refreshes."""
    return follow_there(r, {"action": "refresh_all"}, "Can't refresh")


def read_lines(lines):
    """The window's lines into `lines`, then None at the input's end."""
    while True:
        line = read_line()
        lines.put(line)
        if line is None:
            return


def reopen(there):
    """`sidestore updated`: what the installer runs when it has finished, so
    the a-Shell window comes back with the store's page. A store that answers
    shows its page there; one that answers but has no window (isForeground
    says a-Shell is not in front) would hold the port with nothing to show,
    so it is asked to quit and a store starts in this window. A second server
    is never started while one still answers."""
    if there is None:
        return serve(None, False, {})
    if ashell.foreground() is True:
        # a-Shell is in front: its page is there, and showing it again would
        # reload it over what it is saying (an install's done sheet).
        say("sidestore is running; its page is in this window.")
        return 0
    if show_page(there.url()):
        return 0
    if ashell.foreground() is not False:
        say("sidestore is running; its page could not be shown here.")
        return 1
    say(style(DIM, "The running store has no window; it stops and this one opens."))
    there.ask("api/action", {"action": "quit"})
    for _ in range(20):
        time.sleep(0.25)
        if not there.ask("api/ping"):
            break
    else:
        # Two stores would fight for the page's address: one is enough.
        say("sidestore is still running; it stops once its window has gone.")
        return 1
    log("updated: the store without a window stopped")
    return serve(None, False, {})


def window_gone():
    """Whether the window a store runs in has gone: its input ended (the
    reader puts None) and a-Shell answers, three times over as many seconds,
    that it is not in front. A window that is merely out of front keeps its
    input open, and a Shortcut's run never had a window (`windowed`), so
    neither is stopped. False whenever it cannot be told."""
    if not ashell.is_ashell():
        return False
    for attempt in range(3):
        if ashell.foreground() is not False:
            return False
        if attempt < 2:
            time.sleep(1.5)
    return True


def serve(saved, restarted, kept):
    """The store: serves the page until it is quit (Options › Quit, quit or
    Ctrl-C in its window) or updated (then main() answers UPDATED). The
    window's lines come from one reader kept across builds (launcher.py): a
    reader of the build before would take a Return meant for this one."""
    from . import app as app_mod
    from . import web
    if not restarted:
        say(style(BOLD, "sidestore %s" % version_label()))
        say()
        first_start()
        local_network_first()
    port = free_port(saved.port if saved else None)
    running = Running(port, saved.key if saved else os.urandom(16).hex())
    held.start()
    store = app_mod.App()
    events = queue.Queue()
    store.on_updated = lambda: events.put("updated")
    server = web.Web(store, port, running.key, lambda: events.put("quit"))
    try:
        server.start()
    except OSError as e:
        say("Cannot serve the page on port %d: %s" % (port, e))
        return 1
    running.save()
    threading.Thread(target=server.watch, daemon=True, name="watch").start()
    log("sidestore %s %s on port %d" % (version_label(), "started again" if restarted else "starting", port))
    if kept.get("windowed") is None:
        # A window existed when a-Shell ran this (show_page failing is no
        # proof the window is gone: the page may just be busy).
        kept["windowed"] = ashell.is_ashell()
        if not restarted:
            show_page(running.url())
    windowed = kept["windowed"] is True
    asked_about_window = [False]

    def window_ended():
        """The window's input ended: a-Shell is asked, over a few seconds,
        whether the window is really gone (a window merely out of front keeps
        its input open and never gets here)."""
        if window_gone():
            events.put("gone")

    if not restarted:
        say(style(GREEN, "▶") + " " + style(BOLD, "sidestore runs in this window."))
        say(style(DIM, "Type quit to close it, log for"))
        say(style(DIM, "its log."))
    store.refresh_catalog()

    typed = kept.get("lines")
    if typed is None:
        typed = kept["lines"] = queue.Queue()
        threading.Thread(target=read_lines, args=(typed,), daemon=True, name="stdin").start()
    closing = None
    try:
        while True:
            try:
                event = events.get(timeout=0.3)
                break
            except queue.Empty:
                pass
            try:
                line = typed.get_nowait()
            except queue.Empty:
                continue
            # "quit" quits, "log" prints the log, other words get a hint; an
            # empty line and the input's end do nothing.
            if line is None:
                if windowed and not asked_about_window[0]:
                    asked_about_window[0] = True
                    threading.Thread(target=window_ended, daemon=True, name="window").start()
                continue
            word = line.strip()
            if not word:
                continue
            if word in ("q", "quit", "exit"):
                event = "quit"
                break
            if word in ("log", "sidestore log"):
                from . import doctor
                say(doctor.report(store, False))
            elif word in ("--log", "-log", "sidestore --log"):
                print_log()
            else:
                lines("sidestore runs here: quit closes it, log prints its log.")
    except KeyboardInterrupt:
        event = "quit"
    if event == "gone":
        event, closing = "quit", "window"
        log("window: a-Shell's window is gone; the store stops")
    server.stop()
    store._drop_session()
    held.stop()
    if event == "updated":
        say(style(GREEN, "✓") + " sidestore updated; starting it.")
        return UPDATED
    if closing == "window":
        log("window: stopped")
        return 0
    log("quit")
    say("sidestore closed. Type sidestore to open it again.")
    return 0
