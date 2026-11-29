import { NextResponse } from "next/server";
import { limit } from "./lib/rate-limit";

export function proxy(req: Request) {
  return limit(req) ?? NextResponse.next();
}

// Fora: o envio de arquivo (com proxy o Next corta o corpo em 10 MB; a rota chama o limite), o editor e os arquivos estáticos.
export const config = {
  matcher: ["/api/((?!projects/[^/]+/assets/?$).*)", "/((?!api/|_next/|editor/|.*\\.).*)"],
};
