import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ExternalLink,
  FilePlus2,
  type LucideIcon,
  Megaphone,
  MessageSquareWarning,
  Pencil,
  Users,
} from "lucide-react";
import Link from "next/link";
import { getDashboardSummary } from "@/app/actions/admin-dashboard";
import {
  getAdminAnalyticsDashboard,
  type VisitPeriod,
} from "@/app/actions/analytics";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AnalyticsExportButton } from "@/components/admin/analytics-export-button";
import { VisitTrendChart } from "@/components/admin/visit-trend-chart";
import { Button } from "@/components/ui/button";
import { requireDashboardAccess } from "@/lib/auth/admin-guard";

export const metadata = {
  title: "Vue d'ensemble | Dashboard - CSM Niangon",
};

const PERIOD_ORDER: { key: VisitPeriod; short: string }[] = [
  { key: "daily", short: "Aujourd'hui" },
  { key: "weekly", short: "Cette semaine" },
  { key: "monthly", short: "Ce mois-ci" },
  { key: "quarterly", short: "Ce trimestre" },
  { key: "semiannual", short: "Ce semestre" },
  { key: "annual", short: "Cette année" },
];

const numberFormatter = new Intl.NumberFormat("fr-FR");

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
}: Readonly<{
  label: string;
  value: string;
  detail: string;
  Icon: LucideIcon;
}>) {
  return (
    <article className="rounded-lg border border-border bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <span className="flex h-9 w-9 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 text-2xl font-bold tabular-nums tracking-tight text-foreground">
        {value}
      </p>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>
    </article>
  );
}

const POST_TYPE_LABELS: Record<string, string> = {
  ACTU: "Actualité",
  ARTICLE: "Article",
  INFO: "Information",
  ANNONCE: "Annonce",
};

const POST_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Brouillon",
  PUBLISHED: "Publié",
  ARCHIVED: "Archivé",
};

const ACTIVITY_LABELS: Record<string, string> = {
  DELETE_POST: "A supprimé une publication",
  UPDATE_POST_STATUS: "A modifié le statut d’une publication",
  BULK_UPDATE_POST_STATUS: "A modifié le statut de plusieurs publications",
  BULK_DELETE_POSTS: "A supprimé plusieurs publications",
  UPDATE_POST: "A modifié une publication",
  UPDATE_ABOUT: "A modifié la page À propos",
  UPDATE_USER_SCHOOL_CLASS: "A modifié l’affectation à une classe",
  UPDATE_USER_ROLE: "A modifié un rôle utilisateur",
  DELETE_COMMENT: "A supprimé un commentaire",
  BULK_DELETE_COMMENTS: "A supprimé plusieurs commentaires",
};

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
  const statsByPeriod = new Map(visitStats.map((stat) => [stat.period, stat]));

  let topPostsContent = (
    <p className="px-3 py-6 text-center text-sm text-muted-foreground">
      Les données des publications sont temporairement indisponibles.
    </p>
  );

  if (summary) {
    if (summary.topPosts.length === 0) {
      topPostsContent = (
        <p className="rounded-md bg-muted/60 px-4 py-6 text-center text-sm text-muted-foreground">
          Les publications apparaîtront après les premières lectures qualifiées.
        </p>
      );
    } else {
      topPostsContent = (
        <ol className="divide-y divide-border">
          {summary.topPosts.map((post, index) => (
            <li
              key={post.id}
              className="flex items-center justify-between gap-3 py-3"
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold text-muted-foreground">
                  {index + 1}
                </span>
                <Link
                  href={`/posts/${post.id}`}
                  className="min-w-0 truncate text-sm font-medium text-foreground hover:text-primarys2-700 hover:underline"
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

  const quickActions = [
    ...(canManagePosts
      ? [
          {
            href: "/admin/posts/new",
            label: "Créer une publication",
            detail: "Rédiger un article, une actualité ou une annonce",
            Icon: FilePlus2,
          },
          {
            href: "/admin/schedules",
            label: "Gérer les emplois du temps",
            detail: "Organiser les classes et les matières",
            Icon: BookOpen,
          },
          {
            href: "/admin/about",
            label: "Modifier les informations de l’établissement",
            detail: "Mettre à jour la page À propos",
            Icon: Megaphone,
          },
        ]
      : []),
    ...(canModerate
      ? [
          {
            href: "/admin/moderation",
            label: "Examiner les signalements",
            detail: summary
              ? `${numberFormatter.format(summary.pendingComments)} commentaire${summary.pendingComments === 1 ? "" : "s"} à examiner`
              : "Consulter la file de modération",
            Icon: MessageSquareWarning,
          },
        ]
      : []),
    ...(isAdmin
      ? [
          {
            href: "/admin/users",
            label: "Gérer les utilisateurs",
            detail: summary
              ? `${numberFormatter.format(summary.totalUsers)} comptes enregistrés`
              : "Gérer les rôles et les accès",
            Icon: Users,
          },
        ]
      : []),
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <AdminPageHeader
        title={`Bonjour, ${currentUser.prenom}`}
        description={`Votre espace de pilotage CSM Niangon · ${new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}.`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" className="gap-2">
              <Link href="/" target="_blank">
                Voir le site
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </Button>
            {canManagePosts && (
              <Button asChild className="gap-2">
                <Link href="/admin/posts/new">
                  <FilePlus2 className="h-4 w-4" />
                  Nouvelle publication
                </Link>
              </Button>
            )}
            <AnalyticsExportButton
              visits={visitStats}
              analytics={analytics}
              dashboard={summary}
            />
          </div>
        }
      />

      {summary === null && (
        <div
          aria-live="polite"
          className="rounded-md border border-amber-300/70 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          Les indicateurs éditoriaux sont temporairement indisponibles. Les
          chiffres non chargés ne sont pas remplacés par des zéros.
        </div>
      )}

      <section
        aria-label="Indicateurs clés"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <MetricCard
          label="Publications"
          value={summary ? numberFormatter.format(summary.totalPosts) : "—"}
          detail={
            summary
              ? `${numberFormatter.format(summary.publishedPosts)} publiées · ${numberFormatter.format(summary.draftPosts)} brouillons`
              : "Données éditoriales indisponibles"
          }
          Icon={BookOpen}
        />
        <MetricCard
          label="Annonces actives"
          value={
            summary ? numberFormatter.format(summary.activeAnnouncements) : "—"
          }
          detail="Annonces publiées et non expirées"
          Icon={Megaphone}
        />
        <MetricCard
          label="Commentaires à examiner"
          value={
            summary ? numberFormatter.format(summary.pendingComments) : "—"
          }
          detail={
            summary
              ? "Commentaires signalés"
              : "Données éditoriales indisponibles"
          }
          Icon={MessageSquareWarning}
        />
        <MetricCard
          label="Administrateurs"
          value={
            summary ? numberFormatter.format(summary.totalAdministrators) : "—"
          }
          detail={
            summary
              ? `${numberFormatter.format(summary.totalUsers)} comptes au total`
              : "Données éditoriales indisponibles"
          }
          Icon={Users}
        />
        <MetricCard
          label="Élèves rattachés à une classe"
          value={summary ? numberFormatter.format(summary.usersWithClass) : "—"}
          detail="Comptes avec une classe associée"
          Icon={Users}
        />
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(300px,0.8fr)]">
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-4 sm:px-5">
            <div>
              <h2 className="font-semibold text-foreground">
                Publications récentes
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Les derniers contenus créés sur la plateforme
              </p>
            </div>
            {canManagePosts && (
              <Link
                href="/admin/posts"
                className="text-sm font-semibold text-primary hover:underline"
              >
                Toutes les publications
              </Link>
            )}
          </div>
          {!summary ? (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">
              Les publications sont temporairement indisponibles.
            </p>
          ) : summary.recentPosts.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">
              Aucune publication pour le moment.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-175 text-left text-sm">
                <thead className="bg-muted/50 text-xs font-semibold text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-5 py-3">
                      Titre
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Catégorie
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Auteur
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Date
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Statut
                    </th>
                    <th scope="col" className="px-5 py-3 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {summary.recentPosts.map((post) => (
                    <tr key={post.id} className="hover:bg-muted/30">
                      <td className="max-w-64 px-5 py-3.5">
                        {canManagePosts || post.status === "PUBLISHED" ? (
                          <Link
                            href={
                              canManagePosts
                                ? `/admin/posts/${post.id}/edit`
                                : `/posts/${post.id}`
                            }
                            className="block truncate font-medium text-foreground hover:text-primary"
                          >
                            {post.title}
                          </Link>
                        ) : (
                          <span className="block truncate font-medium text-foreground">
                            {post.title}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-muted-foreground">
                        {POST_TYPE_LABELS[post.type] ?? post.type}
                      </td>
                      <td className="px-4 py-3.5 text-muted-foreground">
                        {post.author.prenom} {post.author.nom}
                      </td>
                      <td className="px-4 py-3.5 text-muted-foreground">
                        {new Date(
                          post.publishedAt ?? post.createdAt,
                        ).toLocaleDateString("fr-FR", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                            post.status === "PUBLISHED"
                              ? "bg-primary/10 text-primary"
                              : post.status === "DRAFT"
                                ? "bg-muted text-muted-foreground"
                                : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {POST_STATUS_LABELS[post.status] ?? post.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          {canManagePosts && (
                            <Link
                              href={`/admin/posts/${post.id}/edit`}
                              aria-label={`Modifier ${post.title}`}
                              className="flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <Pencil className="h-4 w-4" />
                            </Link>
                          )}
                          {post.status === "PUBLISHED" && (
                            <Link
                              href={`/posts/${post.id}`}
                              target="_blank"
                              aria-label={`Voir ${post.title}`}
                              className="flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-border bg-card p-4 sm:p-5">
          <div className="mb-2">
            <h2 className="font-semibold text-foreground">Activité récente</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Modifications enregistrées dans l’administration
            </p>
          </div>
          {!summary ? (
            <p className="py-6 text-sm text-muted-foreground">
              L’activité est temporairement indisponible.
            </p>
          ) : summary.recentActivity.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">
              Aucune activité récente enregistrée.
            </p>
          ) : (
            <ol className="mt-3 divide-y divide-border">
              {summary.recentActivity.map((activity) => (
                <li key={activity.id} className="flex gap-3 py-3">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      {ACTIVITY_LABELS[activity.action] ??
                        `${activity.action.replaceAll("_", " ").toLowerCase()} · ${activity.targetType}`}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {activity.actor.prenom} {activity.actor.nom} ·{" "}
                      {new Date(activity.createdAt).toLocaleString("fr-FR", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(280px,0.8fr)]">
        <div className="min-w-0 rounded-lg border border-border bg-background p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-foreground">
                Évolution du trafic
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Vues qualifiées par jour · 30 derniers jours
              </p>
            </div>
            <p className="text-xs text-muted-foreground">
              Seuil de qualification : 10 s d’activité
            </p>
          </div>
          <VisitTrendChart data={trend} />
        </div>

        <section className="rounded-lg border border-border bg-background p-4 sm:p-5">
          <h2 className="font-semibold text-foreground">Engagement</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Activité mesurée sur les 30 derniers jours
          </p>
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
              <p className="text-xl font-bold text-foreground">
                {analytics.engagementRate}%
              </p>
            </div>
            <div className="h-px bg-border" />
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-md bg-muted/60 px-2 py-3">
                <p className="text-lg font-bold text-foreground">
                  {numberFormatter.format(analytics.scrollDepth90)}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Lectures à 90 %
                </p>
              </div>
              <div className="rounded-md bg-muted/60 px-2 py-3">
                <p className="text-lg font-bold text-foreground">
                  {numberFormatter.format(analytics.searches)}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Recherches
                </p>
              </div>
              <div className="rounded-md bg-muted/60 px-2 py-3">
                <p className="text-lg font-bold text-foreground">
                  {numberFormatter.format(analytics.shares)}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Partages
                </p>
              </div>
            </div>
          </div>
        </section>
      </section>

      <section>
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 className="font-semibold text-foreground">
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
                className="rounded-lg border border-border bg-background px-4 py-3"
              >
                <p className="text-xs font-medium text-muted-foreground">
                  {period.short}
                </p>
                <div className="mt-2 flex items-baseline justify-between gap-3">
                  <p className="text-2xl font-bold text-foreground">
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
        <div className="rounded-lg border border-border bg-background p-4 sm:p-5">
          <div className="mb-4">
            <div>
              <h2 className="font-semibold text-foreground">
                Pages les plus consultées
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Depuis le début du mois · lecture active ≥ 10 s
              </p>
            </div>
          </div>
          {topPages.length === 0 ? (
            <p className="rounded-md bg-muted/60 px-4 py-6 text-center text-sm text-muted-foreground">
              Pas encore assez de données qualifiées.
            </p>
          ) : (
            <ol className="divide-y divide-border">
              {topPages.map((page, index) => (
                <li
                  key={page.path}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold text-muted-foreground">
                      {index + 1}
                    </span>
                    {page.path.startsWith("/") &&
                    !page.path.startsWith("//") ? (
                      <Link
                        href={page.path}
                        className="truncate text-sm font-medium text-foreground hover:text-primarys2-700 hover:underline"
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
        </div>

        <div className="rounded-lg border border-border bg-background p-4 sm:p-5">
          <div className="mb-4">
            <div>
              <h2 className="font-semibold text-foreground">
                Publications qui retiennent l’attention
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Classement par lectures qualifiées · 30 derniers jours
              </p>
            </div>
          </div>
          {topPostsContent}
        </div>
      </section>

      <section aria-labelledby="admin-shortcuts-heading">
        <div className="mb-4">
          <h2
            id="admin-shortcuts-heading"
            className="font-semibold text-foreground"
          >
            Actions rapides
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Raccourcis vers les tâches courantes de votre espace.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {quickActions.map((action) => (
            <Link
              key={action.href}
              href={action.href}
              className="group flex min-h-24 items-center gap-4 rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                <action.Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-foreground group-hover:text-primary">
                  {action.label}
                </span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                  {action.detail}
                </span>
              </span>
              <ArrowRight
                className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                aria-hidden="true"
              />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
