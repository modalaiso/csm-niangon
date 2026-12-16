import { AdminShell } from "@/components/admin/admin-shell";
import { requireDashboardAccess } from "@/lib/auth/admin-guard";

export const metadata = {
  title: "Dashboard | CSM Niangon",
};

export default async function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await requireDashboardAccess();

  return <AdminShell user={user}>{children}</AdminShell>;
}
