import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { getAboutContent } from "@/app/actions/about";
import { AboutEditor } from "@/components/admin/about-editor";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { requirePostManager } from "@/lib/auth/admin-guard";

export const metadata = {
  title: "À propos | Dashboard - CSM Niangon",
};

export default async function AdminAboutPage() {
  await requirePostManager();
  const content = await getAboutContent();

  return (
    <div className="mx-auto max-w-7xl">
      <AdminPageHeader
        title="Page À propos"
        description="Modifiez chaque section de la page publique. Les changements sont visibles dès l’enregistrement."
        action={
          <Link
            href="/about"
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-muted/20 px-4 py-2 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5"
          >
            <ExternalLink className="h-4 w-4" />
            Voir la page
          </Link>
        }
      />
      <AboutEditor initial={content} />
    </div>
  );
}
