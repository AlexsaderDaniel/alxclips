import { AppShell } from "@/components/app-shell";
import { requirePageSession } from "@/lib/page-session";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requirePageSession("admin");
  return <AppShell admin>{children}</AppShell>;
}
