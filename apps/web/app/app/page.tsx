import { MonitoresPanel } from "./monitores-panel";

export default async function MonitoresPage({ searchParams }: { searchParams: Promise<{ twitch?: string }> }) {
  return <MonitoresPanel twitchResult={(await searchParams).twitch} />;
}
