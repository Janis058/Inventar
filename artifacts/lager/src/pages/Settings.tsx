import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArrowRight,
  Check,
  CircleAlert,
  Clock3,
  Database,
  Download,
  FileSpreadsheet,
  HardDrive,
  History,
  GitBranch,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LockKeyhole,
  LogOut,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  Wrench,
  Box,
  ArrowLeftRight,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

import { field, request, Failure, type Session } from "@/settings-api";
type UpdateStatus = {
  installed: string;
  enabled: boolean;
  connected: boolean;
  preview: boolean;
  checked: number;
  next: number;
  available: string;
  newer: boolean;
  revision: string | null;
  phase: string;
  pending: boolean;
  message: string;
};
type Copy = {
  id: string;
  kind: "weekly" | "safety" | "manual";
  stamp: number;
  bytes: number;
  available: boolean;
};
type Data = {
  checked: boolean;
  version: string;
  retention: number;
  db: number;
  images: number;
  stored: number;
  free: number;
  unused: number;
  next: number;
  archives: Copy[];
  trash: {
    id: string;
    deleted: number;
    expires: number;
    label: string;
    kind: string;
    box: string;
    size: number;
    number: number;
  }[];
  events: { id: number; stamp: number; message: string; level: string }[];
};
type Confirmation = {
  title: string;
  message: string;
  label: string;
  phrase?: string;
  action: () => Promise<void>;
};
const kinds = {
  weekly: "Wochensicherung",
  manual: "Manuelle Sicherung",
  safety: "Vor Änderung",
};
const menu = [
  ["Übersicht", LayoutDashboard],
  ["Sicherungen", Database],
  ["Papierkorb", Trash2],
  ["Datenaustausch", ArrowLeftRight],
  ["Passwort", KeyRound],
  ["Protokoll", History],
  ["Updates", RefreshCw],
] as const;
const when = (stamp: number) =>
  new Date(stamp).toLocaleString("de-DE", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const size = (bytes: number) => {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (bytes >= 1024 && i < 4) {
    i++;
    bytes /= 1024;
  }
  return (
    bytes.toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " " + units[i]
  );
};
function Card({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="adm-card">
      <div className="adm-title">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
export default function Settings() {
  const [session, setSession] = useState<Session>(),
    [data, setData] = useState<Data>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [tab, go] = useState(window.location.hash === "#updates" ? 6 : 0);
  const [confirm, ask] = useState<Confirmation | null>(null),
    [phrase, setPhrase] = useState("");
  const [report, setReport] = useState<{
    imported: number;
    skipped: number;
    errors: string[];
  } | null>(null);
  const cache = useQueryClient();
  const [updates, setUpdates] = useState<UpdateStatus>();
  const updating =
    updates && (updates.pending || !["idle", "error"].includes(updates.phase));
  function updateAction(path: string, body: unknown = {}) {
    return async () => {
      setUpdates(await request<UpdateStatus>("admin/updates/" + path, body));
    };
  }
  useEffect(() => {
    if (!session?.unlocked || tab !== 6 || busy) return;
    let active = true;
    async function readStatus() {
      try {
        const status = await request<UpdateStatus>("admin/updates");
        if (!active) return;
        if (data && status.installed !== data.version) {
          window.location.reload();
          return;
        }
        setUpdates(status);
        setError((old) =>
          old.startsWith("Der Inventarserver ist nicht erreichbar") ? "" : old,
        );
      } catch (e) {
        if (active) fail(e);
      }
    }
    void readStatus();
    const timer = setInterval(readStatus, updating ? 2500 : 12000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [session?.unlocked, tab, busy, updating, data?.version]);
  async function refresh() {
    const session = await request<Session>("admin/session");
    setSession(session);
    if (session.unlocked) setData(await request<Data>("admin/overview"));
    else {
      setData(undefined);
      setUpdates(undefined);
      ask(null);
      setReport(null);
      go(0);
    }
  }
  function fail(e: unknown) {
    const message = e instanceof Error ? e.message : "Server nicht erreichbar.";
    if (e instanceof Failure && e.status === 401) {
      setReport(null);
      go(0);
      setData(undefined);
      setSession((s) => s && { ...s, unlocked: false });
      ask(null);
    }
    setError(message);
  }
  async function run(action: () => Promise<unknown>, message?: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
      ask(null);
      setPhrase("");
      await refresh();
      if (message) toast.success(message);
    } catch (e) {
      ask(null);
      setPhrase("");
      fail(e);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    refresh().catch(fail);
  }, []);
  useEffect(() => {
    if (!session || busy) return;
    const timer = setInterval(
      () =>
        request<Session>("admin/session")
          .then((s) => {
            if (
              s.unlocked !== session.unlocked ||
              s.protected !== session.protected
            )
              void refresh().catch(fail);
          })
          .catch(fail),
      30000,
    );
    return () => clearInterval(timer);
  }, [session?.unlocked, session?.protected, busy]);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const password = field(form, "password");
    void run(() => request("admin/login", { password }));
  }
  function download(route: string, filename: string) {
    void run(async () => {
      const blob = await request<Blob>(route);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    });
  }
  const notice = error && (
    <p role="alert" className="adm-notice">
      <CircleAlert size={17} />
      {error}
    </p>
  );
  if (!session || (session.unlocked && !data))
    return (
      <div className="adm adm-loading">
        {notice || "Einstellungen werden geladen …"}
        {error && (
          <button onClick={() => run(refresh)}>Erneut versuchen</button>
        )}
      </div>
    );
  if (!data || !session.unlocked)
    return (
      <div className="adm adm-gate">
        <div className="adm-entry">
          <span className="adm-lock">
            <LockKeyhole size={25} />
          </span>
          <p className="adm-overline">Lagerinventar</p>
          <h1>Einstellungen</h1>
          <p>Gib das Passwort für die Einstellungen ein.</p>
          {notice}
          <form className="adm-form" onSubmit={submit}>
            <label>
              Passwort
              <input
                autoFocus
                required
                name="password"
                type="password"
                autoComplete="current-password"
              />
            </label>
            <button className="adm-primary" disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <ArrowRight />}
              Entsperren
            </button>
          </form>
        </div>
      </div>
    );
  const last = data.archives.find((a) => a.available);
  const usage = [
    ["Datenbank", data.db],
    ["Bilder", data.images],
    ["Sicherungen", data.stored],
  ] as const;
  const total = data.db + data.images + data.stored;
  function action(route: string, body: unknown = {}, method = "POST") {
    return async () => {
      await request("admin/" + route, body, method);
      await cache.invalidateQueries();
    };
  }
  function upload(file: File, images: boolean) {
    ask({
      title: images ? "Bilder zuordnen?" : "Werkzeuge importieren?",
      label: "Import starten",
      message:
        file.name +
        " · " +
        (images
          ? "Vorhandene Bilder gleicher Nummer werden ersetzt."
          : "Vorhandene Einträge werden übersprungen.") +
        " Vor dem Import wird automatisch gesichert.",
      action: async () => {
        const form = new FormData();
        form.append("file", file);
        setReport(null);
        setReport(await request(images ? "images-import" : "import", form));
        await cache.invalidateQueries();
      },
    });
  }
  const backupButton = (
    <button
      className="adm-primary"
      onClick={() => run(action("backups"), "Sicherung gespeichert")}
    >
      <Archive />
      Jetzt sichern
    </button>
  );
  const history = (items: Data["events"]) =>
    items.length ? (
      items.map((e) => (
        <div className="adm-line" key={e.id}>
          {e.level === "error" ? (
            <CircleAlert className="adm-red" />
          ) : e.level === "version" ? (
            <GitBranch className="adm-version" aria-hidden="true" />
          ) : (
            <Check className="adm-ok" />
          )}
          <div>
            <strong>{e.message}</strong>
            <small>{when(e.stamp)}</small>
          </div>
        </div>
      ))
    ) : (
      <p>Noch keine Ereignisse.</p>
    );
  return (
    <div className="adm adm-layout">
      <aside>
        <div className="adm-identity">
          <ShieldCheck />
          <div>
            <strong>Einstellungen</strong>
            <small>{session.protected ? "Entsperrt" : "Ohne Passwort"}</small>
          </div>
        </div>
        <nav aria-label="Einstellungen">
          {menu.map(([title, Icon], i) => (
            <button
              key={title}
              aria-current={i === tab ? "page" : undefined}
              onClick={() => {
                go(i);
                if (i === 6 || window.location.hash === "#updates")
                  window.history.replaceState(
                    window.history.state,
                    "",
                    window.location.pathname + (i === 6 ? "#updates" : ""),
                  );
                setError("");
              }}
            >
              <Icon />
              {title}
              {i === 2 && data.trash.length > 0 && <b>{data.trash.length}</b>}
            </button>
          ))}
        </nav>
        {session.protected && (
          <button className="adm-signout" onClick={() => run(action("logout"))}>
            <LogOut />
            Sperren
          </button>
        )}
      </aside>
      <div className="adm-content">
        <div className="adm-top">
          <div>
            <p className="adm-overline">Lagerinventar · v{data.version}</p>
            <h1>{menu[tab][0]}</h1>
          </div>
          <button
            disabled={busy}
            onClick={() => run(async () => {})}
            aria-label="Aktualisieren"
            title="Aktualisieren"
          >
            <RefreshCw className={busy ? "animate-spin" : ""} />
          </button>
        </div>
        {notice}
        <fieldset disabled={busy}>
          {tab === 0 && (
            <>
              <section className="adm-feature">
                <div>
                  <div className="adm-featureLabel">
                    <Clock3 />
                    Wöchentliche Sicherung
                  </div>
                  <h2>
                    {last ? "Letzte Sicherung" : "Erste Sicherung ausstehend"}
                  </h2>
                  {last && <strong>{when(last.stamp)}</strong>}
                  <p>
                    {data.next > Date.now()
                      ? "Nächste Sicherung am " + when(data.next)
                      : "Automatische Sicherung fällig"}
                  </p>
                </div>
                {backupButton}
              </section>
              <Card
                title="Speicherplatz"
                action={<strong>{size(total)}</strong>}
              >
                <div className="adm-meter">
                  {usage.map(([label, n]) => (
                    <span
                      key={label}
                      style={{ flex: n || 0 }}
                      title={label + " · " + size(n)}
                    />
                  ))}
                </div>
                <div className="adm-legend">
                  {usage.map(([label, n]) => (
                    <div key={label}>
                      <small>{label}</small>
                      <strong>{size(n)}</strong>
                    </div>
                  ))}
                </div>
                <p>{size(data.free)} frei auf dem Datenträger</p>
                <div className="adm-line">
                  <HardDrive />
                  <div>
                    <strong>Ungenutzte Bilder</strong>
                    <small>
                      {size(data.unused)} · Die App archiviert ungenutzte Bilder
                      ab einem Dateialter von 30 Tagen automatisch als ZIP.
                      Bilder im Papierkorb bleiben geschützt.
                    </small>
                  </div>
                  <button
                    disabled={!data.unused}
                    onClick={() =>
                      ask({
                        title: "Bilder archivieren?",
                        message:
                          "Nur ungenutzte Bilder werden als ZIP unter data/backups abgelegt und aus dem Bilderordner entfernt. Bilder im Papierkorb bleiben erhalten.",
                        label: "Archivieren",
                        action: action("cleanup", { confirm: true }),
                      })
                    }
                  >
                    Archivieren
                  </button>
                </div>
              </Card>
              <Card title="Systemstatus">
                <div className="adm-line">
                  <Database />
                  <div>
                    <strong>Datenbank</strong>
                    <small>SQLite · Struktur und Verknüpfungen</small>
                  </div>
                  <strong className={data.checked ? "adm-ok" : "adm-red"}>
                    {data.checked ? "In Ordnung" : "Prüfung fehlgeschlagen"}
                  </strong>
                </div>
                <div className="adm-line">
                  <Trash2 />
                  <div>
                    <strong>Papierkorb</strong>
                    <small>Wiederherstellung für 30 Tage</small>
                  </div>
                  <button onClick={() => go(2)}>
                    Öffnen
                    <ArrowRight />
                  </button>
                </div>
              </Card>
              <Card
                title="Letzte Ereignisse"
                action={<button onClick={() => go(5)}>Alle anzeigen</button>}
              >
                {history(data.events.slice(0, 3))}
              </Card>
            </>
          )}
          {tab === 1 && (
            <>
              <Card title="Zeitplan" action={backupButton}>
                <p>
                  Alle sieben Tage, auch ohne geöffneten Browser. Verpasste
                  Sicherungen holt der Server beim Start nach.
                </p>
                <p>
                  {data.next
                    ? "Nächster Termin · " + when(data.next)
                    : "Erste Sicherung ausstehend"}
                </p>
                <form
                  className="adm-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(
                      action("retention", {
                        weeks: Number(field(e.currentTarget, "weeks")),
                      }),
                      "Aufbewahrung gespeichert",
                    );
                  }}
                >
                  <label>
                    Wochenstände aufbewahren
                    <input
                      type="number"
                      min={1}
                      max={52}
                      required
                      name="weeks"
                      defaultValue={data.retention}
                    />
                  </label>
                  <button>Speichern</button>
                </form>
                <small>
                  1 bis 52 Wochen · Die neue Grenze gilt ab der nächsten
                  Wochensicherung. Zusätzlich bleiben die letzten zehn
                  Sicherungen vor Änderungen und alle manuellen Sicherungen
                  erhalten.
                </small>
              </Card>
              <Card title="Gespeicherte Sicherungen">
                <p>
                  Die ZIPs liegen im Datenordner des Servers. Lade eine Kopie
                  auf ein separates Gerät herunter. Die Einstellungen bleiben
                  bei einer Wiederherstellung unverändert.
                </p>
                {data.archives.map((a) => (
                  <div key={a.id} className="adm-line">
                    <Archive />
                    <div>
                      <strong>{kinds[a.kind]}</strong>
                      <small>
                        {when(a.stamp)} ·{" "}
                        {a.available ? size(a.bytes) : "Datei fehlt"}
                      </small>
                    </div>
                    <button
                      title="ZIP herunterladen"
                      aria-label={"ZIP herunterladen " + when(a.stamp)}
                      disabled={!a.available}
                      onClick={() =>
                        download(
                          "admin/backups/" + a.id,
                          "inventar-" + a.stamp + ".zip",
                        )
                      }
                    >
                      <Download />
                    </button>
                    <button
                      disabled={!a.available}
                      title="Wiederherstellen"
                      aria-label={"Wiederherstellen " + when(a.stamp)}
                      onClick={() =>
                        ask({
                          title: "Bestand wiederherstellen?",
                          message:
                            "Der Stand vom " +
                            when(a.stamp) +
                            " ersetzt den aktuellen Bestand einschließlich Papierkorb und Nutzungen. Zuerst wird der aktuelle Stand gesichert.",
                          label: "Bestand wiederherstellen",
                          phrase: "WIEDERHERSTELLEN",
                          action: action("backups/" + a.id + "/restore", {
                            confirm: "WIEDERHERSTELLEN",
                          }),
                        })
                      }
                    >
                      <RotateCcw />
                    </button>
                  </div>
                ))}
              </Card>
            </>
          )}
          {tab === 2 && (
            <Card title="Gelöschte Einträge">
              <p>
                Nach 30 Tagen endet die Wiederherstellungsfrist. Die
                ursprünglichen Nummern und Fotos sind bis dahin reserviert.
                Kisten werden mit ihrem gesamten Inhalt zurückgeholt.
              </p>
              {!data.trash.length && (
                <div className="adm-empty">
                  <Trash2 />
                  <strong>Der Papierkorb ist leer.</strong>
                </div>
              )}
              {data.trash.map((row) => (
                <div key={row.id} className="adm-line">
                  {row.kind === "tool" ? <Wrench /> : <Box />}
                  <div>
                    <strong>{row.label}</strong>
                    <small>
                      {row.kind === "tool"
                        ? "#" + row.number + " · " + row.box
                        : "Kiste · " + row.size + " Teile"}
                    </small>
                    <small>Bis {when(row.expires)}</small>
                  </div>
                  <button
                    aria-label={"Wiederherstellen: " + row.label}
                    title="Wiederherstellen"
                    onClick={() =>
                      run(
                        action("trash/" + row.id + "/restore"),
                        "Wiederhergestellt",
                      )
                    }
                  >
                    <RotateCcw />
                    <span>Wiederherstellen</span>
                  </button>
                </div>
              ))}
            </Card>
          )}
          {tab === 3 && (
            <>
              <Card title="Import und Export">
                <p>
                  Vor jedem Import wird eine Sicherung erstellt. Für eine
                  vollständige Kopie inklusive Nutzungen und Papierkorb verwende
                  den Bereich Sicherungen.
                </p>
                {[false, true].map((images) => (
                  <div key={String(images)} className="adm-transfer">
                    <div>
                      {images ? <Archive /> : <FileSpreadsheet />}
                      <strong>{images ? "Bilder-ZIP" : "Excel-Datei"}</strong>
                    </div>
                    <p>
                      {images
                        ? "Fotos über die fünfstellige Werkzeugnummer zuordnen. ZIP bis 200 MiB."
                        : "Werkzeuge aus dem ersten Tabellenblatt hinzufügen. XLSX oder XLS bis 50 MiB."}
                    </p>
                    <div>
                      <button
                        onClick={() =>
                          download(
                            images ? "images-export" : "export",
                            images ? "bilder.zip" : "werkzeuge.xlsx",
                          )
                        }
                      >
                        <Download />
                        Exportieren
                      </button>
                      <label className="adm-file">
                        <Upload />
                        Importieren
                        <input
                          type="file"
                          accept={images ? ".zip" : ".xlsx,.xls"}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) upload(file, images);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    </div>
                  </div>
                ))}
                {report && (
                  <div className="adm-report" role="status">
                    <strong>
                      {report.imported} importiert · {report.skipped}{" "}
                      übersprungen
                    </strong>
                    {report.errors.map((err, i) => (
                      <p key={i}>{err}</p>
                    ))}
                  </div>
                )}
              </Card>
            </>
          )}
          {tab === 4 && (
            <Card title="Passwort für die Einstellungen">
              <p>
                {session.protected
                  ? "Das Passwort gilt für alle Geräte. Bei einer Änderung werden die Einstellungen auf den anderen Geräten gesperrt."
                  : "Alle mit Zugriff auf das Inventar können die Einstellungen öffnen und ändern."}
              </p>
              {session.legacy && (
                <p>
                  Beim Speichern werden alle bisherigen Zugangspasswörter
                  ersetzt.
                </p>
              )}
              <form
                className="adm-form"
                key={String(session.protected)}
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const current = field(form, "current");
                  const password = field(form, "password");
                  void run(async () => {
                    await request("admin/password", { current, password });
                    form.reset();
                  }, "Passwort gespeichert");
                }}
              >
                {session.protected && (
                  <label>
                    Aktuelles Passwort
                    <input
                      name="current"
                      type="password"
                      required
                      autoComplete="current-password"
                    />
                  </label>
                )}
                <label>
                  Neues Passwort
                  <input
                    name="password"
                    type="password"
                    required
                    autoComplete="new-password"
                  />
                </label>
                <button className="adm-primary">
                  <KeyRound />
                  Passwort speichern
                </button>
                {session.protected && (
                  <button
                    type="button"
                    onClick={(e) => {
                      const input = e.currentTarget.form?.elements.namedItem(
                        "current",
                      ) as HTMLInputElement;
                      if (!input.reportValidity()) return;
                      ask({
                        title: "Passwort entfernen?",
                        message:
                          "Alle mit Zugriff auf das Inventar können dann Einstellungen ändern und Sicherungen wiederherstellen.",
                        label: "Passwort entfernen",
                        action: action("password", {
                          current: input.value,
                          withoutPassword: true,
                        }),
                      });
                    }}
                  >
                    Passwort entfernen
                  </button>
                )}
              </form>
            </Card>
          )}
          {tab === 6 &&
            (!updates ? (
              <p role="status">Update-Status wird geladen …</p>
            ) : (
              <>
                <section className="adm-feature">
                  <div>
                    <div className="adm-featureLabel">
                      <GitBranch />
                      Janis058 / Inventar
                    </div>
                    <h2>Installierte Version</h2>
                    <strong>Version {data.version}</strong>
                    <p>
                      {updates.checked
                        ? "Letzte Prüfung am " + when(updates.checked)
                        : "Noch keine erfolgreiche Prüfung"}
                    </p>
                  </div>
                  <button
                    className="adm-primary"
                    disabled={!updates.connected || updating}
                    onClick={() => run(updateAction("check"))}
                  >
                    <RefreshCw className={updating ? "animate-spin" : ""} />
                    {updating ? "In Arbeit …" : "Jetzt prüfen"}
                  </button>
                </section>
                <Card
                  title="Automatische Updates"
                  action={
                    <button
                      className="up-switch"
                      role="switch"
                      aria-label="Automatische Updates"
                      aria-checked={updates.enabled}
                      disabled={updates.phase === "install"}
                      onClick={() =>
                        run(
                          updateAction("automatic", {
                            enabled: !updates.enabled,
                          }),
                          updates.enabled
                            ? "Automatische Updates ausgeschaltet"
                            : "Automatische Updates eingeschaltet",
                        )
                      }
                    >
                      {updates.enabled ? "Ein" : "Aus"}
                      <span />
                    </button>
                  }
                >
                  <p>
                    Wenn aktiviert, prüft der Dienst täglich um{" "}
                    <strong>00:00 Uhr</strong> nach Serverzeit GitHub auf eine
                    neue Version.
                    {updates.preview
                      ? ""
                      : " Vor der Installation sichert er die Daten und testet das Update mit einer Kopie."}
                  </p>
                  <div className="adm-line">
                    <Clock3 />
                    <div>
                      <strong>Nächste automatische Prüfung</strong>
                      <small>
                        {!updates.enabled
                          ? "Ausgeschaltet"
                          : !updates.connected
                            ? "Wartet auf den Update-Dienst"
                            : updates.next
                              ? when(updates.next) + " Uhr"
                              : "Täglich um 00:00 Uhr Serverzeit"}
                      </small>
                    </div>
                  </div>
                </Card>
                <Card title="Softwarestand">
                  <div className="adm-line">
                    <Download />
                    <div>
                      <strong>Auf GitHub</strong>
                      <small>
                        {updates.available
                          ? "Version " + updates.available
                          : "Noch nicht geprüft"}
                      </small>
                    </div>
                    {updates.newer && (
                      <button
                        className="adm-primary"
                        disabled={
                          updates.preview || !updates.connected || updating
                        }
                        onClick={() =>
                          ask({
                            title:
                              "Version " + updates.available + " installieren?",
                            message:
                              "Das Inventar wird für die Sicherung und den Wechsel kurz angehalten. Bei einem Fehler stellt der Dienst den vorherigen Stand wieder her.",
                            label: "Jetzt installieren",
                            action: updateAction("install", {
                              revision: updates.revision,
                            }),
                          })
                        }
                      >
                        <Download />
                        Jetzt installieren
                      </button>
                    )}
                  </div>
                  <p
                    className={
                      updates.phase === "error" ? "adm-notice" : "up-info"
                    }
                    role="status"
                  >
                    {updates.pending
                      ? "Auftrag übermittelt …"
                      : updates.message ||
                        "Du kannst jederzeit manuell nach Updates suchen."}
                  </p>
                  {!updates.connected ? (
                    <p className="adm-notice">
                      Der Update-Dienst ist nicht erreichbar. Die Auswahl bleibt
                      gespeichert.
                    </p>
                  ) : updates.preview ? (
                    <small>
                      Lokale Vorschau · Die GitHub-Prüfung ist aktiv.
                      Installationen sind nur auf dem Docker-Server möglich.
                    </small>
                  ) : (
                    <small>
                      Update-Dienst verbunden · Die Installation kann das
                      Inventar kurz unterbrechen.
                    </small>
                  )}
                </Card>
              </>
            ))}
          {tab === 5 && (
            <Card title="Systemereignisse">
              <p>
                Die letzten 80 Meldungen zu Updates, Sicherungen,
                Passwortänderungen, Wiederherstellungen und Fehlern.
              </p>
              {history(data.events)}
            </Card>
          )}
        </fieldset>
      </div>
      <Dialog
        open={!!confirm}
        onOpenChange={(open) => {
          if (!open && !busy) {
            ask(null);
            setPhrase("");
          }
        }}
      >
        <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle>{confirm?.title}</DialogTitle>
            <DialogDescription className="break-words">
              {confirm?.message}
            </DialogDescription>
          </DialogHeader>
          <div className="adm adm-form">
            {confirm?.phrase && (
              <label>
                Tippe {confirm.phrase} zur Bestätigung
                <input
                  autoComplete="off"
                  value={phrase}
                  onChange={(e) => setPhrase(e.target.value)}
                />
              </label>
            )}
            <button
              disabled={
                busy || !!(confirm?.phrase && confirm.phrase !== phrase)
              }
              className="adm-primary"
              onClick={() =>
                confirm && run(confirm.action, "Aktion abgeschlossen")
              }
            >
              {busy && <Loader2 className="animate-spin" />}
              {confirm?.label}
            </button>
            <button
              disabled={busy}
              onClick={() => {
                ask(null);
                setPhrase("");
              }}
            >
              Abbrechen
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
