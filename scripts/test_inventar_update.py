"""Run with python3 scripts/test_inventar_update.py. No Git or Docker access."""
from contextlib import closing
from datetime import datetime
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch

import inventar_update as u

REVISION = "a" * 40


class UpdateTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.service = u.Service(root, root / "agent", root / "project")
        sql = (Path(__file__).resolve().parents[1] / "artifacts/api-server/src/lib/control.ts").read_text(encoding="utf8")
        with closing(sqlite3.connect(self.service.db)) as db:
            db.executescript(sql.split("control.exec(`", 1)[1].split("`);", 1)[0])
            db.execute("UPDATE app_version SET version='2.3'")
            db.commit()
        self.before = int(datetime(2026, 3, 28, 23, 59, 59).timestamp()*1000)
        self.midnight = int(datetime(2026, 3, 29).timestamp()*1000)
        self.later = int(datetime(2026, 3, 31, 10, 30).timestamp()*1000)

    def test_subject_and_order(self):
        self.assertEqual(u.release(f"{REVISION}\tVersion 2.5 – README\n{REVISION}\tVersion 2.3.4"), ("2.3.4", REVISION))
        self.assertGreater(u.version("2.10"),u.version("2.9.12"))
        self.assertEqual(u.version("2.3"), u.version("2.3.0"))
        for subject in ("2.4", "version 2.4", "Version 2.4.0-rc", "Version 2.4 extra", "Version 02.4"):
            with self.assertRaises(ValueError):
                u.release(REVISION+"\t"+subject)

    @patch("inventar_update.check_remote",return_value=("2.4", REVISION))
    def test_daily_and_catch_up(self, lookup):
        s = self.service
        s.tick(self.before)
        lookup.assert_not_called()
        s.update(enabled=1, changed=self.before)
        with patch.object(s, "install") as install:
            s.tick(self.before)
            self.assertEqual(s.row()["due"],self.midnight)
            s.tick(self.midnight)
            s.tick(self.midnight + 60000)
            install.assert_called_once_with("2.4", REVISION, self.before)
            s.tick(self.later)
            self.assertEqual(lookup.call_count,2)
            self.assertEqual(install.call_count,2)
            s.update(enabled=0,due=0)
            s.tick(self.later+86400000)
            self.assertEqual(lookup.call_count,2)

    @patch("inventar_update.check_remote",return_value=("2.4", REVISION))
    def test_manual_confirmation(self, lookup):
        s=self.service
        with patch.object(s,"install") as install:
            s.update(requested="check",requested_at=self.before)
            s.tick(self.before)
            self.assertEqual(s.row()["revision"],REVISION)
            install.assert_not_called()
            s.update(requested="install",requested_at=self.before,revision="b"*40)
            s.tick(self.before)
            self.assertEqual(s.row()["phase"],"error")
            install.assert_not_called()
            s.update(requested="install",requested_at=self.before)
            s.tick(self.before)
            install.assert_called_once_with("2.4",REVISION,None)
            s.update(requested="install",requested_at=self.before)
            s.tick(self.later)
            self.assertEqual(install.call_count,1)

    @patch("inventar_update.check_remote")
    def test_old_release_and_preview(self, lookup):
        s=self.service
        with patch.object(s,"install") as install:
            for target in ("2.2.9","2.3","2.3.0"):
                lookup.return_value=(target,REVISION)
                s.update(enabled=1,due=self.midnight)
                s.tick(self.midnight)
            s.project=None
            lookup.return_value=("3.0",REVISION)
            s.update(enabled=1,due=self.midnight)
            s.tick(self.midnight)
            install.assert_not_called()

    def test_offline(self):
        s=self.service
        s.update(enabled=1,due=self.midnight)
        with patch("inventar_update.check_remote",side_effect=OSError), self.assertLogs(level="ERROR"):
            s.tick(self.midnight)
        self.assertEqual(s.row()["phase"],"error")
        self.assertEqual(s.row()["checked"],0)
        self.assertGreater(s.row()["due"],self.midnight)


if __name__=="__main__":
    unittest.main()
