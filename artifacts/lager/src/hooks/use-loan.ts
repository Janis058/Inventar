import { useQueryClient } from "@tanstack/react-query";
import { useUpdateTool, type Tool } from "@workspace/api-client-react";
import { useLoanName } from "@/components/LoanName";
import { toast } from "sonner";

export function formatInUseSince(iso: string) {
  return new Date(iso).toLocaleString("de-DE", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

export function useLoan() {
  const getName = useLoanName();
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
      onSuccess: (tool) =>
        toast.success(
          tool.inUse ? "Werkzeug ausgeliehen" : "Werkzeug zurückgegeben",
        ),
      onSettled: () => cache.invalidateQueries(),
    },
  });
  function toggleInUse(tool: Pick<Tool, "id" | "inUse" | "inUseSince">) {
    if (mutation.isPending) return;
    if (tool.inUse) {
      mutation.mutate({
        id: tool.id,
        data: { inUse: false, expectedInUseSince: tool.inUseSince ?? null },
      });
      return;
    }
    getName((name) =>
      mutation.mutate({ id: tool.id, data: { inUse: true, inUseBy: name } }),
    );
  }
  return { toggleInUse, loanPending: mutation.isPending };
}
