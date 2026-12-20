import { resizeImage } from "@/lib/images";
import { formatInUseSince, useLoan } from "@/hooks/use-loan";
import { useState, useRef, useEffect } from "react";
import { useRoute, Link, useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Plus,
  ImagePlus,
  Trash2,
  Edit2,
  ArrowRightLeft,
  Loader2,
  Package,
  Camera,
} from "lucide-react";

import {
  useGetBox,
  useCreateTool,
  useUpdateTool,
  useDeleteTool,
  useListBoxes,
  getGetBoxQueryKey,
  getListBoxesQueryKey,
  useUpdateBox,
  useDeleteBox,
} from "@workspace/api-client-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Photo } from "@/components/Kit";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Ellipsis, Undo2, ArrowUpRight, Search, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// --- Schemas ---
const toolSchema = z.object({
  quantity: z.coerce
    .number()
    .int("Bitte eine ganze Stückzahl eingeben.")
    .min(1, "Mindestens 1 Stück.")
    .max(2147483647),
  name: z.string().min(1, "Name ist erforderlich"),
  notes: z.string().optional(),
});
type ToolFormValues = z.infer<typeof toolSchema>;

const moveToolSchema = z.object({
  boxId: z.string().min(1, "Kiste auswählen"),
});

// --- Main Page Component ---
export default function BoxDetail() {
  const [, params] = useRoute("/boxes/:id");
  const [, setLocation] = useLocation();
  const boxId = Number(params?.id);
  const queryClient = useQueryClient();

  const {
    data: box,
    isLoading: isLoadingBox,
    isError,
  } = useGetBox(boxId, {
    query: { enabled: !!boxId, queryKey: getGetBoxQueryKey(boxId) },
  });

  // Mutations
  const createTool = useCreateTool();
  const updateTool = useUpdateTool();
  const deleteTool = useDeleteTool();
  const updateBox = useUpdateBox();
  const deleteBox = useDeleteBox();

  // Lightbox
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Scroll to focused tool (set by Home.tsx via sessionStorage)
  useEffect(() => {
    if (!box) return;
    const focusId = sessionStorage.getItem("focusTool");
    if (!focusId) return;
    sessionStorage.removeItem("focusTool");
    const el = document.getElementById(`tool-${focusId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("ring-2", "ring-primary", "ring-offset-2");
      setTimeout(
        () => el.classList.remove("ring-2", "ring-primary", "ring-offset-2"),
        2000,
      );
    }
  }, [box]);

  // Dialog states
  const [addToolOpen, setAddToolOpen] = useState(false);
  const [editToolId, setEditToolId] = useState<number | null>(null);
  const [moveToolId, setMoveToolId] = useState<number | null>(null);
  const { data: boxes } = useListBoxes({
    query: { queryKey: getListBoxesQueryKey(), enabled: moveToolId !== null },
  });
  const [deleteToolId, setDeleteToolId] = useState<number | null>(null);
  const [editBoxOpen, setEditBoxOpen] = useState(false);
  const [deleteBoxOpen, setDeleteBoxOpen] = useState(false);

  // Forms
  const createToolForm = useForm<ToolFormValues>({
    resolver: zodResolver(toolSchema),
    defaultValues: { name: "", notes: "", quantity: 1 },
  });
  const editToolForm = useForm<ToolFormValues>({
    resolver: zodResolver(toolSchema),
    defaultValues: { name: "", notes: "", quantity: 1 },
  });
  const moveToolForm = useForm<z.infer<typeof moveToolSchema>>({
    resolver: zodResolver(moveToolSchema),
    defaultValues: { boxId: "" },
  });
  const editBoxForm = useForm<{ name: string; description?: string }>({
    resolver: zodResolver(
      z.object({ name: z.string().min(1), description: z.string().optional() }),
    ),
    defaultValues: { name: "", description: "" },
  });

  const openEditTool = (tool: any) => {
    editToolForm.reset({
      name: tool.name,
      notes: tool.notes || "",
      quantity: tool.quantity ?? 1,
    });
    setEditToolId(tool.id);
  };

  const openEditBox = () => {
    if (box) {
      editBoxForm.reset({ name: box.name, description: box.description || "" });
      setEditBoxOpen(true);
    }
  };

  // Image upload
  const [uploadingImageId, setUploadingImageId] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [activeUploadToolId, setActiveUploadToolId] = useState<number | null>(
    null,
  );

  const [savingBoxImage, setSavingBoxImage] = useState(false);
  async function saveBoxImage(file: File) {
    setSavingBoxImage(true);
    try {
      const form = new FormData();
      form.append("image", await resizeImage(file), "kiste.jpg");
      const result = await fetch(
        import.meta.env.BASE_URL + "api/boxes/" + boxId + "/image",
        { method: "POST", body: form },
      );
      if (!result.ok) throw new Error("Upload fehlgeschlagen");
      await queryClient.invalidateQueries();
      toast.success("Kistenbild gespeichert");
    } catch {
      toast.error(
        "Das Bild konnte nicht gespeichert werden. Bitte versuche eine andere Bilddatei.",
      );
    } finally {
      setSavingBoxImage(false);
    }
  }
  const uploadImageFile = async (file: File, toolId: number) => {
    setUploadingImageId(toolId);
    const blob = await resizeImage(file).catch(() => file);
    const formData = new FormData();
    formData.append("image", blob, "image.jpg");
    try {
      const response = await fetch(
        `${import.meta.env.BASE_URL}api/tools/${toolId}/image`,
        {
          method: "POST",
          body: formData,
        },
      );
      if (!response.ok) throw new Error("Upload failed");
      toast.success("Bild gespeichert");
      queryClient.invalidateQueries();
    } catch {
      toast.error("Fehler beim Hochladen des Bildes");
    } finally {
      setUploadingImageId(null);
      setActiveUploadToolId(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (cameraInputRef.current) cameraInputRef.current.value = "";
    }
  };

  const handleImageUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file || !activeUploadToolId) return;
    await uploadImageFile(file, activeUploadToolId);
  };

  const triggerImageUpload = (toolId: number) => {
    setActiveUploadToolId(toolId);
    fileInputRef.current?.click();
  };

  const triggerCameraCapture = (toolId: number) => {
    setActiveUploadToolId(toolId);
    cameraInputRef.current?.click();
  };

  // Actions
  const onCreateTool = (data: ToolFormValues) => {
    createTool.mutate(
      { data: { ...data, boxId } },
      {
        onSuccess: () => {
          toast.success("Werkzeug hinzugefügt");
          createToolForm.reset();
          setAddToolOpen(false);
          queryClient.invalidateQueries();
        },
        onError: () => toast.error("Fehler beim Hinzufügen"),
      },
    );
  };

  const onEditTool = (data: ToolFormValues) => {
    if (!editToolId) return;
    updateTool.mutate(
      { id: editToolId, data },
      {
        onSuccess: () => {
          toast.success("Werkzeug aktualisiert");
          setEditToolId(null);
          queryClient.invalidateQueries();
        },
        onError: () => toast.error("Fehler beim Aktualisieren"),
      },
    );
  };

  const onMoveTool = (data: z.infer<typeof moveToolSchema>) => {
    if (!moveToolId) return;
    updateTool.mutate(
      { id: moveToolId, data: { boxId: Number(data.boxId) } },
      {
        onSuccess: () => {
          toast.success("Werkzeug verschoben");
          setMoveToolId(null);
          queryClient.invalidateQueries();
        },
        onError: () => toast.error("Fehler beim Verschieben"),
      },
    );
  };

  const onDeleteTool = () => {
    if (!deleteToolId) return;
    deleteTool.mutate(
      { id: deleteToolId },
      {
        onSuccess: () => {
          toast.success("Werkzeug im Papierkorb");
          setDeleteToolId(null);
          queryClient.invalidateQueries();
        },
        onError: () => toast.error("Fehler beim Löschen"),
      },
    );
  };

  const onEditBox = (data: { name: string; description?: string }) => {
    updateBox.mutate(
      { id: boxId, data },
      {
        onSuccess: () => {
          toast.success("Kiste aktualisiert");
          setEditBoxOpen(false);
          queryClient.invalidateQueries();
        },
        onError: () => toast.error("Fehler beim Aktualisieren der Kiste"),
      },
    );
  };

  const onDeleteBox = () => {
    deleteBox.mutate(
      { id: boxId },
      {
        onSuccess: () => {
          toast.success("Kiste im Papierkorb");
          void queryClient.invalidateQueries();
          setLocation("/");
        },
        onError: () =>
          toast.error(
            "Kiste konnte nicht verschoben werden. Bitte Sicherung prüfen.",
          ),
      },
    );
  };

  const { toggleInUse, loanPending } = useLoan();

  const [find, setFind] = useState("");
  const visible =
    box?.tools.filter((t) =>
      [t.name, t.nummer, t.notes, t.inUseBy]
        .join(" ")
        .toLocaleLowerCase("de")
        .includes(find.trim().replace(/^#/, "").toLocaleLowerCase("de")),
    ) ?? [];
  if (isError) {
    return (
      <div className="container mx-auto px-4 py-24 text-center">
        <h2 className="text-2xl font-bold">Kiste nicht gefunden</h2>
        <Button className="mt-4" asChild>
          <Link href="/">Zurück zur Übersicht</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="wrap warehouse box-screen">
      {/* Hidden file inputs */}
      <input
        type="file"
        accept="image/*"
        ref={fileInputRef}
        onChange={handleImageUpload}
        className="hidden"
      />
      <input
        type="file"
        accept="image/*"
        capture="environment"
        ref={cameraInputRef}
        onChange={handleImageUpload}
        className="hidden"
      />

      <Link href="/" className="text-link crumb">
        <ArrowLeft size={16} />
        Alle Kisten
      </Link>
      {isLoadingBox ? (
        <div className="blank">Kiste wird geladen …</div>
      ) : (
        box && (
          <>
            <div className="box-heading">
              <div>
                <h1>{box.name}</h1>
                <label className="box-photo-action">
                  {savingBoxImage
                    ? "Bild wird gespeichert …"
                    : box.imageUrl
                      ? "Kistenbild ändern"
                      : "Kistenbild hinzufügen"}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={savingBoxImage}
                    className="sr-only"
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0];
                      event.currentTarget.value = "";
                      if (file) void saveBoxImage(file);
                    }}
                  />
                </label>
                {box.description && <p>{box.description}</p>}
              </div>
              <button
                className="edit-box"
                title="Kiste bearbeiten"
                aria-label="Kiste bearbeiten"
                onClick={openEditBox}
              >
                <Edit2 size={17} />
              </button>
              <Button
                onClick={() => setAddToolOpen(true)}
                className="gap-2 add-tool"
              >
                <Plus size={18} />
                Werkzeug hinzufügen
              </Button>
            </div>
            <div className="box-toolbar">
              <h2>
                Werkzeuge <span className="num">{visible.length}</span>
              </h2>
              <div role="search" className="finder">
                <Search />
                <input
                  aria-label="In dieser Kiste suchen"
                  placeholder="In dieser Kiste suchen"
                  value={find}
                  onChange={(e) => setFind(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setFind("");
                  }}
                />
                {find && (
                  <button
                    aria-label="Suche löschen"
                    onClick={() => setFind("")}
                  >
                    <X size={17} />
                  </button>
                )}
              </div>
            </div>
            {!visible.length ? (
              <div className="blank">
                <Package />
                <strong>
                  {find ? "Keine Treffer" : "Diese Kiste ist leer"}
                </strong>
                {find ? (
                  <button onClick={() => setFind("")} className="text-link">
                    Suche löschen
                  </button>
                ) : (
                  <button
                    onClick={() => setAddToolOpen(true)}
                    className="text-link"
                  >
                    Erstes Werkzeug hinzufügen
                  </button>
                )}
              </div>
            ) : (
              <div className="tool-table">
                {visible.map((tool) => (
                  <div key={tool.id} id={"tool-" + tool.id} className="box-row">
                    <button
                      className="shot"
                      disabled={uploadingImageId === tool.id}
                      onClick={() =>
                        tool.imageUrl
                          ? setLightboxUrl(tool.imageUrl)
                          : triggerCameraCapture(tool.id)
                      }
                      title={
                        tool.imageUrl ? "Bild vergrößern" : "Foto aufnehmen"
                      }
                      aria-label={
                        tool.name +
                        (tool.imageUrl ? " vergrößern" : " fotografieren")
                      }
                    >
                      <Photo tool={tool} />
                      {uploadingImageId === tool.id ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        !tool.imageUrl && <Camera />
                      )}
                    </button>
                    <div className="item-copy">
                      <div>
                        <strong>{tool.name}</strong>{" "}
                        <span className="serial">#{tool.nummer}</span>
                        {(tool.quantity ?? 1) > 1 && (
                          <span className="quantity">{tool.quantity} Stk.</span>
                        )}
                      </div>
                      {tool.notes && <small>{tool.notes}</small>}
                    </div>
                    <div className="tool-state">
                      <span className={tool.inUse ? "taken" : "available"}>
                        {tool.inUse ? "In Gebrauch" : "Verfügbar"}
                      </span>
                      {tool.inUse && (
                        <small>
                          {[
                            tool.inUseBy,
                            tool.inUseSince &&
                              formatInUseSince(tool.inUseSince),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                      )}
                    </div>
                    <button
                      className="loan-btn"
                      disabled={loanPending}
                      onClick={() => toggleInUse(tool)}
                      aria-label={
                        tool.name + (tool.inUse ? " zurückgeben" : " nutzen")
                      }
                    >
                      {tool.inUse ? <Undo2 /> : <ArrowUpRight />}
                      {tool.inUse ? "Zurückgeben" : "Nutzen"}
                    </button>
                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger
                        className="more"
                        aria-label={"Aktionen für " + tool.name}
                      >
                        <Ellipsis size={21} />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="item-menu">
                        <DropdownMenuItem onSelect={() => openEditTool(tool)}>
                          <Edit2 />
                          Bearbeiten
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => {
                            moveToolForm.reset();
                            setMoveToolId(tool.id);
                          }}
                        >
                          <ArrowRightLeft />
                          Verschieben
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          disabled={uploadingImageId === tool.id}
                          onSelect={() => triggerCameraCapture(tool.id)}
                        >
                          <Camera />
                          Foto aufnehmen
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={uploadingImageId === tool.id}
                          onSelect={() => triggerImageUpload(tool.id)}
                        >
                          <ImagePlus />
                          Bild auswählen
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onSelect={() => setDeleteToolId(tool.id)}
                          className="text-destructive"
                        >
                          <Trash2 />
                          In den Papierkorb
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                ))}
              </div>
            )}
          </>
        )
      )}
      {/* ── Dialogs ── */}

      {/* Add Tool */}
      <Dialog
        open={addToolOpen}
        onOpenChange={(open) => {
          setAddToolOpen(open);
          if (!open) createToolForm.reset();
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="w-5 h-5 text-primary" />
              Werkzeug hinzufügen
            </DialogTitle>
            <DialogDescription>
              Neues Werkzeug in <strong>{box?.name}</strong> erfassen.
            </DialogDescription>
          </DialogHeader>
          <Form {...createToolForm}>
            <form
              onSubmit={createToolForm.handleSubmit(onCreateTool)}
              className="space-y-4"
            >
              <FormField
                control={createToolForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Bezeichnung</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="z.B. Seitenschneider 160mm"
                        autoFocus
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={createToolForm.control}
                name="quantity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Stückzahl</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={1}
                        max={2147483647}
                        step={1}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={createToolForm.control}
                name="notes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Notizen (optional)</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Besonderheiten, Zustand..."
                        className="resize-none h-20"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter className="pt-2">
                <Button
                  type="submit"
                  className="w-full"
                  disabled={createTool.isPending}
                >
                  {createTool.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Speichere...
                    </>
                  ) : (
                    "Hinzufügen"
                  )}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Edit Tool */}
      <Dialog
        open={!!editToolId}
        onOpenChange={(open) => !open && setEditToolId(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Werkzeug bearbeiten</DialogTitle>
          </DialogHeader>
          <Form {...editToolForm}>
            <form
              onSubmit={editToolForm.handleSubmit(onEditTool)}
              className="space-y-4"
            >
              <FormField
                control={editToolForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Bezeichnung</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={editToolForm.control}
                name="quantity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Stückzahl</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={1}
                        max={2147483647}
                        step={1}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={editToolForm.control}
                name="notes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Notizen</FormLabel>
                    <FormControl>
                      <Textarea className="resize-none h-20" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => setEditToolId(null)}
                >
                  Abbrechen
                </Button>
                <Button
                  type="submit"
                  className="flex-1"
                  disabled={updateTool.isPending}
                >
                  {updateTool.isPending ? "Speichere..." : "Speichern"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Move Tool */}
      <Dialog
        open={!!moveToolId}
        onOpenChange={(open) => !open && setMoveToolId(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Werkzeug verschieben</DialogTitle>
            <DialogDescription>Ziel-Kiste auswählen</DialogDescription>
          </DialogHeader>
          <Form {...moveToolForm}>
            <form
              onSubmit={moveToolForm.handleSubmit(onMoveTool)}
              className="space-y-4"
            >
              <FormField
                control={moveToolForm.control}
                name="boxId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Ziel-Kiste</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Kiste auswählen..." />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {boxes
                          ?.filter((b) => b.id !== boxId)
                          .map((b) => (
                            <SelectItem key={b.id} value={b.id.toString()}>
                              {b.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => setMoveToolId(null)}
                >
                  Abbrechen
                </Button>
                <Button
                  type="submit"
                  className="flex-1"
                  disabled={updateTool.isPending}
                >
                  Verschieben
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Delete Tool */}
      <Dialog
        open={!!deleteToolId}
        onOpenChange={(open) => !open && setDeleteToolId(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Werkzeug löschen?</DialogTitle>
            <DialogDescription>
              Das Werkzeug bleibt 30 Tage lang im Papierkorb. Du kannst es in
              den Einstellungen wiederherstellen.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => setDeleteToolId(null)}
            >
              Abbrechen
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="flex-1"
              onClick={onDeleteTool}
              disabled={deleteTool.isPending}
            >
              {deleteTool.isPending ? "Lösche..." : "Löschen"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Box */}
      <Dialog open={editBoxOpen} onOpenChange={setEditBoxOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Kiste bearbeiten</DialogTitle>
          </DialogHeader>
          <Form {...editBoxForm}>
            <form
              onSubmit={editBoxForm.handleSubmit(onEditBox)}
              className="space-y-4"
            >
              <FormField
                control={editBoxForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={editBoxForm.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Beschreibung</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter className="flex-col gap-2 pt-2">
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={() => setEditBoxOpen(false)}
                  >
                    Abbrechen
                  </Button>
                  <Button
                    type="submit"
                    className="flex-1"
                    disabled={updateBox.isPending}
                  >
                    Speichern
                  </Button>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full text-destructive hover:text-destructive hover:bg-destructive/10"
                  onClick={() => {
                    setEditBoxOpen(false);
                    setDeleteBoxOpen(true);
                  }}
                >
                  <Trash2 className="w-4 h-4 mr-2" />
                  Kiste löschen
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Delete Box */}
      <Dialog open={deleteBoxOpen} onOpenChange={setDeleteBoxOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-destructive">
              Ganze Kiste löschen?
            </DialogTitle>
            <DialogDescription>
              Die Kiste <strong>und alle darin enthaltenen Werkzeuge</strong>{" "}
              bleiben 30 Tage im Papierkorb. Du kannst sie in den Einstellungen
              gemeinsam wiederherstellen.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => setDeleteBoxOpen(false)}
            >
              Abbrechen
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="flex-1"
              onClick={onDeleteBox}
              disabled={deleteBox.isPending}
            >
              {deleteBox.isPending ? "Lösche..." : "Ja, löschen"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!lightboxUrl}
        onOpenChange={(open) => {
          if (!open) setLightboxUrl(null);
        }}
      >
        <DialogContent className="sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Werkzeugfoto</DialogTitle>
            <DialogDescription className="sr-only">
              Vergrößerte Ansicht
            </DialogDescription>
          </DialogHeader>
          {lightboxUrl && (
            <img
              className="max-h-[70dvh] object-contain mx-auto"
              alt="Werkzeug"
              src={lightboxUrl}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
