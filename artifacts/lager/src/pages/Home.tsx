import { useState, useRef, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Search, Plus, Box as BoxIcon, ChevronRight, Wrench, Package, Zap } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { 
  useListBoxes, 
  useSearchTools, 
  useGetStats,
  useCreateBox,
  useListTools,
  useUpdateTool,
  getListBoxesQueryKey,
  getGetStatsQueryKey,
  getSearchToolsQueryKey,
  getListToolsQueryKey,
} from "@workspace/api-client-react";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useDebounce } from "@/hooks/use-debounce";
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
  name: z.string().min(1, "Name ist erforderlich"),
  description: z.string().optional(),
});

type BoxFormValues = z.infer<typeof boxSchema>;

export default function Home() {
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebounce(searchQuery, 300);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [, setLocation] = useLocation();

  const { data: boxes, isLoading: isLoadingBoxes } = useListBoxes();
  const { data: stats, isLoading: isLoadingStats } = useGetStats();
  const { data: inUseTools } = useListTools({ inUse: true });
  
  const { data: searchResults, isFetching: isSearching } = useSearchTools(
    { q: debouncedSearch },
    { query: { enabled: debouncedSearch.length > 0, queryKey: getSearchToolsQueryKey({ q: debouncedSearch }) } }
  );

  const queryClient = useQueryClient();
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const createBox = useCreateBox();
  const updateTool = useUpdateTool();

  const getUsername = () => {
    const match = document.cookie.split('; ').find(r => r.startsWith('lager_username='));
    return match ? decodeURIComponent(match.split('=')[1]) : undefined;
  };

  const formatInUseSince = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString('de-DE') + ', ' + d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  };

  const toggleInUse = (tool: { id: number; inUse: boolean }) => {
    const data: { inUse: boolean; inUseBy?: string } = { inUse: !tool.inUse };
    if (!tool.inUse) data.inUseBy = getUsername();
    updateTool.mutate({ id: tool.id, data }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListToolsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getSearchToolsQueryKey() });
      },
      onError: () => toast.error("Fehler beim Aktualisieren"),
    });
  };

  const navigateToTool = (boxId: number, toolId: number) => {
    sessionStorage.setItem("focusTool", String(toolId));
    setLocation(`/boxes/${boxId}`);
  };

  const form = useForm<BoxFormValues>({
    resolver: zodResolver(boxSchema),
    defaultValues: {
      name: "",
      description: "",
    },
  });

  const onSubmit = (data: BoxFormValues) => {
    createBox.mutate({ data }, {
      onSuccess: () => {
        toast.success("Kiste erstellt");
        setCreateDialogOpen(false);
        form.reset();
        queryClient.invalidateQueries({ queryKey: getListBoxesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetStatsQueryKey() });
      },
      onError: () => {
        toast.error("Fehler beim Erstellen der Kiste");
      }
    });
  };

  const searchContainerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setIsSearchFocused(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="container mx-auto px-4 py-8 space-y-8">
      {/* Search & Stats Section */}
      <section className="bg-card border rounded-lg p-6 shadow-sm flex flex-col gap-6 stagger-1">
        <div className="relative z-20" ref={searchContainerRef}>
          <div className="relative">
            <Search className="absolute left-3 top-3 h-5 w-5 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setIsSearchFocused(true)}
              placeholder="Name oder Nummer suchen (z.B. Akkuschrauber oder 12345)..."
              className="pl-10 h-12 text-base font-medium bg-muted/50 border-muted focus-visible:bg-background transition-colors"
            />
          </div>

          {/* Search Dropdown */}
          {isSearchFocused && debouncedSearch.length > 0 && (
            <div className="absolute top-full left-0 right-0 mt-2 bg-popover border shadow-lg rounded-md overflow-hidden max-h-96 overflow-y-auto">
              {isSearching ? (
                <div className="p-4 flex flex-col gap-3">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : searchResults && searchResults.length > 0 ? (
                <div className="flex flex-col">
                  {searchResults.map((tool) => (
                    <div key={tool.id} className="flex items-center gap-3 p-3 border-b last:border-0 hover:bg-accent/50 transition-colors">
                      <div className="w-10 h-10 rounded bg-muted flex items-center justify-center overflow-hidden shrink-0">
                        {tool.imageUrl ? (
                          <img src={tool.imageUrl} alt={tool.name} className="w-full h-full object-cover" />
                        ) : (
                          <Wrench className="w-5 h-5 text-muted-foreground" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold truncate">{tool.name}</span>
                          <span className="font-mono text-xs bg-muted text-muted-foreground px-1.5 py-0.5 rounded shrink-0">
                            #{tool.nummer}
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                          <Package className="w-3 h-3" />
                          <span className="truncate">{tool.boxName}</span>
                        </div>
                      </div>
                      {/* In-use toggle */}
                      <button
                        onClick={() => toggleInUse(tool)}
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${tool.inUse ? "bg-primary/10 text-primary" : "text-muted-foreground/40 hover:text-muted-foreground hover:bg-muted"}`}
                        title={tool.inUse ? "Als verfügbar markieren" : "Als in Gebrauch markieren"}
                      >
                        <Zap className={`w-4 h-4 ${tool.inUse ? "fill-current" : ""}`} />
                      </button>
                      {/* Navigate to tool */}
                      <button
                        onClick={() => navigateToTool(tool.boxId, tool.id)}
                        className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                        title="Zur Kiste navigieren"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-8 text-center text-muted-foreground">
                  Keine Werkzeuge gefunden.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Stats Strip */}
        <div className="flex flex-wrap gap-4 pt-4 border-t">
          <div className="flex items-center gap-3 pr-6 border-r">
            <div className="w-10 h-10 rounded-full bg-secondary/10 flex items-center justify-center text-secondary">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-medium text-muted-foreground">Gesamte Kisten</div>
              <div className="text-xl font-bold font-mono">
                {isLoadingStats ? <Skeleton className="h-7 w-12" /> : stats?.totalBoxes}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3 pr-6 lg:border-r">
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-medium text-muted-foreground">Erfasste Werkzeuge</div>
              <div className="text-xl font-bold font-mono">
                {isLoadingStats ? <Skeleton className="h-7 w-12" /> : stats?.totalTools}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* In Gebrauch Section */}
      {inUseTools && inUseTools.length > 0 && (
        <section className="stagger-2">
          <div className="flex items-center gap-3 mb-4">
            <Zap className="w-5 h-5 text-primary fill-primary" />
            <h2 className="text-2xl font-bold tracking-tight">In Gebrauch</h2>
            <Badge variant="secondary" className="font-mono bg-primary/10 text-primary">
              {inUseTools.length}
            </Badge>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {inUseTools.map((tool) => (
              <div
                key={tool.id}
                className="bg-card border-l-4 border-l-primary border rounded-lg p-3 flex items-center gap-3"
              >
                <div className="w-10 h-10 rounded bg-muted flex items-center justify-center overflow-hidden shrink-0">
                  {tool.imageUrl ? (
                    <img src={tool.imageUrl} alt={tool.name} className="w-full h-full object-cover" />
                  ) : (
                    <Wrench className="w-5 h-5 text-muted-foreground" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold truncate">{tool.name}</span>
                    <span className="font-mono text-xs bg-muted text-muted-foreground px-1.5 py-0.5 rounded shrink-0">
                      #{tool.nummer}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                    <Package className="w-3 h-3" />
                    <span className="truncate">{tool.boxName}</span>
                  </div>
                  {(tool.inUseBy || tool.inUseSince) && (
                    <div className="flex items-center gap-1 text-xs text-foreground/70 font-medium mt-0.5 truncate">
                      <Wrench className="w-3 h-3 shrink-0" />
                      {[tool.inUseBy, tool.inUseSince ? formatInUseSince(tool.inUseSince) : null].filter(Boolean).join(' · ')}
                    </div>
                  )}
                </div>
                {/* In-use toggle (marks as available) */}
                <button
                  onClick={() => toggleInUse(tool)}
                  className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                  title="Als verfügbar markieren"
                >
                  <Zap className="w-4 h-4 fill-current" />
                </button>
                {/* Navigate to tool in box */}
                <button
                  onClick={() => navigateToTool(tool.boxId!, tool.id)}
                  className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                  title="Zur Kiste navigieren"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Header for Boxes Grid */}
      <div className="flex items-center justify-between stagger-2">
        <h2 className="text-2xl font-bold tracking-tight">Kistenübersicht</h2>
        
        <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2">
              <Plus className="w-4 h-4" />
              Neue Kiste
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Neue Kiste anlegen</DialogTitle>
              <DialogDescription>
                Fügen Sie eine neue Kiste zum Inventar hinzu.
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
                        <Input placeholder="Standort oder Verwendungszweck..." {...field} />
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
      </div>

      {/* Boxes Grid */}
      {isLoadingBoxes ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <Skeleton key={i} className="h-32 w-full rounded-lg" />
          ))}
        </div>
      ) : boxes && boxes.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {boxes.map((box, idx) => (
            <Link key={box.id} href={`/boxes/${box.id}`}>
              <Card className={`hover-elevate cursor-pointer transition-colors border-l-4 border-l-secondary h-full flex flex-col stagger-${Math.min((idx % 5) + 1, 5)}`}>
                <CardHeader className="pb-2">
                  <div className="flex justify-between items-start gap-4">
                    <CardTitle className="line-clamp-1">{box.name}</CardTitle>
                    <Badge variant="secondary" className="font-mono bg-secondary/10 shrink-0">
                      {box.toolCount} {box.toolCount === 1 ? 'Teil' : 'Teile'}
                    </Badge>
                  </div>
                  {box.description && (
                    <CardDescription className="line-clamp-2 mt-1">
                      {box.description}
                    </CardDescription>
                  )}
                </CardHeader>
                <div className="flex-1" />
                <CardFooter className="pt-4 pb-4">
                  <div className="flex items-center text-sm text-primary font-semibold group-hover:underline">
                    Öffnen
                    <ChevronRight className="w-4 h-4 ml-1" />
                  </div>
                </CardFooter>
              </Card>
            </Link>
          ))}
        </div>
      ) : (
        <div className="text-center py-24 bg-card rounded-lg border border-dashed flex flex-col items-center stagger-3">
          <div className="w-16 h-16 rounded-full bg-secondary/10 flex items-center justify-center mb-4">
            <BoxIcon className="w-8 h-8 text-secondary" />
          </div>
          <h3 className="text-lg font-bold">Keine Kisten vorhanden</h3>
          <p className="text-muted-foreground mt-2 max-w-sm mb-6">
            Das Lager ist aktuell leer. Beginnen Sie, indem Sie die erste Kiste anlegen.
          </p>
          <Button onClick={() => setCreateDialogOpen(true)}>
            Erste Kiste anlegen
          </Button>
        </div>
      )}
    </div>
  );
}