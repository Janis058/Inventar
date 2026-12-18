#!/usr/bin/env python3
"""Inventar update worker. Run on the host, never inside the web service."""
import argparse
import contextlib
from datetime import datetime, timedelta, time as clock
import hashlib
import json
import logging
import os
from pathlib import Path
import re
import shutil
import sqlite3
import subprocess
import tempfile
import time
import uuid

REMOTE = "https://github.com/Janis058/Inventar.git"
NUMBER = r"(?:0|[1-9][0-9]{0,8})"
VERSION = rf"{NUMBER}\.{NUMBER}(?:\.{NUMBER})?"
REV = r"[0-9a-f]{40}"
SUBJECT = re.compile(rf"({REV})\tVersion ({VERSION})")


def now():
    return int(time.time() * 1000)


def next_midnight(stamp):
    # Convert the next local calendar date, not a fixed 24-hour duration (DST).
    tomorrow = datetime.fromtimestamp(stamp / 1000).date() + timedelta(days=1)
    return int(datetime.combine(tomorrow, clock.min).timestamp() * 1000)


def version(value):
    if not re.fullmatch(VERSION, value):
        raise ValueError("Invalid version")
    parts = tuple(map(int, value.split(".")))
    return parts if len(parts) == 3 else parts + (0,)


def release(history):
    for line in history.splitlines():
        match = SUBJECT.fullmatch(line)
        if match:
            return match[2], match[1]
    raise ValueError("No release commit on master")


def run(*cmd, cwd=None, timeout=90, data=None):
    result = subprocess.run(cmd, cwd=cwd, timeout=timeout, input=data,
                            # Keep Git separate from the Windows preview lifecycle pipe.
                            stdin=subprocess.DEVNULL if data is None else None,
                            creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
                            env={**os.environ, "GIT_TERMINAL_PROMPT": "0"},
                            capture_output=True, check=True)
    return result.stdout.decode("utf-8", "replace").strip()


def check_remote(repo):
    if not repo.exists():
        run("git", "init", "--bare", str(repo))
    run("git", "-c", "http.followRedirects=false", "fetch", "--no-tags",
        "--no-recurse-submodules", REMOTE, "refs/heads/master", cwd=repo)
    return release(run("git", "log", "--first-parent", "--format=%H%x09%s",
                       "FETCH_HEAD", cwd=repo))


@contextlib.contextmanager
def connect(path, writable=False):
    uri = path.resolve().as_uri() + ("?mode=rw" if writable else "?mode=ro")
    with contextlib.closing(sqlite3.connect(uri, uri=True, timeout=10)) as db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA trusted_schema=OFF")
        with db:
            yield db


def fingerprint(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def manifest(root):
    result = {}
    for f in root.rglob("*"):
        if f.is_symlink() or not (f.is_dir() or f.is_file()):
            raise ValueError("Unexpected data file")
        if f.is_file():
            result[f.relative_to(root)] = fingerprint(f)
    return result


def validate_sql(db):
    if db.execute("PRAGMA quick_check").fetchone()[0] != "ok" or db.execute(
            "PRAGMA foreign_key_check").fetchone():
        raise ValueError("Database integrity check failed")


def validate_data(before, after, target):
    # Project existing columns onto the migrated schema. New columns are OK.
    for filename, tables in [
        ("lager.db", ["boxes", "tools", "trash", "trash_numbers"]),
        ("verwaltung.db", ["settings_access", "admins", "settings", "archives"]),
    ]:
        with connect(before / filename) as old, connect(after / filename) as new:
            validate_sql(old)
            validate_sql(new)
            for table in tables:
                fields = [r[1] for r in old.execute(f"PRAGMA table_info({table})")]
                if not fields or not set(fields).issubset(
                        r[1] for r in new.execute(f"PRAGMA table_info({table})")):
                    raise ValueError("Missing columns: " + table)
                cols = ",".join('"' + name.replace('"', '""') + '"' for name in fields)
                query = f"SELECT {cols} FROM {table} ORDER BY 1"
                if list(old.execute(query)) != list(new.execute(query)):
                    raise ValueError("Data changed: " + table)
            if filename == "verwaltung.db":
                if new.execute("SELECT version FROM app_version WHERE id=1").fetchone()[0] != target:
                    raise ValueError("Unexpected app version")
    for folder in ["images", "backups"]:
        previous = manifest(before / folder)
        current = manifest(after / folder)
        if not previous.items() <= current.items():
            raise ValueError("Missing or modified files: " + folder)


class Cancelled(Exception):
    pass


class Service:
    def __init__(self, data, state, project=None):
        self.data = data
        self.state = state
        self.project = project
        self.repo = state / "git"
        self.db = data / "verwaltung.db"
        self.pending = state / "pending.json"
        self.mode = "docker" if project else "preview"
        self.last_ping = 0

    def update(self, event=None, **values):
        with connect(self.db, True) as db:
            fields = ",".join(k + "=?" for k in values)
            db.execute("UPDATE updates SET " + fields + " WHERE id=1", tuple(values.values()))
            if event:
                db.execute("INSERT INTO events(stamp,level,message) VALUES(?,?,?)",
                           (now(), "error" if values.get("phase") == "error" else "info", event))
                db.execute("DELETE FROM events WHERE id <= (SELECT MAX(id)-200 FROM events)")

    def finish(self, message, error=False):
        self.update(message, phase="error" if error else "idle",
                    heartbeat=now(), message=message, requested="", requested_at=0)

    def row(self):
        with connect(self.db) as db:
            return db.execute("SELECT u.*,a.version FROM updates u JOIN app_version a ON a.id=u.id WHERE u.id=1").fetchone()

    def claim(self, stamp):
        with connect(self.db, True) as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT * FROM updates WHERE id=1").fetchone()
            due = row["due"]
            if row["enabled"] and not due:
                due = next_midnight(row["changed"] or stamp)
                db.execute("UPDATE updates SET due=? WHERE id=1", (due,))
            request = row["requested"]
            if request and stamp - row["requested_at"] > 120000:
                db.execute("UPDATE updates SET requested='',phase='error',message=? WHERE id=1",
                           ("Der Auftrag ist abgelaufen. Bitte erneut versuchen.",))
                return
            if not request and row["enabled"] and stamp >= due:
                request = "automatic"
                db.execute("UPDATE updates SET due=? WHERE id=1", (next_midnight(stamp),))
            if request:
                db.execute("UPDATE updates SET requested='',phase='check', message=? WHERE id=1",
                           ("Suche auf GitHub nach einer neuen Version …",))
                return request, row["revision"], row["changed"]

    def tick(self, stamp):
        if stamp - self.last_ping >= 15000 or stamp < self.last_ping:
            self.update(heartbeat=stamp, mode=self.mode)
            self.last_ping = stamp
        row = self.row()
        if not row["requested"] and (not row["enabled"] or row["due"] > stamp):
            return
        job = self.claim(stamp)
        if not job:
            return
        operation, confirmed, changed = job
        try:
            target, revision = check_remote(self.repo)
            self.update(available=target, revision=revision, checked=now())
            current = self.row()["version"]
            if version(target) <= version(current):
                text = ("Die installierte Version ist aktuell." if version(target)==version(current)
                        else "Die installierte Version ist neuer als der Stand auf GitHub.")
                self.finish(text)
                return
            if operation == "check" or not self.project:
                self.finish(f"Version {target} ist verfügbar.")
                return
            if operation == "install" and confirmed != revision:
                self.finish("Die Version auf GitHub hat sich geändert. Bitte erneut bestätigen.", True)
                return
            if operation not in ("install", "automatic"):
                raise ValueError("Invalid request")
            self.update(phase="build", message=f"Version {target} wird gebaut und getestet …")
            self.install(target, revision, changed if operation == "automatic" else None)
            self.finish(f"Version {target} erfolgreich installiert und geprüft.")
        except Cancelled:
            self.finish("Automatische Installation abgebrochen. Die Einstellung wurde geändert.")
        except Exception:
            logging.exception("Update failed")
            if self.pending.exists():
                self.recover()
            elif self.row()["phase"] == "check":
                self.finish("GitHub-Prüfung fehlgeschlagen. Bitte Verbindung und Repository prüfen.", True)
            else:
                self.finish("Update fehlgeschlagen. Die bisherige Version bleibt aktiv.", True)

    def compose(self, *args):
        return run("docker", "compose", "-f", "docker-compose.yml", *args, cwd=self.project, timeout=180)

    def container(self):
        cid = self.compose("ps", "-aq", "inventar2")
        if not re.fullmatch("[a-f0-9]{12,64}", cid):
            raise ValueError("Expected exactly one inventory container")
        return json.loads(run("docker", "inspect", cid))[0]

    def preflight(self):
        config = json.loads(self.compose("config", "--format", "json"))["services"]["inventar2"]
        live = self.container()
        mounts = live["Mounts"]
        if (not live["State"]["Running"] or len(mounts) != 1 or
                mounts[0]["Destination"] != "/app/data" or mounts[0]["Type"] != "bind" or
                Path(mounts[0]["Source"]).resolve() != self.data or self.data.is_symlink() or
                len(config["volumes"]) != 1 or Path(config["volumes"][0]["source"]).resolve() != self.data or
                config["volumes"][0]["target"] != "/app/data" or config.get("privileged") or
                live["Config"]["Image"] != config["image"] or
                run("docker","image","inspect",config["image"],"--format","{{.Id}}") != live["Image"]):
            raise ValueError("Container, image or volume differs from the installed configuration")
        return live

    def activate(self, image, tag):
        run("docker", "image", "tag", image, tag)
        self.compose("up", "-d", "--no-build", "--pull", "never",
                     "--no-deps", "--force-recreate", "inventar2")
        container = self.preflight()
        self.ready(container["Id"])
        return container["Id"]

    @staticmethod
    def ready(cid):
        probe = ("fetch('http://127.0.0.1:8080/api/healthz').then(r=>r.json())"
                 ".then(x=>process.exit(x.status==='ok'?0:1)).catch(()=>process.exit(1))")
        for _ in range(40):
            try:
                run("docker", "exec", cid, "node", "-e", probe, timeout=10)
                return
            except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
                time.sleep(1)
        raise RuntimeError("Health check failed")

    @staticmethod
    def wait_for_writes(cid):
        probe = ("fetch('http://127.0.0.1:8080/api/update-ready').then(r=>r.json())"
                 ".then(x=>process.exit(x.ready===true?0:1)).catch(()=>process.exit(1))")
        for _ in range(60):
            try:
                run("docker", "exec", cid, "node", "-e", probe, timeout=10)
                return
            except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
                time.sleep(2)
        raise RuntimeError("Write operations still in progress")

    def journal(self, info):
        tmp = self.pending.with_suffix(".tmp")
        with tmp.open("w") as out:
            json.dump(info, out)
            out.flush()
            os.fsync(out.fileno())
        tmp.replace(self.pending)
        if os.name == "posix":
            fd = os.open(self.state, os.O_RDONLY)
            try:
                os.fsync(fd)
            finally:
                os.close(fd)

    def recover(self):
        # The journal is outside the container and independent of both databases.
        info = json.loads(self.pending.read_text())
        folder = self.state / info["key"]
        if info["swap"]:
            self.compose("stop", "-t", "10", "inventar2")
            # Stage on the same filesystem as the live mount; keep the failed
            # copy out of the Git working tree and never overwrite the backup.
            recovery = Path(tempfile.mkdtemp(prefix=".inventar-recovery-", dir=self.project.parent))
            restored = recovery / "restored"
            shutil.copytree(folder / "data", restored)
            if manifest(restored) != manifest(folder / "data"):
                raise ValueError("Rollback copy mismatch")
            if self.data.exists():
                self.data.rename(recovery / "failed")
            restored.rename(self.data)
            self.activate(info["previous"], info["tag"])
        else:
            self.compose("start", "inventar2")
            self.ready(self.container()["Id"])
        self.finish("Update fehlgeschlagen. Die vorherige Version ist wieder aktiv.", True)
        self.pending.unlink()

    def build(self, target, revision, tag):
        if not re.fullmatch(REV, revision):
            raise ValueError("Invalid commit")
        source = run("git", "show", revision + ":artifacts/api-server/src/lib/control.ts", cwd=self.repo)
        if not re.search(r'^export const APP_VERSION = "' + re.escape(target) + r'";$', source, re.M):
            raise ValueError("Release subject differs from APP_VERSION")
        # Feed just the pinned commit to Docker, never a working directory
        # with secrets, live databases or a remotely supplied Compose file.
        code = subprocess.check_output(["git", "archive", "--format=tar", revision], cwd=self.repo, timeout=90)
        run("docker", "build", "--label", "org.opencontainers.image.revision=" + revision,
            "-t", tag, "-", data=code, timeout=1800)

    def trial(self, folder, tag, user, target):
        with tempfile.TemporaryDirectory(dir=self.state) as tmp:
            testdata = Path(tmp) / "data"
            shutil.copytree(folder / "data", testdata)
            options = ["--user", user] if user else []
            cid = run("docker", "run", "-d", "--network", "none", "--security-opt", "no-new-privileges",
                      *options, "--mount", f"type=bind,src={testdata},dst=/app/data", tag)
            try:
                self.ready(cid)
                validate_data(folder / "data", testdata, target)
            finally:
                run("docker", "rm", "-f", cid)

    def install(self, target, revision, automatic_change):
        live = self.preflight()
        key = datetime.now().strftime("%Y%m%d-%H%M%S-") + uuid.uuid4().hex[:10]
        folder = self.state / key
        candidate = "inventar-candidate:" + key
        old = "inventar-backup:" + key
        self.build(target, revision, candidate)
        if self.preflight()["Id"] != live["Id"]:
            raise RuntimeError("Container changed during build")
        size = sum(p.stat().st_size for p in self.data.rglob("*") if p.is_file())
        if (shutil.disk_usage(self.state).free < 3 * size + 100_000_000 or
                shutil.disk_usage(self.data).free < 2 * size + 100_000_000):
            raise RuntimeError("Insufficient space for backup and rollback")
        run("docker", "image", "tag", live["Image"], old)
        folder.mkdir(mode=0o700)
        shutil.copy2(self.project / "docker-compose.yml", folder / "docker-compose.yml")
        info = dict(key=key, previous=old, tag=live["Config"]["Image"], swap=False)
        with connect(self.db, True) as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT enabled,changed FROM updates WHERE id=1").fetchone()
            if automatic_change is not None and (not row["enabled"] or row["changed"] != automatic_change):
                raise Cancelled()
            self.journal(info)
            db.execute("UPDATE updates SET phase='install',message=? WHERE id=1",
                       ("Sicherung und Installation laufen …",))
        self.wait_for_writes(live["Id"])
        self.compose("stop", "-t", "15", "inventar2")
        if self.container()["State"]["Running"]:
            raise RuntimeError("Container did not stop")
        original = manifest(self.data)
        shutil.copytree(self.data, folder / "data")
        if manifest(folder / "data") != original:
            raise ValueError("Backup verification failed")
        self.trial(folder, candidate, live["Config"]["User"], target)
        info["swap"] = True
        self.journal(info)
        self.activate(candidate, info["tag"])
        validate_data(folder / "data", self.data, target)
        self.pending.unlink()

def run_service(service, watch_stdin=False):
    import threading

    if service.pending.exists():
        if not service.project:
            raise RuntimeError("Recovery requires the original Docker project")
        service.recover()
    if service.row()["phase"] not in ("idle", "error"):
        service.finish("Der letzte Update-Vorgang wurde unterbrochen.", True)

    def pulse():
        while not stop.wait(12):
            try:
                # No writes during the offline copy and migration.
                if service.row()["phase"] in ("check", "build"):
                    with connect(service.db, True) as db:
                        db.execute("UPDATE updates SET heartbeat=? WHERE phase IN ('check','build')", (now(),))
            except sqlite3.Error:
                logging.warning("Could not renew heartbeat")

    stop = threading.Event()
    threading.Thread(target=pulse, daemon=True).start()
    if watch_stdin:
        import sys
        def watch():
            sys.stdin.buffer.read()
            stop.set()
        threading.Thread(target=watch,daemon=True).start()
    try:
        while not stop.is_set():
            service.tick(now())
            stop.wait(3)
    finally:
        stop.set()


def main():
    parser = argparse.ArgumentParser()
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--project", type=Path, help="Installed Compose project")
    source.add_argument("--preview", type=Path, help="Local data folder, checks only")
    parser.add_argument("--state", required=True, type=Path)
    parser.add_argument("--watch-stdin", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    os.umask(0o077)
    project = args.project.resolve() if args.project else None
    data = project / "data" if project else args.preview.resolve()
    state = args.state.resolve()
    if data.is_symlink() or state.is_relative_to(project or data) or data.is_relative_to(state):
        parser.error("Use separate, real directories for data and updater state")
    if project and os.name != "posix":
        parser.error("Docker deployment requires Linux")
    state.mkdir(mode=0o700, parents=True, exist_ok=True)
    with (state / "service.lock").open("a+b") as lock:
        if os.name == "posix":
            import fcntl
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        else:
            import msvcrt
            lock.seek(0)
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        run_service(Service(data, state, project),args.watch_stdin and not project)


if __name__ == "__main__":
    main()
