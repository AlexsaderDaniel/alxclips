import { resolve } from "node:path";
import type { NextConfig } from "next";

// O .env fica na raiz do monorepo.
try {
  process.loadEnvFile(resolve(import.meta.dirname, "../../.env"));
} catch {
  // sem .env: variáveis vêm do ambiente
}

const config: NextConfig = {
  transpilePackages: ["@alx/db", "@alx/twitch", "@alx/project", "@alx/credits", "@alx/costs", "@alx/worker", "@alx/storage", "@alx/openreel-adapter", "@alx/exports", "@alx/render", "@alx/admin", "@alx/billing"],
  serverExternalPackages: ["pg"],
  devIndicators: false, // some a bolinha "N" do modo de desenvolvimento que ficava por cima do cartão do plano
};

export default config;
