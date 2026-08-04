import { useState, useRef } from "react";
import { Wrench, Download, Upload, Loader2, FileSpreadsheet } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export function Shell({ children }: { children: React.ReactNode }) {
  const [devOpen, setDevOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const clickCount = useRef(0);
  const clickTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls"
            className="hidden"
            onChange={handleImportFile}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
