// Planos FICTÍCIOS (R$) para a tela Planos. Não há cobrança real: o beta fechado tem um plano único no banco.
// Quando o pagamento existir, esta tabela passa a vir do banco/gateway e a tela não muda.
export type MockPlan = {
  id: string; name: string; tag: string; price: number; cred: number; mon: number; hrs: number; gb: number;
  res: string; wm: boolean; buf: string; hist: string; edit: string; seats: number; sup: string;
};

export const MOCK_PLANS: MockPlan[] = [
  { id: "free", name: "Free", tag: "Para testar a ideia", price: 0, cred: 20, mon: 1, hrs: 3, gb: 1, res: "720p", wm: true, buf: "10 min", hist: "3 dias", edit: "Aparar e legendar", seats: 1, sup: "Comunidade" },
  { id: "starter", name: "Starter", tag: "Para começar a clipar", price: 29, cred: 100, mon: 1, hrs: 30, gb: 5, res: "1080p", wm: false, buf: "30 min", hist: "30 dias", edit: "Aparar, legenda e texto", seats: 1, sup: "E-mail" },
  { id: "pro", name: "Pro", tag: "Para clipar toda semana", price: 79, cred: 300, mon: 2, hrs: 100, gb: 20, res: "1080p", wm: false, buf: "30 min", hist: "90 dias", edit: "Linha do tempo completa", seats: 1, sup: "E-mail" },
  { id: "editor", name: "Editor", tag: "Para quem edita a fundo", price: 149, cred: 700, mon: 3, hrs: 200, gb: 60, res: "1080p", wm: false, buf: "60 min", hist: "1 ano", edit: "Completo + estilos salvos", seats: 1, sup: "Prioritário" },
  { id: "studio", name: "Studio", tag: "Para canais e times pequenos", price: 299, cred: 1600, mon: 6, hrs: 400, gb: 150, res: "4K", wm: false, buf: "60 min", hist: "1 ano", edit: "Completo + estilos salvos", seats: 3, sup: "Prioritário" },
  { id: "business", name: "Business", tag: "Para agências e redes", price: 699, cred: 4500, mon: 15, hrs: 1000, gb: 500, res: "4K", wm: false, buf: "120 min", hist: "Ilimitado", edit: "Completo + estilos salvos", seats: 10, sup: "Dedicado" },
];

export const ANNUAL_DISCOUNT = 0.2;
export const planPrice = (p: MockPlan, annual: boolean) => (annual ? Math.round(p.price * (1 - ANNUAL_DISCOUNT)) : p.price);
