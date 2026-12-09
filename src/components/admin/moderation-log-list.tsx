"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import {
  listModerationLogs,
  type ModerationLogRow,
} from "@/app/actions/moderation";
import { cn } from "@/lib/utils";

const TYPE_BADGES: Record<string, { label: string; className: string }> = {
  AUTO_DELETED: {
    label: "Auto-supprimé",
    className: "bg-destructive/10 text-destructive",
  },
  FLAGGED: {
    label: "Signalé",
    className: "bg-amber-400/10 text-amber-300",
  },
  APPROVED: { label: "Approuvé", className: "bg-primary/10 text-foreground" },
  REJECTED: {
    label: "Rejeté",
    className: "bg-slate-400/10 text-slate-300",
  },
};

function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ModerationLogList() {
  const [logs, setLogs] = useState<ModerationLogRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listModerationLogs(50)
      .then((result) => {
        if ("error" in result) {
          setError("Impossible de charger l'historique de modération.");
          return;
        }
        setLogs(result.logs);
      })
      .catch((loadError) => {
        console.error(
          "Erreur lors du chargement du journal de modération:",
          loadError,
        );
        setError("Impossible de charger l'historique de modération.");
      })
      .finally(() => setIsLoading(false));
  }, []);

  if (isLoading) {
    return (
      <div className="rounded-xl border border-border bg-background p-8 text-center">
        <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <p className="rounded-xl border border-border bg-background p-8 text-center text-sm text-destructive">
        {error}
      </p>
    );
  }

  if (logs.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-background p-8 text-center">
        <p className="text-sm text-muted-foreground">
          Aucune action de modération enregistrée.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border/70 bg-card/80 shadow-[0_18px_50px_rgba(0,0,0,.14)]">
      <ul className="divide-y divide-border">
        {logs.map((log) => {
          const badge = TYPE_BADGES[log.type] ?? {
            label: log.type,
            className: "bg-muted text-muted-foreground",
          };
          return (
            <li key={log.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                    badge.className,
                  )}
                >
                  {badge.label}
                </span>
                <span className="text-xs text-muted-foreground">
                  {formatDate(log.createdAt)}
                </span>
              </div>
              <p className="mt-1.5 line-clamp-2 text-sm text-foreground">
                {log.content}
              </p>
              <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                {log.matchedKeyword && (
                  <span>Mot-clé : {log.matchedKeyword}</span>
                )}
                {log.postTitle && <span>Post : {log.postTitle}</span>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
