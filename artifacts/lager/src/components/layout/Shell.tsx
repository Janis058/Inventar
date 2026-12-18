import { useState, useRef, useEffect } from "react";
import { Wrench, Download, Upload, Loader2, FileSpreadsheet, Trash2, User, Archive } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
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

  const handleReset = async () => {
    setResetting(true);
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}api/reset`, { method: "POST" });
      if (!res.ok) throw new Error("Reset fehlgeschlagen");
      toast.success("Datenbank wurde geleert");
      setResetConfirmOpen(false);
      setDevOpen(false);
      setTimeout(() => window.location.reload(), 800);
    } catch {
      toast.error("Datenbank konnte nicht geleert werden");
    } finally {
      setResetting(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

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

      toast.success(`${data.imported} Werkzeuge importiert${data.skipped ? `, ${data.skipped} übersprungen` : ""}`);
      if (data.errors?.length) {
        toast.warning(`${data.errors.length} Fehler beim Import`);
      }
      setDevOpen(false);
      // Reload so new data is visible
      setTimeout(() => window.location.reload(), 800);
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
        </div>
      </header>

      <main className="flex-1">
        {children}
      </main>

      {/* Dev Tools Dialog */}
      <Dialog open={devOpen} onOpenChange={setDevOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-primary" />
              Entwickler-Tools
            </DialogTitle>
            <DialogDescription>
              Export und Import der Datenbank als Excel-Datei.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-3 pt-2">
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
                <div className="text-xs text-muted-foreground">Werkzeuge aus .xlsx hinzufügen</div>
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
                <div className="text-xs text-muted-foreground">Bilder anhand der Werkzeugnummer zuordnen</div>
              </div>
            </Button>

            <div className="border-t pt-3 mt-1">
              <Button
                variant="outline"
                className="justify-start gap-3 h-12 w-full border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setResetConfirmOpen(true)}
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <div className="text-left">
                  <div className="font-medium">Datenbank leeren</div>
                  <div className="text-xs opacity-70">Alle Kisten und Werkzeuge löschen</div>
                </div>
              </Button>
            </div>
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

      {/* Reset Confirmation */}
      <AlertDialog open={resetConfirmOpen} onOpenChange={setResetConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Datenbank wirklich leeren?</AlertDialogTitle>
            <AlertDialogDescription>
              Alle Kisten und Werkzeuge werden unwiderruflich gelöscht. Diese Aktion kann nicht rückgängig gemacht werden.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={resetting}>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleReset}
              disabled={resetting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {resetting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Ja, alles löschen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
