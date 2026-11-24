import { CortesPanel } from "./cortes-panel";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function CortesPage({ searchParams }: { searchParams: Promise<{ monitor?: string }> }) {
  const { monitor } = await searchParams;
  return <CortesPanel monitorId={monitor && UUID.test(monitor) ? monitor : undefined} />;
}
