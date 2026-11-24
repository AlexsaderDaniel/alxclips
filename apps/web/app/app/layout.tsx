import { AppShell } from "@/components/app-shell";
import { requirePageSession } from "@/lib/page-session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requirePageSession();
  return <AppShell>{children}</AppShell>;
}
