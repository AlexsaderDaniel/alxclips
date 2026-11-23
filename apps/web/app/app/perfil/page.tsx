import { PerfilForm } from "./perfil-form";

export default function PerfilPage() {
  return (
    <main>
      <h1>Perfil de corte</h1>
      <PerfilForm />
      <h2>Clipe oficial do seu canal (opcional)</h2>
      <p>Se a live é a sua, conecte o canal para a Twitch criar e entregar o clipe oficial.</p>
      <a href="/api/auth/connect-channel">Conectar meu canal</a>
    </main>
  );
}