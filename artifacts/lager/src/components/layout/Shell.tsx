import { useState, useEffect, type FormEvent, type ReactNode } from "react";
import {
  Wrench,
  Settings,
  LayoutDashboard,
  ArrowRightLeft,
  ArrowRight,
  Loader2,
  Eye,
  EyeOff,
} from "lucide-react";
import { Link, useLocation } from "wouter";
import { field, request, Failure, type Session } from "@/settings-api";
import { NameProvider, rememberName } from "@/components/LoanName";
import "@/pages/admin.css";

export function Shell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [location]);
  const [state, setState] = useState<Session>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [without, setWithout] = useState(false);
  const [visible, show] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (busy || state?.setup === false) return;
    let active = true;
    async function check() {
      try {
        const session = await request<Session>("admin/session");
        if (active) setState(session);
      } catch (e) {
        if (active && !state)
          setError(
            e instanceof Error ? e.message : "Verbindung fehlgeschlagen.",
          );
      }
    }
    if (!state) void check();
    if (!state)
      return () => {
        active = false;
      };
    // Another device may finish setup while this tab is open.
    const timer = setInterval(check, 10000);
    window.addEventListener("focus", check);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [state?.setup, busy, retry]);

  async function setup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const name = field(form, "name").trim();
    if (!name) {
      setError("Bitte gib deinen Namen ein.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      await request("admin/setup", {
        name,
        password: without ? undefined : field(form, "password"),
        withoutPassword: without,
        token: field(form, "token"),
      });
      rememberName(name);
      setState((s) => s && { ...s, setup: false });
    } catch (e) {
      if (e instanceof Failure && e.status === 409) {
        setState(undefined);
        setRetry((n) => n + 1);
      } else
        setError(
          e instanceof Error ? e.message : "Einrichtung fehlgeschlagen.",
        );
    } finally {
      setBusy(false);
    }
  }
  const ready = state && !state.setup;
  return (
    <div className="min-h-[100dvh] flex flex-col bg-background">
      <header className="shelf-head">
        <div className="wrap shelf-bar">
          <Link href="/" className="wordmark">
            <img
              src={import.meta.env.BASE_URL + "favicon.svg"}
              width="33"
              height="33"
              alt=""
            />
            Lagerinventar
          </Link>
          {ready && (
            <>
              <nav aria-label="Hauptnavigation">
                <Link
                  href="/"
                  aria-current={
                    location === "/" || location.startsWith("/boxes/")
                      ? "page"
                      : undefined
                  }
                >
                  <LayoutDashboard />
                  Übersicht
                </Link>
                <Link
                  href="/werkzeuge"
                  aria-current={location === "/werkzeuge" ? "page" : undefined}
                >
                  <Wrench />
                  Werkzeuge
                </Link>
                <Link
                  href="/ausleihen"
                  aria-current={location === "/ausleihen" ? "page" : undefined}
                >
                  <ArrowRightLeft />
                  Ausleihen
                </Link>
              </nav>
              <Link
                href="/einstellungen"
                className="gear"
                aria-label="Einstellungen"
                aria-current={
                  location === "/einstellungen" ? "page" : undefined
                }
              >
                <Settings />
                <span>Einstellungen</span>
              </Link>
            </>
          )}
        </div>
      </header>
      <main className="flex-1">
        {ready ? (
          <NameProvider>{children}</NameProvider>
        ) : !state ? (
          <div className="adm adm-loading">
            {error ? (
              <>
                <p role="alert" className="adm-notice">
                  {error}
                </p>
                <button
                  onClick={() => {
                    setError("");
                    setRetry((n) => n + 1);
                  }}
                >
                  Erneut versuchen
                </button>
              </>
            ) : (
              "Inventar wird geladen …"
            )}
          </div>
        ) : (
          <div className="adm adm-gate">
            <section className="adm-entry">
              <span className="adm-lock">
                <Wrench size={25} />
              </span>
              <p className="adm-overline">Ersteinrichtung</p>
              <h1>Willkommen im Lager</h1>
              <p>
                Dein Name wird bei Ausleihen angezeigt. Der Passwortschutz für
                die Einstellungen gilt für alle Geräte.
              </p>
              <form className="adm-form" onSubmit={setup}>
                <label>
                  Dein Name
                  <input
                    name="name"
                    autoComplete="given-name"
                    autoFocus
                    required
                    maxLength={40}
                    placeholder="Vorname"
                  />
                </label>
                <div className="setup-password">
                  <label htmlFor="initial-password">
                    Passwort für die Einstellungen
                    <input
                      id="initial-password"
                      type={visible ? "text" : "password"}
                      name="password"
                      required={!without}
                      disabled={without}
                      autoComplete="new-password"
                      placeholder="Passwort wählen"
                    />
                  </label>
                  {!without && (
                    <button
                      className="setup-reveal"
                      type="button"
                      aria-label={
                        visible ? "Passwort ausblenden" : "Passwort anzeigen"
                      }
                      aria-pressed={visible}
                      onClick={() => show((v) => !v)}
                    >
                      {visible ? <EyeOff /> : <Eye />}
                    </button>
                  )}
                </div>
                <label className="setup-choice">
                  <input
                    type="checkbox"
                    checked={without}
                    onChange={(e) => {
                      setWithout(e.target.checked);
                      show(false);
                    }}
                  />
                  Ohne Passwort fortfahren
                </label>
                {without && (
                  <p className="setup-warning" role="status">
                    Alle mit Zugriff auf das Inventar können dann Einstellungen
                    ändern und Sicherungen wiederherstellen.
                  </p>
                )}
                {state.token && (
                  <label>
                    Einrichtungsschlüssel
                    <input
                      required
                      name="token"
                      autoComplete="off"
                      type="password"
                    />
                  </label>
                )}
                {error && (
                  <p className="adm-notice" role="alert">
                    {error}
                  </p>
                )}
                <button disabled={busy} className="adm-primary">
                  {busy ? <Loader2 className="animate-spin" /> : <ArrowRight />}
                  Einrichtung abschließen
                </button>
              </form>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
