import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Clock3,
  Eye,
  FileText,
  type LucideIcon,
  MessageSquareWarning,
  MousePointer2,
  Search,
  Share2,
  ShieldCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { getDashboardSummary } from "@/app/actions/admin-dashboard";
import {
  getAdminAnalyticsDashboard,
  type VisitPeriod,
} from "@/app/actions/analytics";
import { AnalyticsExportButton } from "@/components/admin/analytics-export-button";
import { VisitTrendChart } from "@/components/admin/visit-trend-chart";
import { requireDashboardAccess } from "@/lib/auth/admin-guard";

export const metadata = {
  title: "Vue d’ensemble | Dashboard - CSM Niangon",
};

const PERIOD_ORDER: { key: VisitPeriod; short: string }[] = [
  { key: "daily", short: "Aujourd’hui" },
  { key: "weekly", short: "Cette semaine" },
  { key: "monthly", short: "Ce mois-ci" },
  { key: "quarterly", short: "Ce trimestre" },
  { key: "semiannual", short: "Ce semestre" },
  { key: "annual", short: "Cette année" },
];

const numberFormatter = new Intl.NumberFormat("fr-FR");

const TONE_STYLES = {
  emerald: {
    icon: "border-primary/20 bg-primary/10 text-primary",
    glow: "bg-primary/15",
    bar: "bg-primary",
  },
  cyan: {
    icon: "border-cyan-400/20 bg-cyan-400/10 text-cyan-300",
    glow: "bg-cyan-400/10",
    bar: "bg-cyan-400",
  },
  amber: {
    icon: "border-amber-400/20 bg-amber-400/10 text-amber-300",
    glow: "bg-amber-400/10",
    bar: "bg-amber-400",
  },
  violet: {
    icon: "border-violet-400/20 bg-violet-400/10 text-violet-300",
    glow: "bg-violet-400/10",
    bar: "bg-violet-400",
  },
} as const;

type MetricTone = keyof typeof TONE_STYLES;

function formatDuration(seconds: number): string {
  if (seconds >= 60) {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return remainingSeconds
      ? `${minutes} min ${remainingSeconds} s`
      : `${minutes} min`;
  }
  return `${seconds} s`;
}

function MetricCard({
  label,
  value,
  detail,
  Icon,
  tone,
}: Readonly<{
  label: string;
  value: string;
  detail: string;
  Icon: LucideIcon;
  tone: MetricTone;
}>) {
  const styles = TONE_STYLES[tone];
  const bars = [24, 42, 31, 56, 47, 68, 52, 76, 64, 82];

  return (
    <article className="relative overflow-hidden rounded-2xl border border-border/70 bg-card/80 p-5 shadow-[0_18px_50px_rgba(0,0,0,.18)]">
      <div
        aria-hidden="true"
        className={`absolute -right-8 -top-10 h-28 w-28 rounded-full blur-3xl ${styles.glow}`}
      />
      <div className="relative flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-lg border ${styles.icon}`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
              {label}
            </p>
          </div>
          <p className="mt-4 text-3xl font-bold tabular-nums tracking-tight text-foreground">
            {value}
          </p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {detail}
          </p>
        </div>
        <div
          aria-hidden="true"
          className="flex h-14 items-end gap-1 opacity-80"
        >
          {bars.map((height, index) => (
            <span
              key={`${height}-${index}`}
              className={`w-1 rounded-full ${styles.bar}`}
              style={{ height: `${height}%` }}
            />
          ))}
        </div>
      </div>
    </article>
  );
}

function Panel({
  children,
  className = "",
}: Readonly<{ children: React.ReactNode; className?: string }>) {
  return (
    <section
      className={`rounded-2xl border border-border/70 bg-card/80 p-5 shadow-[0_18px_50px_rgba(0,0,0,.16)] sm:p-6 ${className}`}
    >
      {children}
    </section>
  );
}

function ShortcutCard({
  href,
  title,
  detail,
  Icon,
}: Readonly<{
  href: string;
  title: string;
  detail: string;
  Icon: LucideIcon;
}>) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-4 rounded-xl border border-border/60 bg-card/60 p-4 transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-foreground">
          {title}
        </span>
        <span className="mt-1 block text-xs leading-5 text-muted-foreground">
          {detail}
        </span>
      </span>
      <ArrowUpRight
        className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary"
        aria-hidden="true"
      />
    </Link>
  );
}

export default async function AdminDashboardPage() {
  const currentUser = await requireDashboardAccess();
  const canManagePosts =
    currentUser.role === "WRITER" || currentUser.role === "ADMIN";
  const canModerate =
    currentUser.role === "MODERATOR" || currentUser.role === "ADMIN";
  const isAdmin = currentUser.role === "ADMIN";

  const [analyticsDashboard, summaryResult] = await Promise.all([
    getAdminAnalyticsDashboard(),
    getDashboardSummary(),
  ]);
  const { visitStats, trend, topPages, analytics } = analyticsDashboard;

  const summary = "error" in summaryResult ? null : summaryResult;
  const pendingCommentLabel =
    summary?.pendingComments === 1 ? "commentaire" : "commentaires";
  const statsByPeriod = new Map(visitStats.map((stat) => [stat.period, stat]));
  const todayViews = statsByPeriod.get("daily")?.count ?? 0;
  const weeklyVisitors = statsByPeriod.get("weekly")?.uniqueSessions ?? 0;

  let topPostsContent = (
    <p className="px-3 py-8 text-center text-sm text-muted-foreground">
      Les données des publications sont temporairement indisponibles.
    </p>
  );

  if (summary) {
    if (summary.topPosts.length === 0) {
      topPostsContent = (
        <p className="rounded-xl border border-border/50 bg-muted/20 px-4 py-8 text-center text-sm text-muted-foreground">
          Les publications apparaîtront après les premières lectures qualifiées.
        </p>
      );
    } else {
      topPostsContent = (
        <ol className="divide-y divide-border/60">
          {summary.topPosts.map((post, index) => (
            <li
              key={post.id}
              className="flex items-center justify-between gap-3 py-3"
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted/30 text-xs font-semibold text-muted-foreground">
                  {index + 1}
                </span>
                <Link
                  href={`/posts/${post.id}`}
                  className="min-w-0 truncate text-sm font-medium text-foreground hover:text-primary hover:underline"
                >
                  {post.title}
                </Link>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-sm font-semibold text-foreground">
                  {numberFormatter.format(post.views)} lecture
                  {post.views > 1 ? "s" : ""}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {formatDuration(post.averageReadSeconds)} en moyenne
                </span>
              </span>
            </li>
          ))}
        </ol>
      );
    }
  }

  return (
    <div className="mx-auto max-w-[1480px] space-y-5">
      <header className="flex flex-col gap-5 rounded-2xl border border-border/70 bg-card/70 px-5 py-6 shadow-[0_18px_50px_rgba(0,0,0,.14)] sm:px-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-primary shadow-[0_0_14px_hsl(var(--primary))]" />
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              Centre de pilotage
            </p>
          </div>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Vue d’ensemble
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Bonjour {currentUser.prenom}. Suivez l’audience, les publications et
            l’activité de la communauté.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            Données actualisées
          </span>
          <AnalyticsExportButton
            visits={visitStats}
            analytics={analytics}
            dashboard={summary}
          />
        </div>
      </header>

      {summary === null && (
        <div
          aria-live="polite"
          className="rounded-xl border border-amber-400/20 bg-amber-400/10 px-4 py-3 text-sm text-amber-200"
        >
          Les indicateurs éditoriaux sont temporairement indisponibles. Les
          chiffres non chargés ne sont pas remplacés par des zéros.
        </div>
      )}

      <section
        aria-label="Indicateurs clés"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <MetricCard
          label="Vues qualifiées"
          value={numberFormatter.format(todayViews)}
          detail="Aujourd’hui · activité d’au moins 10 s"
          Icon={Eye}
          tone="emerald"
        />
        <MetricCard
          label="Visiteurs uniques"
          value={numberFormatter.format(weeklyVisitors)}
          detail="Cette semaine · sessions distinctes"
          Icon={Users}
          tone="cyan"
        />
        <MetricCard
          label="Lectures"
          value={
            summary ? numberFormatter.format(summary.qualifiedViews30Days) : "—"
          }
          detail={
            summary
              ? "30 derniers jours · publications"
              : "Données éditoriales indisponibles"
          }
          Icon={BookOpen}
          tone="amber"
        />
        <MetricCard
          label="Temps moyen"
          value={summary ? formatDuration(summary.averagePostReadSeconds) : "—"}
          detail={
            summary
              ? "Par lecture qualifiée · 30 jours"
              : "Données éditoriales indisponibles"
          }
          Icon={Clock3}
          tone="violet"
        />
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(290px,.8fr)]">
        <Panel>
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Évolution du trafic
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Vues qualifiées par jour · 30 derniers jours
              </p>
            </div>
            <span className="rounded-full border border-border/60 bg-muted/20 px-3 py-1.5 text-[11px] text-muted-foreground">
              Seuil : 10 s d’activité
            </span>
          </div>
          <VisitTrendChart data={trend} />
        </Panel>

        <Panel>
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Engagement
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Activité mesurée sur les 30 derniers jours
            </p>
          </div>
          <div className="mt-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-foreground">
                  Sessions engagées
                </p>
                <p className="text-xs text-muted-foreground">
                  Au moins 30 s d’activité
                </p>
              </div>
              <p className="text-xl font-bold text-foreground">
                {numberFormatter.format(analytics.engagedSessions)}
              </p>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-foreground">
                  Durée active moyenne
                </p>
                <p className="text-xs text-muted-foreground">
                  Par session mesurée
                </p>
              </div>
              <p className="text-xl font-bold text-foreground">
                {formatDuration(analytics.averageEngagementSeconds)}
              </p>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-foreground">
                  Taux d’engagement
                </p>
                <p className="text-xs text-muted-foreground">
                  Sessions engagées parmi les vues
                </p>
              </div>
              <p className="text-xl font-bold text-primary">
                {analytics.engagementRate}%
              </p>
            </div>
          </div>
          <div className="my-5 h-px bg-border/70" />
          <div className="grid grid-cols-3 gap-2">
            {[
              {
                value: analytics.scrollDepth90,
                label: "Lectures à 90 %",
                Icon: MousePointer2,
              },
              {
                value: analytics.searches,
                label: "Recherches",
                Icon: Search,
              },
              {
                value: analytics.shares,
                label: "Partages",
                Icon: Share2,
              },
            ].map(({ value, label, Icon }) => (
              <div
                key={label}
                className="rounded-xl border border-border/50 bg-muted/20 px-2 py-3 text-center"
              >
                <Icon
                  className="mx-auto h-4 w-4 text-primary"
                  aria-hidden="true"
                />
                <p className="mt-2 text-lg font-bold text-foreground">
                  {numberFormatter.format(value)}
                </p>
                <p className="mt-1 text-[10px] leading-4 text-muted-foreground">
                  {label}
                </p>
              </div>
            ))}
          </div>
        </Panel>
      </section>

      <section>
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Vue du trafic par période
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Vues qualifiées et visiteurs uniques
            </p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PERIOD_ORDER.map((period) => {
            const stat = statsByPeriod.get(period.key);
            const uniqueSessions = stat?.uniqueSessions ?? 0;
            return (
              <article
                key={period.key}
                className="rounded-xl border border-border/60 bg-card/60 px-4 py-4 transition-colors hover:border-primary/30"
              >
                <p className="text-xs font-medium text-muted-foreground">
                  {period.short}
                </p>
                <div className="mt-3 flex items-baseline justify-between gap-3">
                  <p className="text-2xl font-bold tabular-nums text-foreground">
                    {numberFormatter.format(stat?.count ?? 0)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {numberFormatter.format(uniqueSessions)} visiteur
                    {uniqueSessions > 1 ? "s" : ""}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <Panel>
          <div className="mb-4">
            <h2 className="text-base font-semibold text-foreground">
              Pages les plus consultées
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Depuis le début du mois · lecture active ≥ 10 s
            </p>
          </div>
          {topPages.length === 0 ? (
            <p className="rounded-xl border border-border/50 bg-muted/20 px-4 py-8 text-center text-sm text-muted-foreground">
              Pas encore assez de données qualifiées.
            </p>
          ) : (
            <ol className="divide-y divide-border/60">
              {topPages.map((page, index) => (
                <li
                  key={page.path}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted/30 text-xs font-semibold text-muted-foreground">
                      {index + 1}
                    </span>
                    {page.path.startsWith("/") &&
                    !page.path.startsWith("//") ? (
                      <Link
                        href={page.path}
                        className="truncate text-sm font-medium text-foreground hover:text-primary hover:underline"
                      >
                        {page.path}
                      </Link>
                    ) : (
                      <span className="truncate text-sm font-medium text-foreground">
                        {page.path}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-sm font-semibold text-foreground">
                    {numberFormatter.format(page.count)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel>
          <div className="mb-4">
            <h2 className="text-base font-semibold text-foreground">
              Publications qui retiennent l’attention
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Classement par lectures qualifiées · 30 derniers jours
            </p>
          </div>
          {topPostsContent}
        </Panel>
      </section>

      <section aria-labelledby="admin-shortcuts-heading">
        <div className="mb-3">
          <h2
            id="admin-shortcuts-heading"
            className="text-base font-semibold text-foreground"
          >
            Accès de gestion
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Ouvrir les outils associés à votre rôle.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {canManagePosts && (
            <ShortcutCard
              href="/admin/posts"
              title="Publications"
              detail={
                summary
                  ? `${numberFormatter.format(summary.publishedPosts)} publiées · ${numberFormatter.format(summary.draftPosts)} brouillons`
                  : "Gérer les contenus et leur diffusion"
              }
              Icon={FileText}
            />
          )}
          {canModerate && (
            <ShortcutCard
              href="/admin/moderation"
              title="Modération"
              detail={
                summary
                  ? `${numberFormatter.format(summary.pendingComments)} ${pendingCommentLabel} à examiner`
                  : "Examiner les commentaires signalés"
              }
              Icon={MessageSquareWarning}
            />
          )}
          {canManagePosts && (
            <ShortcutCard
              href="/admin/schedules"
              title="Emplois du temps"
              detail="Organiser les classes et les matières"
              Icon={CalendarDays}
            />
          )}
          {isAdmin && (
            <ShortcutCard
              href="/admin/users"
              title="Utilisateurs"
              detail={
                summary
                  ? `${numberFormatter.format(summary.totalUsers)} comptes · gérer les rôles`
                  : "Gérer les rôles et les accès"
              }
              Icon={ShieldCheck}
            />
          )}
        </div>
      </section>
    </div>
  );
}
