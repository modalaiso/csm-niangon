"use client";

import { useEffect, useRef } from "react";
import { createClient } from "@/utils/supabase/client";

let channelSequence = 0;

export function useNotificationRealtime(
  userId: string,
  source: "bell" | "page",
  onChange: () => void,
): void {
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`notifications:${userId}:${source}:${++channelSequence}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "Notification",
        },
        () => onChangeRef.current(),
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "NotificationRead",
        },
        () => onChangeRef.current(),
      )
      .subscribe((status, error) => {
        if (status === "SUBSCRIBED") {
          onChangeRef.current();
        }
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.error(
            "La souscription Realtime aux notifications a échoué:",
            {
              status,
              error,
            },
          );
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [source, userId]);
}
