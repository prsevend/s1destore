"""One log for everything: timestamped lines in ~/.sidestore/sidestore.log
(its newest part only, see `trim`), and the last lines in memory for the
page and `sidestore --log`.

Every line carries a tag: ERROR, OK or INFO. The file keeps the tag as
plain text, so a log can be pasted anywhere; the terminal and the page
colour the tag alone and leave the rest of the line as it is.
"""

import collections
import os
import sys
import threading
import time

from . import state

KEEP = 400
MAX_FILE = 2 << 20          # a log file longer than this ...
TRIMMED = 512 << 10         # ... is cut to its last this many bytes

ERROR, OK, INFO = "ERROR", "OK", "INFO"
COLORS = {ERROR: "31", OK: "32", INFO: "2"}      # the terminal's colours
CLASSES = {ERROR: "error", OK: "ok", INFO: "info"}   # the page's

_lock = threading.Lock()
_recent = collections.deque(maxlen=KEEP)
_file = None
_written = 0


def trim(path):
    """Cuts a log that grew past MAX_FILE to its last lines: it is only
    ever appended to."""
    try:
        size = os.path.getsize(path)
        if size <= MAX_FILE:
            return
        with open(path, "rb") as f:
            f.seek(size - TRIMMED)
            tail = f.read()
    except OSError:
        return
    start = tail.find(b"\n") + 1
    try:
        state.write_private(path, tail[start:])
    except OSError:
        pass


def stamp():
    now = time.time()
    return time.strftime("%H:%M:%S", time.gmtime(now)) + ".%03dZ" % int(now % 1 * 1000)


def line(text, tag=INFO):
    """One line, written whole (two threads' lines never run into each
    other)."""
    global _file, _written
    entry = "%s [%s] %s" % (stamp(), tag, text)
    if os.environ.get("SIDESTORE_ECHO"):
        print(entry, file=sys.stderr, flush=True)
    with _lock:
        path = state.path("sidestore.log")
        if _written % 1000 == 0:
            if _file is not None:
                _file.close()
                _file = None
            trim(path)
        _written += 1
        try:
            if _file is None:
                os.makedirs(state.home(), exist_ok=True)
                _file = open(path, "a", encoding="utf-8")
            _file.write(entry + "\n")
            _file.flush()
        except OSError:
            _file = None
        _recent.append(entry)


def split(entry):
    """A log line's parts: the stamp, the tag and the text.

    A line without a tag (an older build's log) still reads: the tag is
    empty.
    """
    parts = entry.split(" ", 2)
    if len(parts) == 3 and parts[1].startswith("[") and parts[1].endswith("]"):
        return parts[0], parts[1][1:-1], parts[2]
    if len(parts) >= 2:
        return parts[0], "", " ".join(parts[1:])
    return entry, "", ""


def recent():
    """The lines this process wrote, the newest last."""
    with _lock:
        return list(_recent)


def tail(count=400):
    """The last lines of the log file: what `sidestore --log` prints."""
    path = state.path("sidestore.log")
    try:
        with open(path, "r", encoding="utf-8", errors="replace") as f:
            return f.read().splitlines()[-count:]
    except OSError:
        return recent()[-count:]


class _Writer:
    """The log itself: log("...") writes a line, log.error(...) one that
    failed, log.ok(...) one that worked."""

    COLORS = COLORS
    split = staticmethod(split)
    tail = staticmethod(tail)

    def __call__(self, text):
        line(text, INFO)

    def error(self, text):
        line(text, ERROR)

    def ok(self, text):
        line(text, OK)

    def info(self, text):
        line(text, INFO)


log = _Writer()
