const LOGIN = /^[a-z0-9_]{4,25}$/;
const HOSTS = new Set(["twitch.tv", "www.twitch.tv", "m.twitch.tv"]);
// Primeiros segmentos de URL da Twitch que não são canais.
const RESERVED = new Set([
  "videos", "directory", "downloads", "jobs", "p", "settings", "subscriptions", "turbo", "wallet", "friends",
  "inventory", "drops", "moderator", "popout", "store", "prime", "login", "signup", "search", "team", "u",
  "dashboard", "broadcast", "clips", "embed", "event", "legal", "partner", "payments", "products", "user",
]);

/** Extrai o login de um canal da Twitch a partir de um link ou do próprio login. `null` se não for um canal. */
export function parseChannelLink(input: string): string | null {
  if (typeof input !== "string") return null;
  const raw = input.trim().replace(/^@/, "");
  if (raw.length === 0 || raw.length > 300) return null;

  let login: string;
  if (/[/.:?#]/.test(raw)) {
    let url: URL;
    try {
      url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
    } catch {
      return null;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    if (!HOSTS.has(url.hostname.toLowerCase())) return null;
    const segments = url.pathname.split("/").filter(Boolean);
    if (segments.length !== 1) return null;
    login = (segments[0] as string).toLowerCase();
  } else {
    login = raw.toLowerCase();
  }
  if (!LOGIN.test(login) || RESERVED.has(login)) return null;
  return login;
}
