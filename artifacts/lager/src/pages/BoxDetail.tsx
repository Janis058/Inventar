import { useState, useRef, useEffect } from "react";
import { useRoute, Link, useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft, Plus, ImagePlus, Trash2, Edit2,
  ArrowRightLeft, Loader2, Package, Wrench, Camera, Zap, User
} from "lucide-react";

import {
  useGetBox,
  useCreateTool,
  useUpdateTool,
  useDeleteTool,
  useListBoxes,
  getGetBoxQueryKey,
  getListToolsQueryKey,
  useUpdateBox,
  useDeleteBox,
} from "@workspace/api-client-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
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

  const { data: box, isLoading: isLoadingBox, isError } = useGetBox(boxId, {
    query: { enabled: !!boxId, queryKey: getGetBoxQueryKey(boxId) }
  });
  const { data: boxes } = useListBoxes();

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
      setTimeout(() => el.classList.remove("ring-2", "ring-primary", "ring-offset-2"), 2000);
    }
  }, [box]);

  // Dialog states
  const [addToolOpen, setAddToolOpen] = useState(false);
  const [editToolId, setEditToolId] = useState<number | null>(null);
  const [moveToolId, setMoveToolId] = useState<number | null>(null);
  const [deleteToolId, setDeleteToolId] = useState<number | null>(null);
  const [editBoxOpen, setEditBoxOpen] = useState(false);
  const [deleteBoxOpen, setDeleteBoxOpen] = useState(false);

  // Forms
  const createToolForm = useForm<ToolFormValues>({
    resolver: zodResolver(toolSchema),
    defaultValues: { name: "", notes: "" }
  });
  const editToolForm = useForm<ToolFormValues>({
    resolver: zodResolver(toolSchema),
    defaultValues: { name: "", notes: "" }
  });
  const moveToolForm = useForm<z.infer<typeof moveToolSchema>>({
    resolver: zodResolver(moveToolSchema),
    defaultValues: { boxId: "" }
  });
  const editBoxForm = useForm<{ name: string; description?: string }>({
    resolver: zodResolver(z.object({ name: z.string().min(1), description: z.string().optional() })),
    defaultValues: { name: "", description: "" }
  });

  const openEditTool = (tool: any) => {
    editToolForm.reset({ name: tool.name, notes: tool.notes || "" });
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
  const [activeUploadToolId, setActiveUploadToolId] = useState<number | null>(null);

  const resizeImage = (file: File, maxPx = 1024, quality = 0.82): Promise<Blob> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const scale = Math.min(1, maxPx / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d")!.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => blob ? resolve(blob) : reject(new Error("Canvas toBlob failed")),
          "image/jpeg",
          quality,
        );
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Image load failed")); };
      img.src = url;
    });

  const uploadImageFile = async (file: File, toolId: number) => {
    setUploadingImageId(toolId);
    const blob = await resizeImage(file).catch(() => file);
    const formData = new FormData();
    formData.append("image", blob, "image.jpg");
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}api/tools/${toolId}/image`, {
        method: "POST",
        body: formData,
      });
      if (!response.ok) throw new Error("Upload failed");
      toast.success("Bild gespeichert");
      queryClient.invalidateQueries({ queryKey: getGetBoxQueryKey(boxId) });
      queryClient.invalidateQueries({ queryKey: getListToolsQueryKey() });
    } catch {
      toast.error("Fehler beim Hochladen des Bildes");
    } finally {
      setUploadingImageId(null);
      setActiveUploadToolId(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (cameraInputRef.current) cameraInputRef.current.value = "";
    }
  };

  const handleImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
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
    createTool.mutate({ data: { ...data, boxId } }, {
      onSuccess: () => {
        toast.success("Werkzeug hinzugefügt");
        createToolForm.reset();
        setAddToolOpen(false);
        queryClient.invalidateQueries({ queryKey: getGetBoxQueryKey(boxId) });
      },
      onError: () => toast.error("Fehler beim Hinzufügen")
    });
  };

  const onEditTool = (data: ToolFormValues) => {
    if (!editToolId) return;
    updateTool.mutate({ id: editToolId, data }, {
      onSuccess: () => {
        toast.success("Werkzeug aktualisiert");
        setEditToolId(null);
        queryClient.invalidateQueries({ queryKey: getGetBoxQueryKey(boxId) });
      },
      onError: () => toast.error("Fehler beim Aktualisieren")
    });
  };

  const onMoveTool = (data: z.infer<typeof moveToolSchema>) => {
    if (!moveToolId) return;
    updateTool.mutate({ id: moveToolId, data: { boxId: Number(data.boxId) } }, {
      onSuccess: () => {
        toast.success("Werkzeug verschoben");
        setMoveToolId(null);
        queryClient.invalidateQueries({ queryKey: getGetBoxQueryKey(boxId) });
      },
      onError: () => toast.error("Fehler beim Verschieben")
    });
  };

  const onDeleteTool = () => {
    if (!deleteToolId) return;
    deleteTool.mutate({ id: deleteToolId }, {
      onSuccess: () => {
        toast.success("Werkzeug gelöscht");
        setDeleteToolId(null);
        queryClient.invalidateQueries({ queryKey: getGetBoxQueryKey(boxId) });
      },
      onError: () => toast.error("Fehler beim Löschen")
    });
  };

  const onEditBox = (data: { name: string; description?: string }) => {
    updateBox.mutate({ id: boxId, data }, {
      onSuccess: () => {
        toast.success("Kiste aktualisiert");
        setEditBoxOpen(false);
        queryClient.invalidateQueries({ queryKey: getGetBoxQueryKey(boxId) });
      },
      onError: () => toast.error("Fehler beim Aktualisieren der Kiste")
    });
  };

  const onDeleteBox = () => {
    deleteBox.mutate({ id: boxId }, {
      onSuccess: () => {
        toast.success("Kiste gelöscht");
        setLocation("/");
      },
      onError: () => toast.error("Fehler beim Löschen der Kiste")
    });
  };

  const getUsername = () => {
    const match = document.cookie.split('; ').find(r => r.startsWith('lager_username='));
    return match ? decodeURIComponent(match.split('=')[1]) : undefined;
  };

  const formatInUseSince = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString('de-DE') + ', ' + d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  };

  const onToggleInUse = (tool: { id: number; inUse: boolean }) => {
    const data: { inUse: boolean; inUseBy?: string } = { inUse: !tool.inUse };
    if (!tool.inUse) data.inUseBy = getUsername();
    updateTool.mutate({ id: tool.id, data }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetBoxQueryKey(boxId) });
        queryClient.invalidateQueries({ queryKey: getListToolsQueryKey() });
      },
      onError: () => toast.error("Fehler beim Aktualisieren")
    });
  };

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
    <div className="max-w-2xl mx-auto px-4 pb-28 pt-4 space-y-4">
      {/* Hidden file inputs */}
      <input type="file" accept="image/*" ref={fileInputRef} onChange={handleImageUpload} className="hidden" />
      <input type="file" accept="image/*" capture="environment" ref={cameraInputRef} onChange={handleImageUpload} className="hidden" />

      {/* ── Header ── */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" className="shrink-0 -ml-1" asChild>
          <Link href="/"><ArrowLeft className="w-5 h-5" /></Link>
        </Button>

        <div className="flex-1 min-w-0">
          {isLoadingBox ? (
            <>
              <Skeleton className="h-6 w-40 mb-1" />
              <Skeleton className="h-3.5 w-24" />
            </>
          ) : (
            <>
              <h1 className="text-xl font-bold tracking-tight leading-tight truncate">{box?.name}</h1>
              {box?.description && (
                <p className="text-xs text-muted-foreground truncate">{box.description}</p>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {box && (
            <span className="text-sm font-mono text-muted-foreground mr-1">
              {box.tools.length} {box.tools.length === 1 ? "Teil" : "Teile"}
            </span>
          )}
          <Button variant="ghost" size="icon" onClick={openEditBox} disabled={isLoadingBox} title="Kiste bearbeiten">
            <Edit2 className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* ── Tool List ── */}
      {isLoadingBox ? (
        <div className="space-y-3">
          {[1, 2, 3].map(i => <Skeleton key={i} className="h-[88px] w-full rounded-xl" />)}
        </div>
      ) : box?.tools.length === 0 ? (
        <div className="border border-dashed rounded-xl p-12 text-center text-muted-foreground bg-card/50 flex flex-col items-center gap-3">
          <Package className="w-10 h-10 text-muted-foreground/40" />
          <div>
            <p className="font-medium">Diese Kiste ist leer</p>
            <p className="text-sm mt-0.5">Tippe auf <span className="font-semibold text-primary">+</span> um ein Werkzeug hinzuzufügen.</p>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {box?.tools.map((tool) => (
            <div
              key={tool.id}
              id={`tool-${tool.id}`}
              className={`bg-card border rounded-xl overflow-hidden transition-all ${tool.inUse ? "border-l-4 border-l-primary" : ""}`}
            >
              {/* Top row: image + info + in-use toggle */}
              <div className="flex items-center gap-3 p-3">
                {/* Image — opens lightbox if image exists, camera if not */}
                <button
                  onClick={() => {
                    if (uploadingImageId === tool.id) return;
                    if (tool.imageUrl) setLightboxUrl(tool.imageUrl);
                    else triggerCameraCapture(tool.id);
                  }}
                  className="group relative w-14 h-14 shrink-0 bg-muted rounded-lg overflow-hidden border flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-primary"
                  title={tool.imageUrl ? "Bild vergrößern" : "Foto aufnehmen"}
                >
                  {uploadingImageId === tool.id ? (
                    <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                  ) : tool.imageUrl ? (
                    <>
                      <img src={tool.imageUrl} alt={tool.name} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <span className="text-white text-[10px] font-medium">Zoom</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <Wrench className="w-5 h-5 text-muted-foreground/40 group-hover:hidden" />
                      <Camera className="w-5 h-5 text-primary hidden group-hover:block" />
                    </>
                  )}
                </button>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-semibold truncate">{tool.name}</span>
                    <span className="font-mono text-[11px] bg-muted text-muted-foreground px-1.5 py-0.5 rounded shrink-0">
                      #{tool.nummer}
                    </span>
                  </div>
                  {tool.inUse ? (
                    <span className="flex flex-col gap-0.5 mt-0.5">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                        <Zap className="w-3 h-3 fill-current" />
                        In Gebrauch
                      </span>
                      {(tool.inUseBy || tool.inUseSince) && (
                        <span className="inline-flex items-center gap-1 text-xs text-foreground/70 font-medium">
                          <User className="w-3 h-3 shrink-0" />
                          {[tool.inUseBy, tool.inUseSince ? formatInUseSince(tool.inUseSince) : null].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </span>
                  ) : tool.notes ? (
                    <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">{tool.notes}</p>
                  ) : (
                    <p className="text-xs text-muted-foreground/40 italic mt-0.5">Keine Notizen</p>
                  )}
                </div>

                {/* In-use toggle — primary action, always visible */}
                <button
                  onClick={() => onToggleInUse(tool)}
                  title={tool.inUse ? "Als verfügbar markieren" : "Als in Gebrauch markieren"}
                  className={`shrink-0 w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                    tool.inUse
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground/40 hover:text-muted-foreground hover:bg-muted"
                  }`}
                >
                  <Zap className={`w-5 h-5 ${tool.inUse ? "fill-current" : ""}`} />
                </button>
              </div>

              {/* Bottom row: action buttons */}
              <div className="flex border-t divide-x">
                <button
                  onClick={() => triggerCameraCapture(tool.id)}
                  disabled={uploadingImageId === tool.id}
                  className="flex-1 flex items-center justify-center py-2.5 text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
                  title="Foto aufnehmen"
                >
                  {uploadingImageId === tool.id
                    ? <Loader2 className="w-4 h-4 animate-spin" />
                    : <Camera className="w-4 h-4" />}
                </button>
                <button
                  onClick={() => openEditTool(tool)}
                  className="flex-1 flex items-center justify-center py-2.5 text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
                  title="Bearbeiten"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setMoveToolId(tool.id)}
                  className="flex-1 flex items-center justify-center py-2.5 text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
                  title="Verschieben"
                >
                  <ArrowRightLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setDeleteToolId(tool.id)}
                  className="flex-1 flex items-center justify-center py-2.5 text-muted-foreground hover:text-destructive hover:bg-destructive/5 transition-colors"
                  title="Löschen"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── FAB — Floating Action Button ── */}
      <button
        onClick={() => setAddToolOpen(true)}
        className="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full bg-primary text-primary-foreground shadow-lg hover:bg-primary/90 active:scale-95 transition-all flex items-center justify-center"
        title="Werkzeug hinzufügen"
        aria-label="Werkzeug hinzufügen"
      >
        <Plus className="w-6 h-6" />
      </button>

      {/* ── Dialogs ── */}

      {/* Add Tool */}
      <Dialog open={addToolOpen} onOpenChange={(open) => { setAddToolOpen(open); if (!open) createToolForm.reset(); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="w-5 h-5 text-primary" />
              Werkzeug hinzufügen
            </DialogTitle>
            <DialogDescription>Neues Werkzeug in <strong>{box?.name}</strong> erfassen.</DialogDescription>
          </DialogHeader>
          <Form {...createToolForm}>
            <form onSubmit={createToolForm.handleSubmit(onCreateTool)} className="space-y-4">
              <FormField
                control={createToolForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Bezeichnung</FormLabel>
                    <FormControl>
                      <Input placeholder="z.B. Seitenschneider 160mm" autoFocus {...field} />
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
                      <Textarea placeholder="Besonderheiten, Zustand..." className="resize-none h-20" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter className="pt-2">
                <Button type="submit" className="w-full" disabled={createTool.isPending}>
                  {createTool.isPending ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Speichere...</> : "Hinzufügen"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Edit Tool */}
      <Dialog open={!!editToolId} onOpenChange={(open) => !open && setEditToolId(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Werkzeug bearbeiten</DialogTitle>
          </DialogHeader>
          <Form {...editToolForm}>
            <form onSubmit={editToolForm.handleSubmit(onEditTool)} className="space-y-4">
              <FormField
                control={editToolForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Bezeichnung</FormLabel>
                    <FormControl><Input {...field} /></FormControl>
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
                    <FormControl><Textarea className="resize-none h-20" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter className="gap-2">
                <Button type="button" variant="outline" className="flex-1" onClick={() => setEditToolId(null)}>Abbrechen</Button>
                <Button type="submit" className="flex-1" disabled={updateTool.isPending}>
                  {updateTool.isPending ? "Speichere..." : "Speichern"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Move Tool */}
      <Dialog open={!!moveToolId} onOpenChange={(open) => !open && setMoveToolId(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Werkzeug verschieben</DialogTitle>
            <DialogDescription>Ziel-Kiste auswählen</DialogDescription>
          </DialogHeader>
          <Form {...moveToolForm}>
            <form onSubmit={moveToolForm.handleSubmit(onMoveTool)} className="space-y-4">
              <FormField
                control={moveToolForm.control}
                name="boxId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Ziel-Kiste</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger><SelectValue placeholder="Kiste auswählen..." /></SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {boxes?.filter(b => b.id !== boxId).map(b => (
                          <SelectItem key={b.id} value={b.id.toString()}>{b.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter className="gap-2">
                <Button type="button" variant="outline" className="flex-1" onClick={() => setMoveToolId(null)}>Abbrechen</Button>
                <Button type="submit" className="flex-1" disabled={updateTool.isPending}>Verschieben</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Delete Tool */}
      <Dialog open={!!deleteToolId} onOpenChange={(open) => !open && setDeleteToolId(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Werkzeug löschen?</DialogTitle>
            <DialogDescription>
              Diese Aktion kann nicht rückgängig gemacht werden.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" className="flex-1" onClick={() => setDeleteToolId(null)}>Abbrechen</Button>
            <Button type="button" variant="destructive" className="flex-1" onClick={onDeleteTool} disabled={deleteTool.isPending}>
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
            <form onSubmit={editBoxForm.handleSubmit(onEditBox)} className="space-y-4">
              <FormField
                control={editBoxForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name</FormLabel>
                    <FormControl><Input {...field} /></FormControl>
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
                    <FormControl><Input {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter className="flex-col gap-2 pt-2">
                <div className="flex gap-2">
                  <Button type="button" variant="outline" className="flex-1" onClick={() => setEditBoxOpen(false)}>Abbrechen</Button>
                  <Button type="submit" className="flex-1" disabled={updateBox.isPending}>Speichern</Button>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full text-destructive hover:text-destructive hover:bg-destructive/10"
                  onClick={() => { setEditBoxOpen(false); setDeleteBoxOpen(true); }}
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
            <DialogTitle className="text-destructive">Ganze Kiste löschen?</DialogTitle>
            <DialogDescription>
              Löscht die Kiste <strong>und alle darin enthaltenen Werkzeuge</strong> unwiderruflich.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" className="flex-1" onClick={() => setDeleteBoxOpen(false)}>Abbrechen</Button>
            <Button type="button" variant="destructive" className="flex-1" onClick={onDeleteBox} disabled={deleteBox.isPending}>
              {deleteBox.isPending ? "Lösche..." : "Ja, löschen"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <img
            src={lightboxUrl}
            alt="Vergrößerte Ansicht"
            className="max-w-full max-h-full object-contain rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
          >
            ✕
          </button>
        </div>
      )}

    </div>
  );
}
