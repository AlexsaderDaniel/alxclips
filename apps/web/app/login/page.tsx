export default async function LoginPage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  return (
    <main>
      <h1>ALXclips</h1>
      <p>Cole a live. A gente acha os melhores momentos.</p>
      {erro === "negado" && <p role="alert">Você cancelou o login na Twitch.</p>}
      <a href="/api/auth/login">Entrar com Twitch</a>
    </main>
  );
}
