import { billingDepsFromEnv, handleBilling, handleSubscribe } from "@/lib/billing";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return handleBilling(req, billingDepsFromEnv(getPool()));
}

export function POST(req: Request) {
  return handleSubscribe(req, billingDepsFromEnv(getPool()));
}
