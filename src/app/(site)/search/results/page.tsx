import { Calendar, ChevronLeft, ChevronRight, Eye } from "lucide-react";
import Link from "next/link";
import { getSearchResults } from "@/app/actions/search";
import { BackButton } from "@/components/navigation/back-button";
import { Button } from "@/components/ui/button";
import { cn, formatRelativeTime } from "@/lib/utils";

export const metadata = {
  title: "Résultats de recherche | CSM Niangon",
  description: "Résultats de votre recherche",
};

const PAGE_SIZE = 20;

const TYPE_BADGES: Record<string, { label: string; className: string }> = {
  ACTU: { label: "Actu", className: "bg-blue-600" },
  ARTICLE: { label: "Article", className: "bg-emerald-500" },
  INFO: { label: "Info", className: "bg-amber-500" },
  ANNONCE: { label: "Annonce", className: "bg-rose-500" },
};

interface SearchResultsPageProps {
  searchParams: Promise<{
    q?: string;
    page?: string;
  }>;
}

export default async function SearchResultsPage(
  props: Readonly<SearchResultsPageProps>,
) {
  const resolvedSearchParams = await props.searchParams;
  const query = resolvedSearchParams.q || "";
  const currentPage = Math.max(1, Number(resolvedSearchParams.page) || 1);
  const offset = (currentPage - 1) * PAGE_SIZE;

  const { results, total } = await getSearchResults(query, PAGE_SIZE, offset);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const pageHref = (page: number) => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    params.set("page", String(page));
    return `/search/results?${params.toString()}`;
  };

  // 1. Independent statement for pluralization
  const plural = total > 1 ? "s" : "";

  // 2. Main statement using the extracted variable
  const resultText =
    total === 0
      ? `Aucun résultat trouvé pour "${query}"`
      : `${total} résultat${plural} trouvé${plural} pour "${query}"`;

  return (
    <main className="min-h-screen bg-background">
      {/* Header */}
      <div>
        <div className="container flex flex-row items-start sm:items-center justify-between gap-2 px-4 py-6 sm:py-8">
          <BackButton
            fallbackHref="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground hover:underline"
          >
            Retour
          </BackButton>
          <p className="text-xs sm:text-sm text-muted-foreground mt-2">
            {resultText}
          </p>
        </div>
      </div>

      <div className="container px-4 pb-2">
        <h1 className="text-2xl font-bold text-foreground">
          Résultats de recherche
        </h1>
      </div>

      {/* Content */}
      <div className="container px-3 sm:px-4 py-6">
        {results.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl py-16 text-center">
            <p className="text-base font-medium text-muted-foreground mb-4">
              Aucun post ne correspond à votre recherche
            </p>
            <Link href="/">
              <Button className="text-white">Retour à l'accueil</Button>
            </Link>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {results.map((result) => {
                const badge = TYPE_BADGES[result.type] ?? {
                  label: result.type,
                  className: "bg-gray-500",
                };
                return (
                  <Link
                    key={result.id}
                    href={`/posts/${result.id}`}
                    className="group overflow-hidden rounded-2xl border border-border bg-muted/70 transition-all hover:border-primary/40"
                  >
                    <div className="relative aspect-4/3 w-full overflow-hidden bg-muted">
                      {result.thumbnail ? (
                        <img
                          src={result.thumbnail}
                          alt={result.title}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <img
                          src="/miniature.png"
                          alt={result.title}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      )}
                      <span
                        className={cn(
                          "absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-semibold text-white",
                          badge.className,
                        )}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <div className="p-4">
                      <h3 className="line-clamp-1 text-base font-bold text-foreground">
                        {result.title}
                      </h3>
                      <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">
                        {result.summary}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span>
                          Créé par{" "}
                          <span className="font-medium text-foreground">
                            {result.author.prenom} {result.author.nom}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Eye className="h-3.5 w-3.5" />
                          {result.views}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatRelativeTime(result.publishedAt)}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="mt-8 flex items-center justify-center gap-2">
                <Link
                  href={pageHref(Math.max(1, currentPage - 1))}
                  aria-disabled={currentPage === 1}
                  className={cn(
                    "pointer-events-auto",
                    currentPage === 1 && "pointer-events-none opacity-40",
                  )}
                >
                  <Button
                    variant="outline"
                    size="icon"
                    className="rounded-full"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                </Link>

                <span className="px-3 text-sm text-muted-foreground">
                  Page {currentPage} / {totalPages}
                </span>

                <Link
                  href={pageHref(Math.min(totalPages, currentPage + 1))}
                  aria-disabled={currentPage === totalPages}
                  className={cn(
                    "pointer-events-auto",
                    currentPage === totalPages &&
                      "pointer-events-none opacity-40",
                  )}
                >
                  <Button
                    variant="outline"
                    size="icon"
                    className="rounded-full"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </Link>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
