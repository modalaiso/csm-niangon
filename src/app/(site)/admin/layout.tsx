import { AdminTopbar } from "@/components/admin/admin-topbar";
import { requireDashboardAccess } from "@/lib/auth/admin-guard";

export const metadata = {
  title: "Dashboard | CSM Niangon",
};

export default async function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await requireDashboardAccess();

  return (
    <div className="admin-shell min-h-screen bg-background">
      <AdminTopbar user={user} />
      <main className="min-w-0 overflow-x-hidden px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="mx-auto w-full max-w-[1600px]">{children}</div>
      </main>
    </div>
  );
}
