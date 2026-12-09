"use client";

import { Check, Loader2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import {
  approveFlaggedComment,
  type FlaggedCommentRow,
  listFlaggedComments,
  rejectFlaggedComment,
} from "@/app/actions/moderation";

function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ModerationQueue() {
  const [comments, setComments] = useState<FlaggedCommentRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const load = () => {
    setIsLoading(true);
    listFlaggedComments()
      .then((result) => {
        if ("error" in result) {
          setError("Impossible de charger la file de modération.");
          return;
        }
        setError(null);
        setComments(result.comments);
      })
      .catch((loadError) => {
        console.error(
          "Erreur lors du chargement de la file de modération:",
          loadError,
        );
        setError("Impossible de charger la file de modération.");
      })
      .finally(() => setIsLoading(false));
  };

  useEffect(load, []);

  const handleApprove = (id: string) => {
    startTransition(async () => {
      await approveFlaggedComment(id);
      load();
    });
  };

  const handleReject = (id: string) => {
    startTransition(async () => {
      await rejectFlaggedComment(id);
      load();
    });
  };

  if (isLoading) {
    return (
      <div className="rounded-xl border border-border bg-background p-8 text-center">
        <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <p className="rounded-xl border border-border bg-background p-5 text-sm text-destructive">
        {error}
      </p>
    );
  }

  if (comments.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-background p-8 text-center">
        <p className="text-sm font-medium text-muted-foreground">
          Aucun commentaire en attente de revue.
        </p>
      </div>
    );
  }

  return (
    <ul className="space-y-3">
      {comments.map((comment) => (
        <li
          key={comment.id}
          className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              href={`/posts/${comment.postId}`}
              className="text-xs font-medium text-primarys2-700 hover:underline"
            >
              {comment.postTitle}
            </Link>
            <span className="text-xs text-muted-foreground">
              {formatDate(comment.createdAt)}
            </span>
          </div>

          <p className="mt-2 text-sm text-foreground">{comment.content}</p>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">
              Par {comment.author.prenom} {comment.author.nom}
            </span>
            {comment.flaggedKeyword && (
              <span className="rounded-md bg-amber-400/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                mot-clé : {comment.flaggedKeyword}
              </span>
            )}
          </div>

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleApprove(comment.id)}
              disabled={isPending}
              className="flex min-h-10 items-center gap-1.5 rounded-md bg-primarys2-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-primarys2-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-60"
            >
              <Check className="h-3.5 w-3.5" />
              Approuver
            </button>
            <button
              type="button"
              onClick={() => handleReject(comment.id)}
              disabled={isPending}
              className="flex min-h-10 items-center gap-1.5 rounded-md border border-destructive/30 px-3 py-1.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-60"
            >
              <X className="h-3.5 w-3.5" />
              Rejeter
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
