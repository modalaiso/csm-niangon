"use client";

import type { Role } from "@prisma/client";
import {
  ArrowUpRight,
  Building2,
  CalendarDays,
  ChevronRight,
  FileText,
  LayoutDashboard,
  type LucideIcon,
  Menu,
  MessageCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Send,
  Settings,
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
import { Avatar } from "@/components/ui/avatar";
import type { AuthenticatedUser } from "@/lib/auth/admin-guard";
import { cn } from "@/lib/utils";

interface AdminShellProps {
  user: AuthenticatedUser;
  children: React.ReactNode;
}

interface NavigationItem {
  href: string;
  label: string;
  Icon: LucideIcon;
  roles: Role[];
}

interface NavigationGroup {
  label: string;
  items: NavigationItem[];
}

const GROUPS: NavigationGroup[] = [
  {
    label: "Contenus",
    items: [
      {
        href: "/admin/posts",
        label: "Publications",
        Icon: FileText,
        roles: ["WRITER", "ADMIN"],
      },
      {
        href: "/admin/about",
        label: "Page À propos",
        Icon: Building2,
        roles: ["WRITER", "ADMIN"],
      },
      {
        href: "/admin/schedules",
        label: "Emplois du temps",
        Icon: CalendarDays,
        roles: ["WRITER", "ADMIN"],
      },
    ],
  },
  {
    label: "Communauté",
    items: [
      {
        href: "/admin/comments",
        label: "Commentaires",
        Icon: MessageCircle,
        roles: ["MODERATOR", "ADMIN"],
      },
      {
        href: "/admin/moderation",
        label: "Modération",
        Icon: ShieldAlert,
        roles: ["MODERATOR", "ADMIN"],
      },
    ],
  },
  {
    label: "Administration",
    items: [
      {
        href: "/admin/users",
        label: "Utilisateurs",
        Icon: Users,
        roles: ["ADMIN"],
      },
      {
        href: "/admin/sms",
        label: "Communication SMS",
        Icon: Send,
        roles: ["ADMIN"],
      },
    ],
  },
];

const PAGE_LABELS: Record<string, string> = {
  "/admin": "Vue d’ensemble",
  "/admin/posts": "Publications",
  "/admin/posts/new": "Nouvelle publication",
  "/admin/about": "Page À propos",
  "/admin/schedules": "Emplois du temps",
  "/admin/comments": "Commentaires",
  "/admin/moderation": "Modération",
  "/admin/users": "Utilisateurs",
  "/admin/sms": "Communication SMS",
};

function getPageLabel(pathname: string) {
  if (PAGE_LABELS[pathname]) return PAGE_LABELS[pathname];
  if (/^\/admin\/posts\/[^/]+\/edit$/.test(pathname)) {
    return "Modifier une publication";
  }
  if (/^\/admin\/schedules\/[^/]+$/.test(pathname)) {
    return "Modifier un emploi du temps";
  }
  return "Administration";
}

function roleLabel(role: Role) {
  if (role === "ADMIN") return "Administrateur";
  if (role === "WRITER") return "Rédacteur";
  if (role === "MODERATOR") return "Modérateur";
  return "Utilisateur";
}

function NavLink({
  href,
  label,
  Icon,
  active,
  collapsed,
  onNavigate,
}: Readonly<{
  href: string;
  label: string;
  Icon: LucideIcon;
  active: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
}>) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      title={collapsed ? label : undefined}
      className={cn(
        "group flex min-h-10 items-center gap-3 rounded-lg px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "bg-emerald-50 text-emerald-800"
          : "text-slate-600 hover:bg-slate-100 hover:text-slate-950",
        collapsed && "justify-center px-0",
      )}
    >
      <Icon
        className={cn(
          "h-[18px] w-[18px] shrink-0",
          active
            ? "text-emerald-700"
            : "text-slate-400 group-hover:text-slate-600",
        )}
        aria-hidden="true"
      />
      {!collapsed && <span className="truncate">{label}</span>}
      {!collapsed && active && (
        <span className="ml-auto h-1.5 w-1.5 rounded-full bg-emerald-600" />
      )}
    </Link>
  );
}

export function AdminShell({ user, children }: Readonly<AdminShellProps>) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const pageLabel = getPageLabel(pathname);
  const groups = GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.roles.includes(user.role)),
  })).filter((group) => group.items.length > 0);

  const renderNavigation = (isCollapsed: boolean, onNavigate?: () => void) => (
    <>
      <NavLink
        href="/admin"
        label="Vue d’ensemble"
        Icon={LayoutDashboard}
        active={pathname === "/admin"}
        collapsed={isCollapsed}
        onNavigate={onNavigate}
      />
      {groups.map((group) => (
        <section key={group.label} className="mt-7">
          {!isCollapsed && (
            <h2 className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              {group.label}
            </h2>
          )}
          <div className="space-y-1">
            {group.items.map(({ href, label, Icon }) => (
              <NavLink
                key={href}
                href={href}
                label={label}
                Icon={Icon}
                active={pathname === href || pathname.startsWith(`${href}/`)}
                collapsed={isCollapsed}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        </section>
      ))}
    </>
  );

  const sidebarContent = (isCollapsed: boolean, onNavigate?: () => void) => (
    <>
      <div className="flex h-[68px] items-center border-b border-slate-200/80 px-5">
        <Link
          href="/admin"
          aria-label="CSM Niangon — administration"
          onClick={onNavigate}
          className="flex min-w-0 items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <img
            src="/logo.png"
            alt=""
            className="h-9 w-9 shrink-0 object-contain"
          />
          {!isCollapsed && (
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-bold leading-4 text-slate-900">
                CSM Niangon
              </span>
              <span className="mt-1 block text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">
                Espace de gestion
              </span>
            </span>
          )}
        </Link>
        {onNavigate && (
          <button
            type="button"
            aria-label="Fermer la navigation"
            onClick={onNavigate}
            className="ml-auto flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 xl:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <nav
        aria-label="Navigation d’administration"
        className="min-h-0 flex-1 overflow-y-auto px-3 py-5"
      >
        {renderNavigation(isCollapsed, onNavigate)}
      </nav>

      <div className="border-t border-slate-200/80 p-3">
        <Link
          href="/settings"
          onClick={onNavigate}
          title={isCollapsed ? "Paramètres du compte" : undefined}
          className={cn(
            "flex min-h-10 items-center gap-3 rounded-lg px-3 text-[13px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950",
            isCollapsed && "justify-center px-0",
          )}
        >
          <Settings
            className="h-[18px] w-[18px] shrink-0 text-slate-400"
            aria-hidden="true"
          />
          {!isCollapsed && <span>Paramètres du compte</span>}
        </Link>
        <Link
          href="/"
          target="_blank"
          onClick={onNavigate}
          title={isCollapsed ? "Voir le site public" : undefined}
          className={cn(
            "mt-1 flex min-h-10 items-center gap-3 rounded-lg px-3 text-[13px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950",
            isCollapsed && "justify-center px-0",
          )}
        >
          <ArrowUpRight
            className="h-[18px] w-[18px] shrink-0 text-slate-400"
            aria-hidden="true"
          />
          {!isCollapsed && <span>Voir le site public</span>}
        </Link>
        <div
          className={cn(
            "mt-3 flex items-center gap-3 border-t border-slate-200/80 px-2 pt-3",
            isCollapsed && "justify-center px-0",
          )}
        >
          <Avatar
            username={user.username}
            avatar={user.avatar}
            nom={user.nom}
            prenom={user.prenom}
            className="h-9 w-9"
          />
          {!isCollapsed && (
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-800">
                {user.prenom} {user.nom}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-slate-500">
                {roleLabel(user.role)}
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );

  return (
    <div className="admin-app admin-shell min-h-screen">
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-slate-200/80 bg-white transition-[width] duration-200 xl:flex",
          collapsed ? "w-[76px]" : "w-[256px]",
        )}
      >
        {sidebarContent(collapsed)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 xl:hidden">
          <button
            type="button"
            aria-label="Fermer la navigation"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 bg-slate-950/30"
          />
          <aside className="relative flex h-full w-[min(84vw,300px)] flex-col border-r border-slate-200 bg-white shadow-xl">
            {sidebarContent(false, () => setMobileOpen(false))}
          </aside>
        </div>
      )}

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-[68px] items-center justify-between gap-3 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Ouvrir la navigation d’administration"
              aria-expanded={mobileOpen}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 xl:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((value) => !value)}
              aria-label={
                collapsed ? "Développer la navigation" : "Réduire la navigation"
              }
              aria-pressed={collapsed}
              className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 xl:flex"
            >
              {collapsed ? (
                <PanelLeftOpen
                  className="h-[18px] w-[18px]"
                  aria-hidden="true"
                />
              ) : (
                <PanelLeftClose
                  className="h-[18px] w-[18px]"
                  aria-hidden="true"
                />
              )}
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden shrink-0 text-slate-400 sm:inline">
                Administration
              </span>
              <ChevronRight
                className="hidden h-3.5 w-3.5 shrink-0 text-slate-300 sm:block"
                aria-hidden="true"
              />
              <span className="truncate font-semibold text-slate-900">
                {pageLabel}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileSearchOpen((open) => !open)}
              aria-label={
                mobileSearchOpen ? "Fermer la recherche" : "Ouvrir la recherche"
              }
              aria-expanded={mobileSearchOpen}
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 lg:hidden"
            >
              <Search className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
            <div
              className={cn(
                "absolute left-4 right-4 top-full z-50 mt-2 rounded-xl border border-slate-200 bg-white p-2 shadow-lg shadow-slate-950/10 lg:static lg:mt-0 lg:block lg:w-56 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none 2xl:w-72",
                mobileSearchOpen ? "block" : "hidden lg:block",
              )}
            >
              <SearchDropdown />
            </div>
            <NotificationBell userId={user.id} />
            <div className="hidden h-8 w-px bg-slate-200 sm:block" />
            <span className="hidden max-w-36 truncate text-right text-xs font-medium text-slate-600 2xl:block">
              {user.prenom} {user.nom}
            </span>
            <ProfileMenu
              nom={user.nom}
              prenom={user.prenom}
              username={user.username}
              avatar={user.avatar}
              email={user.email}
            />
          </div>
        </header>

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <div className="mx-auto w-full max-w-[1600px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
