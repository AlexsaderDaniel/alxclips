import { createPool } from "./pool";
import { migrate } from "./migrate";

const pool = createPool();
try {
  const applied = await migrate(pool);
  console.log(applied.length ? `Migrações aplicadas: ${applied.join(", ")}` : "Banco já está atualizado.");
} finally {
  await pool.end();
}
