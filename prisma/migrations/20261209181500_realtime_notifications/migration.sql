GRANT SELECT ON public."Notification" TO authenticated;
ALTER TABLE public."Notification" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read their and broadcast notifications"
ON public."Notification"
FOR SELECT
TO authenticated
USING (
    "recipientId" IS NULL
    OR "recipientId" = (SELECT auth.uid())::text
);

GRANT SELECT ON public."NotificationRead" TO authenticated;
ALTER TABLE public."NotificationRead" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read their own notification reads"
ON public."NotificationRead"
FOR SELECT
TO authenticated
USING ("userId" = (SELECT auth.uid())::text);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_publication
        WHERE pubname = 'supabase_realtime'
    ) THEN
        RAISE EXCEPTION 'Supabase Realtime publication is missing';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'Notification'
    ) THEN
        EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public."Notification"';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'NotificationRead'
    ) THEN
        EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public."NotificationRead"';
    END IF;
END $$;
