import pg from "pg";

export function createPool(url: string | undefined = process.env.DATABASE_URL): pg.Pool {
  if (!url) throw new Error("DATABASE_URL não definida");
  return new pg.Pool({ connectionString: url });
}
