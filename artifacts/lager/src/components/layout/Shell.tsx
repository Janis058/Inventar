import { useState, useRef, useEffect } from "react";
import { Wrench, Download, Upload, Loader2, FileSpreadsheet, DatabaseBackup, User, Archive } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const getCookieUsername = () => {
  const match = document.cookie.split('; ').find(r => r.startsWith('lager_username='));
  return match ? decodeURIComponent(match.split('=')[1]) : null;
};

const setCookieUsername = (name: string) => {
  const expires = new Date();
  expires.setFullYear(expires.getFullYear() + 1);
  document.cookie = `lager_username=${encodeURIComponent(name)}; expires=${expires.toUTCString()}; path=/; SameSite=Lax`;
};

export function Shell({ children }: { children: React.ReactNode }) {
  const [devOpen, setDevOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [usernameDialogOpen, setUsernameDialogOpen] = useState(false);
  const [usernameInput, setUsernameInput] = useState("");
  const clickCount = useRef(0);
  const clickTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!getCookieUsername()) {
      setUsernameDialogOpen(true);
    }
  }, []);

  const handleTitleClick = () => {
    clickCount.current += 1;
    if (clickTimer.current) clearTimeout(clickTimer.current);

    if (clickCount.current >= 3) {
      clickCount.current = 0;
      setDevOpen(true);
      return;
    }

    clickTimer.current = setTimeout(() => {
      clickCount.current = 0;
    }, 600);
  };

  const handleExport = () => {
    window.location.href = `${import.meta.env.BASE_URL}api/export`;
  };

  const handleImagesExport = () => {
    window.location.href = `${import.meta.env.BASE_URL}api/images-export`;
  };

  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<{ message: string; errors: string[] } | null>(null);
  const queryClient = useQueryClient();

  const saveBackup = async () => {
    setSaving(true);
    try {
      const res = await fetch(import.meta.env.BASE_URL + "api/backup?format=zip", { cache: "no-store" });
      if (!res.ok || !res.headers.get("content-type")?.includes("application/zip")) {
        throw new Error("Sicherung fehlgeschlagen. Bitte Datenbank und Bilder prüfen.");
      }
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "inventar-" + new Date().toISOString().replace(/[:.]/g, "-") + ".zip";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      toast.success("Sicherung erstellt. Der Download wurde gestartet.");
    } catch {
      toast.error("Sicherung fehlgeschlagen. Bitte Datenbank und Bilder prüfen.");
    } finally {
      setSaving(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSummary(null);
    setImporting(true);
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch(`${import.meta.env.BASE_URL}api/import`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Import fehlgeschlagen");

      setSummary({
        message: data.imported + " importiert · " + data.duplicates + " bereits vorhanden · " + data.errors.length + " mit Fehlern",
        errors: data.errors,
      });
      await queryClient.invalidateQueries();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Import fehlgeschlagen");
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleImagesImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSummary(null);
    setImporting(true);
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch(`${import.meta.env.BASE_URL}api/images-import`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Bildimport fehlgeschlagen");

      toast.success(`${data.imported} Bilder importiert${data.skipped ? `, ${data.skipped} übersprungen` : ""}`);
      if (data.errors?.length) toast.warning(`${data.errors.length} Fehler beim Bildimport`);
      setDevOpen(false);
      setTimeout(() => window.location.reload(), 800);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bildimport fehlgeschlagen");
    } finally {
      setImporting(false);
      if (imageFileInputRef.current) imageFileInputRef.current.value = "";
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background">
      <header className="sticky top-0 z-30 border-b bg-card">
        <div className="container mx-auto px-4 h-16 flex items-center">
          <button
            onClick={handleTitleClick}
            className="flex items-center gap-2 group select-none"
          >
            <div className="bg-primary text-primary-foreground p-2 rounded-md transition-transform group-hover:scale-105">
              <Wrench className="w-5 h-5" />
            </div>
            <span className="font-bold text-xl tracking-tight text-foreground">
              Lagerinventar
            </span>
          </button>
          <Button variant="outline" size="sm" className="ml-auto gap-1.5" onClick={() => setDevOpen(true)}>
            <DatabaseBackup className="w-4 h-4" /> Daten
          </Button>
        </div>
      </header>

      <main className="flex-1">
        {children}
      </main>

      {/* Dev Tools Dialog */}
      <Dialog open={devOpen} onOpenChange={setDevOpen}>
        <DialogContent className="max-w-[calc(100vw-1.5rem)] sm:max-w-md rounded-lg max-h-[90dvh] overflow-y-auto p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-primary" />
              Daten und Sicherung
            </DialogTitle>
            <DialogDescription>
              Version 2.1 · Die ZIP-Sicherung enthält auch Ausleihen und leere Kisten.
            </DialogDescription>
          </DialogHeader>

          <div className="flex min-w-0 flex-col gap-3 [&_button]:whitespace-normal">
            <Button onClick={saveBackup} disabled={saving || importing} className="justify-start gap-3 h-14">
              {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <DatabaseBackup className="w-5 h-5" />}
              <div className="text-left">
                <div className="font-semibold">{saving ? "Sicherung wird erstellt …" : "Sicherung herunterladen"}</div>
                <div className="text-xs font-normal">Datenbank und Bilder als ZIP</div>
              </div>
            </Button>
            {summary && (
              <div role="status" className="rounded-md bg-muted p-3 text-sm">
                <p className="font-medium">{summary.message}</p>
                {summary.errors.length > 0 && (
                  <details className="mt-1">
                    <summary className="cursor-pointer">Hinweise ({summary.errors.length})</summary>
                    <ul className="mt-2 max-h-36 overflow-y-auto text-xs space-y-1">
                      {summary.errors.map((text, i) => <li key={i}>{text}</li>)}
                    </ul>
                  </details>
                )}
              </div>
            )}

            <Button variant="outline" className="justify-start gap-3 h-12" onClick={handleExport}>
              <Download className="w-4 h-4 shrink-0" />
              <div className="text-left">
                <div className="font-medium">Excel herunterladen</div>
                <div className="text-xs text-muted-foreground">Alle Werkzeuge als .xlsx</div>
              </div>
            </Button>

            <Button
              variant="outline"
              className="justify-start gap-3 h-12"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
            >
              {importing
                ? <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                : <Upload className="w-4 h-4 shrink-0" />}
              <div className="text-left">
                <div className="font-medium">Excel importieren</div>
                <div className="text-xs text-muted-foreground">Vorhandene Einträge überspringen</div>
              </div>
            </Button>

            <Button variant="outline" className="justify-start gap-3 h-12" onClick={handleImagesExport}>
              <Archive className="w-4 h-4 shrink-0" />
              <div className="text-left">
                <div className="font-medium">Bilder als ZIP herunterladen</div>
                <div className="text-xs text-muted-foreground">Bilder nach Werkzeugnummer benannt</div>
              </div>
            </Button>

            <Button
              variant="outline"
              className="justify-start gap-3 h-12"
              onClick={() => imageFileInputRef.current?.click()}
              disabled={importing}
            >
              {importing
                ? <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                : <Archive className="w-4 h-4 shrink-0" />}
              <div className="text-left">
                <div className="font-medium">Bilder-ZIP importieren</div>
                <div className="text-xs text-muted-foreground">Zuordnung per Werkzeugnummer</div>
              </div>
            </Button>


          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls"
            className="hidden"
            onChange={handleImportFile}
          />
          <input
            ref={imageFileInputRef}
            type="file"
            accept=".zip"
            className="hidden"
            onChange={handleImagesImport}
          />
        </DialogContent>
      </Dialog>

      {/* Username Dialog */}
      <Dialog open={usernameDialogOpen} onOpenChange={() => {}}>
        <DialogContent className="sm:max-w-sm" onPointerDownOutside={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <User className="w-5 h-5 text-primary" />
              Wie heißt du?
            </DialogTitle>
            <DialogDescription>
              Dein Name wird gespeichert, damit andere sehen können, wer ein Werkzeug in Gebrauch genommen hat.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const name = usernameInput.trim();
              if (!name) return;
              setCookieUsername(name);
              setUsernameDialogOpen(false);
            }}
            className="flex flex-col gap-3 pt-1"
          >
            <input
              autoFocus
              type="text"
              value={usernameInput}
              onChange={(e) => setUsernameInput(e.target.value)}
              placeholder="Dein Name"
              maxLength={40}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            />
            <Button type="submit" disabled={!usernameInput.trim()}>
              Speichern
            </Button>
          </form>
        </DialogContent>
      </Dialog>

    </div>
  );
}
