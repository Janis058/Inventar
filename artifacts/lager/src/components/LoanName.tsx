import { createContext, useContext, useState, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export function rememberName(name: string) {
  document.cookie =
    "lager_username=" +
    encodeURIComponent(name) +
    "; Max-Age=31536000; Path=/; SameSite=Lax";
}
function readName() {
  const pair = document.cookie
    .split(/;\s*/)
    .find((p) => p.startsWith("lager_username="));
  try {
    return decodeURIComponent(
      pair?.slice("lager_username=".length) ?? "",
    ).trim();
  } catch {
    return "";
  }
}
type ContinueLoan = (name: string) => void;
const Names = createContext<(accept: ContinueLoan) => void>(() => {});
export const useLoanName = () => useContext(Names);

export function NameProvider({ children }: { children: ReactNode }) {
  const [accept, setAccept] = useState<ContinueLoan | null>(null);
  function getName(callback: ContinueLoan) {
    const name = readName();
    if (name) callback(name);
    else setAccept(() => callback);
  }
  return (
    <Names.Provider value={getName}>
      {children}
      <Dialog
        open={!!accept}
        onOpenChange={(open) => {
          if (!open) setAccept(null);
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Werkzeug ausleihen</DialogTitle>
            <DialogDescription>
              Wer leiht das Werkzeug aus? Dieser Browser merkt sich deinen Namen
              für weitere Ausleihen.
            </DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              const name = String(
                new FormData(e.currentTarget).get("name") ?? "",
              ).trim();
              if (!name) return;
              rememberName(name);
              setAccept(null);
              accept?.(name);
            }}
          >
            <label className="grid gap-2 text-sm font-semibold">
              Dein Name
              <input
                className="rounded-md border p-2 text-base font-normal"
                required
                autoFocus
                autoComplete="given-name"
                name="name"
                maxLength={40}
                pattern=".*\S.*"
              />
            </label>
            <Button type="submit">Ausleihen</Button>
          </form>
        </DialogContent>
      </Dialog>
    </Names.Provider>
  );
}
