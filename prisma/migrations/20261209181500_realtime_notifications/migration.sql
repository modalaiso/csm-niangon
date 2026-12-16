DO $$
DECLARE
    has_supabase_auth BOOLEAN;
    realtime_publication_name CONSTANT text := 'supabase_realtime';
    notification_table_name CONSTANT text := 'Notification';
    notification_read_table_name CONSTANT text := 'NotificationRead';
    authenticated_role_name CONSTANT text := 'authenticated';
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM pg_roles WHERE rolname = authenticated_role_name
    ) AND to_regprocedure('auth.uid()') IS NOT NULL
    INTO has_supabase_auth;

    IF has_supabase_auth THEN
        EXECUTE format(
            'GRANT SELECT ON public.%I TO %I',
            notification_table_name,
            authenticated_role_name
        );
        EXECUTE format(
            'ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',
            notification_table_name
        );
        EXECUTE format(
            $policy$
                CREATE POLICY "Users can read their and broadcast notifications"
                ON public.%I
                FOR SELECT
                TO %I
                USING (
                    "recipientId" IS NULL
                    OR "recipientId" = (SELECT auth.uid())::text
                )
            $policy$,
            notification_table_name,
            authenticated_role_name
        );

        EXECUTE format(
            'GRANT SELECT ON public.%I TO %I',
            notification_read_table_name,
            authenticated_role_name
        );
        EXECUTE format(
            'ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',
            notification_read_table_name
        );
        EXECUTE format(
            $policy$
                CREATE POLICY "Users can read their own notification reads"
                ON public.%I
                FOR SELECT
                TO %I
                USING ("userId" = (SELECT auth.uid())::text)
            $policy$,
            notification_read_table_name,
            authenticated_role_name
        );

        IF NOT EXISTS (
            SELECT 1 FROM pg_publication WHERE pubname = realtime_publication_name
        ) THEN
            RAISE EXCEPTION 'Supabase Realtime publication is missing';
        END IF;

        IF NOT EXISTS (
            SELECT 1
            FROM pg_publication_tables
            WHERE pubname = realtime_publication_name
              AND schemaname = 'public'
              AND tablename = notification_table_name
        ) THEN
            EXECUTE format(
                'ALTER PUBLICATION %I ADD TABLE public.%I',
                realtime_publication_name,
                notification_table_name
            );
        END IF;

        IF NOT EXISTS (
            SELECT 1
            FROM pg_publication_tables
            WHERE pubname = realtime_publication_name
              AND schemaname = 'public'
              AND tablename = notification_read_table_name
        ) THEN
            EXECUTE format(
                'ALTER PUBLICATION %I ADD TABLE public.%I',
                realtime_publication_name,
                notification_read_table_name
            );
        END IF;
    END IF;
END $$;
