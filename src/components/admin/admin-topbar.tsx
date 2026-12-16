"use client";

import type { Role } from "@prisma/client";
import {
  ArrowUpRight,
  Building2,
  CalendarClock,
  ChevronDown,
  FileText,
  LayoutDashboard,
  type LucideIcon,
  Menu,
  MessageCircle,
  ShieldAlert,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ProfileMenu } from "@/components/nav/profile-menu";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { SearchDropdown } from "@/components/search/search-dropdown";
import type { AuthenticatedUser } from "@/lib/auth/admin-guard";
import { cn } from "@/lib/utils";

interface AdminTopbarProps {
  user: AuthenticatedUser;
}

interface NavigationItem {
  href: string;
  label: string;
  Icon: LucideIcon;
}

interface NavigationGroup {
  label: string;
  items: NavigationItem[];
}

function canAccessPath(role: Role, href: string) {
  if (
    href === "/admin/posts" ||
    href === "/admin/schedules" ||
    href === "/admin/about"
  ) {
    return role === "WRITER" || role === "ADMIN";
  }
  if (href === "/admin/comments" || href === "/admin/moderation") {
    return role === "MODERATOR" || role === "ADMIN";
  }
  return role === "ADMIN";
}

function getRoleLabel(role: Role) {
  if (role === "ADMIN") return "Administrateur";
  if (role === "WRITER") return "Rédacteur";
  return "Modérateur";
}

const GROUPS: NavigationGroup[] = [
  {
    label: "Contenus",
    items: [
      { href: "/admin/posts", label: "Publications", Icon: FileText },
      { href: "/admin/about", label: "Page À propos", Icon: Building2 },
      {
        href: "/admin/schedules",
        label: "Emplois du temps",
        Icon: CalendarClock,
      },
    ],
  },
  {
    label: "Communauté",
    items: [
      { href: "/admin/comments", label: "Commentaires", Icon: MessageCircle },
      { href: "/admin/moderation", label: "Modération", Icon: ShieldAlert },
    ],
  },
  {
    label: "Administration",
    items: [{ href: "/admin/users", label: "Utilisateurs", Icon: Users }],
  },
  {
    label: "Communication",
    items: [{ href: "/admin/sms", label: "SMS", Icon: MessageCircle }],
  },
];

function AdminLink({
  href,
  children,
  active,
  onClick,
}: Readonly<{
  href: string;
  children: React.ReactNode;
  active: boolean;
  onClick?: () => void;
}>) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-10 items-center rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        active
          ? "bg-primary/10 text-primary"
          : "text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      {children}
    </Link>
  );
}

export function AdminTopbar({ user }: Readonly<AdminTopbarProps>) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const filteredGroups = GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => canAccessPath(user.role, item.href)),
  })).filter((group) => group.items.length > 0);
  const closeMobile = () => setMobileOpen(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background">
      <div className="mx-auto flex min-h-16 max-w-[1600px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/admin"
            className="flex shrink-0 items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <img src="/logo.png" alt="" className="h-9 w-9 object-contain" />
            <span className="hidden min-w-0 sm:block">
              <span className="block text-sm font-bold leading-4 text-foreground">
                CSM Niangon
              </span>
              <span className="mt-1 block text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                Administration
              </span>
            </span>
          </Link>

          <nav
            aria-label="Navigation d’administration"
            className="ml-3 hidden items-center gap-1 xl:flex"
          >
            <AdminLink href="/admin" active={pathname === "/admin"}>
              <LayoutDashboard className="mr-2 h-4 w-4" aria-hidden="true" />
              Tableau de bord
            </AdminLink>

            {filteredGroups.map((group) => {
              const isGroupActive = group.items.some(
                (item) =>
                  pathname === item.href ||
                  pathname.startsWith(`${item.href}/`),
              );
              return (
                <details key={group.label} className="group relative">
                  <summary
                    className={cn(
                      "flex min-h-10 cursor-pointer list-none items-center gap-1 rounded-md px-3 text-sm font-medium transition-colors [&::-webkit-details-marker]:hidden",
                      isGroupActive
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {group.label}
                    <ChevronDown
                      className="h-3.5 w-3.5 transition-transform group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <div className="absolute left-0 top-full z-50 mt-2 min-w-52 rounded-lg border border-border bg-background p-1.5 shadow-lg shadow-black/5">
                    {group.items.map((item) => (
                      <AdminLink
                        key={item.href}
                        href={item.href}
                        active={
                          pathname === item.href ||
                          pathname.startsWith(`${item.href}/`)
                        }
                      >
                        {item.label}
                      </AdminLink>
                    ))}
                  </div>
                </details>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/"
            target="_blank"
            className="hidden items-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground 2xl:flex"
          >
            Voir le site
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <div className="hidden w-48 2xl:block">
            <SearchDropdown />
          </div>
          <NotificationBell userId={user.id} />
          <span className="hidden text-right lg:block">
            <span className="block text-sm font-semibold leading-4 text-foreground">
              {user.prenom} {user.nom}
            </span>
            <span className="mt-1 block text-[11px] text-muted-foreground">
              {getRoleLabel(user.role)}
            </span>
          </span>
          <ProfileMenu
            nom={user.nom}
            prenom={user.prenom}
            username={user.username}
            avatar={user.avatar}
            email={user.email}
          />
          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            aria-label={
              mobileOpen
                ? "Fermer le menu d’administration"
                : "Ouvrir le menu d’administration"
            }
            aria-expanded={mobileOpen}
            aria-controls="admin-mobile-navigation"
            className="flex h-10 w-10 items-center justify-center rounded-md text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 xl:hidden"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          id="admin-mobile-navigation"
          aria-label="Navigation d’administration"
          className="border-t border-border bg-background px-4 py-3 xl:hidden sm:px-6"
        >
          <div className="mx-auto max-w-[1600px] space-y-4">
            <AdminLink
              href="/admin"
              active={pathname === "/admin"}
              onClick={closeMobile}
            >
              <LayoutDashboard className="mr-2 h-4 w-4" aria-hidden="true" />
              Tableau de bord
            </AdminLink>
            {filteredGroups.map((group) => (
              <section key={group.label}>
                <h2 className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {group.label}
                </h2>
                <div className="grid gap-1 sm:grid-cols-2">
                  {group.items.map((item) => (
                    <AdminLink
                      key={item.href}
                      href={item.href}
                      active={
                        pathname === item.href ||
                        pathname.startsWith(`${item.href}/`)
                      }
                      onClick={closeMobile}
                    >
                      <item.Icon className="mr-2 h-4 w-4" aria-hidden="true" />
                      {item.label}
                    </AdminLink>
                  ))}
                </div>
              </section>
            ))}
            <Link
              href="/"
              target="_blank"
              onClick={closeMobile}
              className="flex min-h-10 items-center gap-2 border-t border-border px-3 pt-2 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              Voir le site
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
