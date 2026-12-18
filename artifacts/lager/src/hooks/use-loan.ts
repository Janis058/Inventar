import { useQueryClient } from "@tanstack/react-query";
import { useUpdateTool, type Tool } from "@workspace/api-client-react";
import { toast } from "sonner";

export function formatInUseSince(iso: string) {
  return new Date(iso).toLocaleString("de-DE", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

export function useLoan() {
  const cache = useQueryClient();
  const mutation = useUpdateTool({
    mutation: {
      onError: (error) => {
        if (
          error instanceof Error &&
          "status" in error &&
          error.status === 409
        ) {
          toast.warning(
            "Die Ausleihe wurde bereits geändert. Die Ansicht wird aktualisiert.",
          );
        } else {
          toast.error("Ausleihe konnte nicht aktualisiert werden.");
        }
      },
      onSettled: () => cache.invalidateQueries(),
    },
  });
  function toggleInUse(tool: Pick<Tool, "id" | "inUse" | "inUseSince">) {
    if (mutation.isPending) return;
    const cookie = document.cookie
      .split("; ")
      .find((c) => c.startsWith("lager_username="));
    const name =
      cookie &&
      decodeURIComponent(cookie.slice("lager_username=".length)).trim();
    if (!tool.inUse && !name) {
      toast.error("Bitte die Seite neu laden und deinen Namen eingeben.");
      return;
    }
    const data = tool.inUse
      ? { inUse: false, expectedInUseSince: tool.inUseSince ?? null }
      : { inUse: true, inUseBy: name };
    mutation.mutate({ id: tool.id, data });
  }
  return { toggleInUse, loanPending: mutation.isPending };
}
