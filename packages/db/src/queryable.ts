import type { QueryResult, QueryResultRow } from "pg";

/** Pool, PoolClient ou transação: qualquer coisa que execute SQL. */
export type Queryable = {
  query<R extends QueryResultRow = any>(text: string, values?: unknown[]): Promise<QueryResult<R>>;
};
