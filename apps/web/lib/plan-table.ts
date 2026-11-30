/** O que as telas mostram dos planos. Quem vale é o banco (migrações 017 e 022); `plan-table.test.ts` confere que são iguais. */
export const PLAN_TABLE = [
  { id: "starter", name: "Starter", priceMinor: 2990, channels: 1, recording: 1, hours: 40, credits: 210, storageGb: 4, maxFps: 30, soon: false },
  { id: "pro", name: "Pro", priceMinor: 6990, channels: 3, recording: 3, hours: 75, credits: 550, storageGb: 6, maxFps: 60, soon: false },
  { id: "editor", name: "Clipador", priceMinor: 11990, channels: 6, recording: 4, hours: 150, credits: 880, storageGb: 8, maxFps: 60, soon: false },
  { id: "studio", name: "Studio", priceMinor: 19990, channels: 12, recording: 8, hours: 300, credits: 1200, storageGb: 12, maxFps: 60, soon: false },
  { id: "business", name: "Business", priceMinor: 84990, channels: 18, recording: 12, hours: 600, credits: 5000, storageGb: 15, maxFps: 60, soon: false },
];

export const TRIAL = { days: 7, channels: 1, hours: 10, credits: 50, storageGb: 1, maxFps: 30 };
