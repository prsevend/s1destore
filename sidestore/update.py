"""`sidestore update` and Options › Update sidestore: the newest build of
the branch sidestore is published on (`BRANCH`), its package taken from
GitHub's tarball of the branch, checked (its version, every file compiles)
and put in place of the installed one in one rename; the running store then
starts again into it at the same address (main.py), as Open Minis's
supervisor did.

Two channels exist: `beta` (this branch) and `public` (the `main` branch).
The build says which channel it belongs to (`BRANCH`), so `sidestore update`
follows it without being told; `sidestore update beta` and `sidestore update
public` pick one, and `--check` only asks what is out there."""

import io
import os
import re
import shutil
import subprocess
import tarfile

from . import BRANCH, REPOSITORY, VERSION, http, state, store
from .log import log

CHANNELS = {"public": "main", "main": "main", "beta": "beta"}


def channel(name=None):
    """The branch a channel name means: public is `main`, beta is `beta`."""
    if not name:
        return BRANCH
    key = str(name).strip().lower()
    if key not in CHANNELS:
        raise ValueError("unknown update channel %s (use beta or public)" % name)
    return CHANNELS[key]


def channel_name(branch=None):
    """The name people know a channel by: public (the main branch) or beta."""
    branch = channel(branch)
    return "public" if branch == "main" else branch


def version_url(branch):
    return "https://raw.githubusercontent.com/%s/%s/sidestore/__init__.py" % (REPOSITORY, branch)


def tarball_url(branch):
    return "https://codeload.github.com/%s/tar.gz/refs/heads/%s" % (REPOSITORY, branch)


def ref_url(branch):
    """Where the API says what commit a branch holds."""
    return "https://api.github.com/repos/%s/git/ref/heads/%s" % (REPOSITORY, branch)


def feed_url(branch):
    """The feed of a branch's commits: its first entry is its head."""
    return "https://github.com/%s/commits/%s.atom" % (REPOSITORY, branch)


def app_dir():
    """Where the install keeps the code (~/Documents/.sidestore/app, holding
    the package `sidestore`)."""
    return state.path("app")


def key(version):
    """A version for comparing: 1.4.0 < 1.4.0-public < 1.40-beta.2 < 1.41.

    Two-part versions are allowed too: 1.40 is 1.40.0. A channel build
    (the -beta.2 in 1.40-beta.2) counts above the plain release it belongs
    to, so a build that names its channel is newer than one that does not.
    A channel without a build number (1.4.0-public) is the first build of
    that channel.
    """
    m = re.match(r"(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([a-z]+)(?:\.(\d+))?)?$", version.strip())
    if not m:
        return None
    major, minor, patch, channel, build = m.groups()
    if channel:
        return int(major), int(minor or 0), int(patch or 0), (2, int(build or 0))
    return int(major), int(minor or 0), int(patch or 0), (1, 0)


def version_in(text):
    m = re.search(r'^VERSION = "([^"]+)"', text, re.M)
    return m.group(1) if m else None


def version_label(version, branch=None):
    """A version with its channel on it: 1.40-beta.1, 1.3.9-public.1."""
    name = channel_name(channel(branch))
    version = (version or "").strip()
    if not version:
        return name
    return version if name in version else "%s-%s" % (version, name)


def short_hash(commit):
    """A hash for showing: its first six characters."""
    return (commit or "").strip()[:6]


def published(branch=None):
    """The version the branch holds now."""
    branch = channel(branch)
    try:
        r = store.client().get(version_url(branch), headers={"Cache-Control": "no-cache"})
        text = r.text()
    except http.HttpError as e:
        raise RuntimeError("the newest build cannot be asked for: %s" % e) from e
    version = version_in(text) if r.ok else None
    if not version:
        raise RuntimeError("the branch has no sidestore build in it (HTTP %d)" % r.status)
    if key(version) is None:
        # The branch is fine; this build is older than the version it holds
        # and cannot read it. The version stays in the shape every build
        # understands, so this should not happen.
        raise RuntimeError("the branch holds sidestore %s, which this build cannot read: "
                           "install the new one by hand" % version)
    return version


def published_hash(branch=None):
    """The commit the branch points at, or "" when GitHub cannot say.

    The API says it, and the branch's own feed of commits says it too. A
    patch of the branch does not: a branch whose head is a merge is a
    series of patches, and the first of them is its oldest commit.
    """
    branch = channel(branch)
    for url, pattern in ((ref_url(branch), r'"sha"\s*:\s*"([0-9a-f]{40})"'),
                          (feed_url(branch), r"Commit/([0-9a-f]{40})")):
        try:
            r = store.client().get(url, headers={"Cache-Control": "no-cache"}, timeout=20)
            text = r.text() if r.ok else ""
        except (http.HttpError, OSError):
            continue
        m = re.search(pattern, text, re.M)
        if m:
            return m.group(1)
    return ""


def current_hash():
    """The commit of the build that is running.

    An installed build has no .git folder, so the installer keeps the hash
    beside it; a checkout finds its own hash with git.
    """
    text = state.read_text("build-hash").strip().lower()
    if re.fullmatch(r"[0-9a-f]{7,40}", text):
        return text
    try:
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        text = subprocess.check_output(["git", "-C", root, "rev-parse", "HEAD"],
                                       stderr=subprocess.DEVNULL, timeout=3).decode().strip().lower()
        if re.fullmatch(r"[0-9a-f]{40}", text):
            return text
    except (OSError, subprocess.SubprocessError, UnicodeDecodeError):
        pass
    return ""


def status(branch=None):
    """What the channel holds and whether it is worth installing: its
    version, its commit, this build's commit, and whether they differ."""
    branch = channel(branch)
    version = published(branch)
    commit = published_hash(branch)
    here = current_hash()
    if branch != BRANCH:
        # Another channel: switching is the point, even when its version
        # number is lower (public is older than beta today).
        available = True
    elif commit and here:
        available = commit != here
    else:
        available = key(version) > key(VERSION)
    return {"branch": branch, "version": version, "hash": commit, "current_hash": here, "available": available}


def newer_available(branch=None):
    """Whether the channel holds a build different from this one."""
    return status(branch)["available"]


def download_and_replace(step, branch=None):
    """The newest build in place of this one; its version, or None when this
    one is the newest."""
    branch = channel(branch)
    step("Asking for the newest %s build" % channel_name(branch))
    info = status(branch)
    version = info["version"]
    if not info["available"]:
        return None
    # Compared resolved: on iOS /var is a link to /private/var, and the
    # command's path and $HOME name the same folder each their own way (owner,
    # 1.2.4-alpha.1: "sidestore runs from /var/mobile/…, not from its install").
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    if os.path.realpath(here) != os.path.realpath(app_dir()):
        raise RuntimeError("sidestore runs from %s, not from its install: update that copy itself." % here)
    step("Downloading sidestore %s" % version)
    try:
        r = store.client().get(tarball_url(branch), timeout=300)
        if not r.ok:
            r.read()
            raise RuntimeError("download failed: HTTP %d" % r.status)
        data = r.read()
    except http.HttpError as e:
        raise RuntimeError("download failed: %s" % e) from e
    log.ok("update: %s downloaded (%d KB)" % (version, len(data) // 1000))
    step("Checking the new build")
    new = app_dir() + ".new"
    state.remove_tree(new)
    try:
        unpack(data, new)
        with open(os.path.join(new, "sidestore", "__init__.py"), encoding="utf-8") as f:
            got = version_in(f.read())
        if got != version:
            raise RuntimeError("the download is version %s, not %s" % (got, version))
        # Keep the exact commit beside the installed code: an archive has no .git,
        # so `sidestore -v` could not otherwise name the build it is running.
        commit = published_hash(branch)
        try:
            if commit:
                state.write_private(state.path("build-hash"), commit + "\n")
            elif os.path.isfile(state.path("build-hash")):
                os.remove(state.path("build-hash"))
        except OSError as e:
            log.error("update: the build hash was not kept: %s" % e)
        # Compiled in memory: no file is written. It was compiled into a
        # TemporaryDirectory, whose clean-up is shutil.rmtree, which hung the
        # running store as Clear cache had (owner, alpha.4 and alpha.5: the
        # page's update stopped the store; `sidestore update`, alone, did not).
        for root, _, names in os.walk(os.path.join(new, "sidestore")):
            for name in names:
                if name.endswith(".py"):
                    path = os.path.join(root, name)
                    with open(path, "rb") as f:
                        compile(f.read(), path, "exec", dont_inherit=True)
        log.ok("update: %s checked" % version)
    except (RuntimeError, OSError, ValueError, SyntaxError, tarfile.TarError) as e:
        state.remove_tree(new)
        raise RuntimeError("the new build is not usable (%s); nothing was changed" % e) from e
    old = app_dir() + ".old"
    state.remove_tree(old)
    os.rename(app_dir(), old)
    os.rename(new, app_dir())
    state.remove_tree(old)
    # The command in ~/Documents/bin, as install.sh puts it there.
    command = os.path.join(os.path.dirname(state.home()), "bin", "sidestore")
    if os.path.isfile(command):
        try:
            shutil.copyfile(os.path.join(app_dir(), "sidestore", "command.py"), command)
        except OSError as e:
            log.error("update: %s not replaced: %s" % (command, e))
    log.ok("update: %s installed in place of %s" % (version_label(version, branch), version_label(VERSION, BRANCH)))
    return version


def unpack(data, into):
    """The package folder of GitHub's tarball (<repo>-<branch>/sidestore/…)
    into `into`/sidestore, nothing else, no path out of it."""
    count = 0
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as t:
        for m in t.getmembers():
            parts = m.name.split("/")
            if len(parts) < 3 or parts[1] != "sidestore" or ".." in parts or not (m.isfile() or m.isdir()):
                continue
            target = os.path.join(into, *parts[1:])
            if m.isdir():
                os.makedirs(target, exist_ok=True)
                continue
            os.makedirs(os.path.dirname(target), exist_ok=True)
            with t.extractfile(m) as src, open(target, "wb") as dst:
                shutil.copyfileobj(src, dst)
            count += 1
    if not count:
        raise RuntimeError("the download holds no sidestore")
