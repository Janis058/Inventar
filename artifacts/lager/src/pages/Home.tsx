import { useState, useRef, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Search,
  Plus,
  ChevronRight,
  Wrench,
  Package,
  Images,
  X,
  Undo2,
  ArrowUpRight,
  ArrowRight,
  LayoutGrid,
  List,
  ArrowUpDown,
  ArrowRightLeft,
  CircleAlert,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  useListBoxes,
  useCreateBox,
  useListTools,
  type Tool,
} from "@workspace/api-client-react";
import { formatInUseSince, useLoan } from "@/hooks/use-loan";
import { Case, Photo } from "@/components/Kit";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
const boxSchema = z.object({
  name: z.string().trim().min(1, "Name ist erforderlich"),
  description: z.string().optional(),
});

type BoxFormValues = z.infer<typeof boxSchema>;

function AddBox() {
  const queryClient = useQueryClient();
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const createBox = useCreateBox();
  const form = useForm<BoxFormValues>({
    resolver: zodResolver(boxSchema),
    defaultValues: {
      name: "",
      description: "",
    },
  });

  const onSubmit = (data: BoxFormValues) => {
    createBox.mutate(
      { data },
      {
        onSuccess: () => {
          toast.success("Kiste erstellt");
          setCreateDialogOpen(false);
          form.reset();
          void queryClient.invalidateQueries();
        },
        onError: () => {
          toast.error("Fehler beim Erstellen der Kiste");
        },
      },
    );
  };

  return (
    <Dialog
      open={createDialogOpen}
      onOpenChange={(v) => {
        setCreateDialogOpen(v);
        if (!v) form.reset();
      }}
    >
      <DialogTrigger asChild>
        <Button className="gap-2 add-box">
          <Plus className="w-4 h-4" />
          Neue Kiste
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Neue Kiste anlegen</DialogTitle>
          <DialogDescription>
            Gib deiner Kiste einen Namen und bei Bedarf einen Standort.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name der Kiste</FormLabel>
                  <FormControl>
                    <Input placeholder="z.B. Elektro-Koffer A" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Beschreibung (optional)</FormLabel>
                  <FormControl>
                    <Input placeholder="z. B. Regal A, Fach 1" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter className="pt-4">
              <Button type="submit" disabled={createBox.isPending}>
                {createBox.isPending ? "Erstelle..." : "Kiste erstellen"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

const collator = new Intl.Collator("de", {
  numeric: true,
  sensitivity: "base",
});
const normalize = (s: string) =>
  s
    .toLocaleLowerCase("de")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss");
function lastLoan(a: Tool, b: Tool) {
  return (b.inUseSince ?? "").localeCompare(a.inUseSince ?? "");
}
function borrower(tool: Tool) {
  const when = tool.inUseSince ? formatInUseSince(tool.inUseSince) : "";
  return [tool.inUseBy, when].filter(Boolean).join(" · ") || "In Gebrauch";
}
function toolLink(tool: Tool) {
  return (
    <Link
      className="tool-link"
      href={"/boxes/" + tool.boxId}
      onClick={(e) => {
        if (!e.ctrlKey && !e.metaKey)
          sessionStorage.setItem("focusTool", String(tool.id));
      }}
    >
      <Photo tool={tool} />
      <span>
        <strong>{tool.name}</strong>
        <small>
          {tool.boxName} <span className="serial">#{tool.nummer}</span>
        </small>
      </span>
    </Link>
  );
}
function Loans({ tools }: { tools: Tool[] }) {
  const { toggleInUse, loanPending } = useLoan();
  return (
    <aside className="loans">
      <div className="board-title">
        <h2>
          In Gebrauch <span className="num">{tools.length}</span>
        </h2>
        <Link href="/ausleihen" className="text-link">
          Alle <ArrowRight size={16} />
        </Link>
      </div>
      <div className="loan-list">
        {tools.length === 0 && (
          <div className="no-loans">
            <ArrowRightLeft size={24} />
            <strong>Keine offenen Ausleihen</strong>
            <Link href="/werkzeuge">Zu den Werkzeugen</Link>
          </div>
        )}
        {tools.slice(0, 5).map((t) => (
          <div className="loan-item" key={t.id}>
            <Link
              className="tool-link"
              href={"/boxes/" + t.boxId}
              onClick={() => sessionStorage.setItem("focusTool", String(t.id))}
            >
              <Photo tool={t} />
              <span>
                <strong>{t.name}</strong>
                <small>{t.boxName}</small>
                <small className="borrowed">{borrower(t)}</small>
              </span>
            </Link>
            <button
              className="back-btn"
              title="Zurückgeben"
              aria-label={t.name + " zurückgeben"}
              disabled={loanPending}
              onClick={() => toggleInUse(t)}
            >
              <Undo2 size={17} />
            </button>
          </div>
        ))}
        {tools.length > 5 && (
          <Link className="see-all" href="/ausleihen">
            Alle {tools.length} Ausleihen ansehen <ArrowRight size={15} />
          </Link>
        )}
      </div>
    </aside>
  );
}
function ToolTable({ items, title }: { items: Tool[]; title: string }) {
  const [limit, setLimit] = useState(40);
  const { toggleInUse, loanPending } = useLoan();
  return (
    <section className="table-area">
      <div className="board-title">
        <h2>
          {title} <span className="num">{items.length}</span>
        </h2>
      </div>
      <div className="tool-table">
        <div className="tool-columns" aria-hidden="true">
          <span>Werkzeug und Kiste</span>
          <span>Status</span>
          <span>Aktion</span>
        </div>
        {items.slice(0, limit).map((t) => (
          <div key={t.id} className="tool-columns">
            {toolLink(t)}
            <div className="tool-state">
              <span className={t.inUse ? "taken" : "available"}>
                {t.inUse ? "In Gebrauch" : "Verfügbar"}
              </span>
              {t.inUse && <small>{borrower(t)}</small>}
            </div>
            <button
              className="loan-btn"
              disabled={loanPending}
              onClick={() => toggleInUse(t)}
              aria-label={t.name + (t.inUse ? " zurückgeben" : " ausleihen")}
            >
              {t.inUse ? <Undo2 /> : <ArrowUpRight />}
              {t.inUse ? "Zurückgeben" : "Ausleihen"}
            </button>
          </div>
        ))}
        {limit < items.length && (
          <button className="see-all" onClick={() => setLimit((l) => l + 40)}>
            Weitere Werkzeuge anzeigen
          </button>
        )}
      </div>
    </section>
  );
}
export default function Home() {
  const [page] = useLocation(),
    home = page === "/",
    loans = page === "/ausleihen";
  const {
    data: boxes = [],
    isLoading: boxesLoading,
    isError: boxError,
    refetch: retryBoxes,
  } = useListBoxes();
  const {
    data: tools = [],
    isLoading: toolsLoading,
    isError: toolError,
    refetch: retryTools,
  } = useListTools();
  const [query, search] = useState("");
  const [list, setList] = useState(() => {
    try {
      return localStorage.getItem("lager-view") === "list";
    } catch {
      return false;
    }
  });
  const [order, sort] = useState("name");
  const [status, filter] = useState("all");
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (
        e.key !== "/" ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        document.querySelector('[role="dialog"]') ||
        (e.target instanceof HTMLElement &&
          e.target.closest("input,textarea,select,[contenteditable]"))
      )
        return;
      e.preventDefault();
      field.current?.focus();
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  function changeList(next: boolean) {
    setList(next);
    try {
      localStorage.setItem("lager-view", next ? "list" : "grid");
    } catch {}
  }
  const words = normalize(query.trim().replace(/^#/, "")).split(/\s+/),
    searching = !!query.trim();
  const matches = (text: string) =>
    words.every((w) => normalize(text).includes(w));
  const active = tools.filter((t) => t.inUse).sort(lastLoan);
  const imageCount = tools.filter((t) => t.imageUrl).length;
  const counts = new Map<number, number>();
  for (const t of active) counts.set(t.boxId, (counts.get(t.boxId) ?? 0) + 1);
  const results = (loans ? active : tools).filter(
    (t) =>
      (home || loans || status === "all" || t.inUse === (status === "out")) &&
      (!searching ||
        matches([t.name, t.nummer, t.boxName, t.inUseBy, t.notes].join(" "))),
  );
  if (!loans) results.sort((a, b) => collator.compare(a.name, b.name));
  const shown = boxes
    .filter((b) => !searching || matches([b.name, b.description].join(" ")))
    .sort(
      (a, b) =>
        (order === "size"
          ? b.toolCount - a.toolCount
          : order === "new"
            ? b.createdAt.localeCompare(a.createdAt)
            : 0) || collator.compare(a.name, b.name),
    );
  const loading = boxesLoading || toolsLoading,
    error = boxError || toolError,
    ready = !loading && !error;
  const title = home ? "Lagerübersicht" : loans ? "Ausleihen" : "Werkzeuge";
  const placeholder = home
    ? "Werkzeug, Nr. oder Kiste suchen"
    : loans
      ? "Werkzeug oder Person suchen"
      : "Name, Nummer oder Kiste suchen";
  const empty = (!home || !shown.length) && !results.length;
  return (
    <div className="wrap warehouse">
      <section className={home ? "blueprint" : "inventory-title"}>
        {home && (
          <img
            className="drawing"
            src={import.meta.env.BASE_URL + "spanner.svg"}
            alt=""
          />
        )}
        <div className="mast">
          <h1>{title}</h1>
          {home && (
            <div className="stock">
              <span>
                <Package />
                <b>{ready ? boxes.length : "–"}</b>
                {boxes.length === 1 ? "Kiste" : "Kisten"}
              </span>
              <Link href="/werkzeuge">
                <Wrench />
                <b>{ready ? tools.length : "–"}</b>
                {tools.length === 1 ? "Werkzeug" : "Werkzeuge"}
              </Link>
              <span>
                <Images />
                <b>{ready ? imageCount : "–"}</b>
                {imageCount === 1 ? "Bild" : "Bilder"}
              </span>
            </div>
          )}
          <div className="finder" role="search">
            <Search />
            <input
              ref={field}
              value={query}
              type="text"
              placeholder={placeholder}
              aria-label={placeholder}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") search("");
              }}
            />
            {query ? (
              <button
                onClick={() => {
                  search("");
                  field.current?.focus();
                }}
                aria-label="Suche löschen"
              >
                <X size={19} />
              </button>
            ) : (
              <kbd>/</kbd>
            )}
          </div>
        </div>
        {!home && !loans && (
          <div className="filters">
            {[
              ["all", "Alle"],
              ["free", "Verfügbar"],
              ["out", "In Gebrauch"],
            ].map(([value, label]) => (
              <button
                key={value}
                aria-pressed={status === value}
                onClick={() => filter(value)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </section>
      {loading ? (
        <div className="blank" role="status">
          Inventar wird geladen …
        </div>
      ) : error ? (
        <div role="alert" className="blank">
          <CircleAlert />
          <strong>Inventar konnte nicht geladen werden.</strong>
          <Button
            onClick={() => {
              void retryBoxes();
              void retryTools();
            }}
          >
            Erneut versuchen
          </Button>
        </div>
      ) : (
        <>
          <div role="status" className="sr-only">
            {searching &&
              results.length +
                (results.length === 1 ? " Werkzeug" : " Werkzeuge") +
                (home
                  ? ", " +
                    shown.length +
                    (shown.length === 1 ? " Kiste" : " Kisten")
                  : "")}
          </div>
          {(searching || !home) &&
            (empty ? (
              <div className="blank">
                <Search />
                <strong>
                  {searching
                    ? "Keine Treffer"
                    : loans
                      ? "Keine offenen Ausleihen"
                      : "Keine passenden Werkzeuge"}
                </strong>
                {searching ? (
                  <button
                    className="text-link"
                    onClick={() => {
                      search("");
                      field.current?.focus();
                    }}
                  >
                    Suche löschen
                  </button>
                ) : (
                  <Link className="text-link" href="/">
                    Zur Lagerübersicht
                  </Link>
                )}
              </div>
            ) : (
              !!results.length && (
                <ToolTable
                  key={query + status}
                  items={results}
                  title={
                    loans
                      ? "In Gebrauch"
                      : searching
                        ? "Gefundene Werkzeuge"
                        : "Bestand"
                  }
                />
              )
            ))}
          {home && (!searching || !!shown.length) && (
            <div className={"board" + (searching ? " matches" : "")}>
              <section className="cases">
                <div className="board-title">
                  <h2>
                    {searching ? "Gefundene Kisten" : "Kisten"}{" "}
                    <span className="num">{shown.length}</span>
                  </h2>
                  <div className="case-options">
                    <label className="sorting" title="Kisten sortieren">
                      <ArrowUpDown size={16} />
                      <span>
                        {order === "size"
                          ? "Anzahl"
                          : order === "new"
                            ? "Neueste"
                            : "A–Z"}
                      </span>
                      <select
                        aria-label="Kisten sortieren"
                        value={order}
                        onChange={(e) => sort(e.target.value)}
                      >
                        <option value="name">Name A–Z</option>
                        <option value="size">Meiste Werkzeuge</option>
                        <option value="new">Neueste zuerst</option>
                      </select>
                    </label>
                    <div className="view-buttons">
                      <button
                        title="Kachelansicht"
                        aria-label="Kachelansicht"
                        aria-pressed={!list}
                        onClick={() => changeList(false)}
                      >
                        <LayoutGrid />
                      </button>
                      <button
                        title="Listenansicht"
                        aria-label="Listenansicht"
                        aria-pressed={list}
                        onClick={() => changeList(true)}
                      >
                        <List />
                      </button>
                    </div>
                  </div>
                  <AddBox />
                </div>
                {!boxes.length ? (
                  <div className="blank">
                    <Case id={1} />
                    <strong>Noch keine Kisten</strong>
                    <p>Lege über „Neue Kiste“ deinen ersten Lagerplatz an.</p>
                  </div>
                ) : (
                  <div className={"case-grid" + (list ? " rows" : "")}>
                    {shown.map((b) => (
                      <Link
                        key={b.id}
                        href={"/boxes/" + b.id}
                        className="case-link"
                      >
                        <Case id={b.id} />
                        <div className="case-main">
                          <h3>{b.name}</h3>
                          {b.description && <p>{b.description}</p>}
                          <div className="case-info">
                            {b.toolCount === 0
                              ? "Leer"
                              : b.toolCount +
                                (b.toolCount === 1
                                  ? " Werkzeug"
                                  : " Werkzeuge")}
                            {counts.has(b.id) && (
                              <span className="taken">
                                {counts.get(b.id)} in Gebrauch
                              </span>
                            )}
                          </div>
                        </div>
                        <ChevronRight className="go" size={18} />
                      </Link>
                    ))}
                  </div>
                )}
              </section>
              {!searching && <Loans tools={active} />}
            </div>
          )}
        </>
      )}
    </div>
  );
}
