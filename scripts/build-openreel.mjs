// Compila o editor OpenReel (commit fixado) com a ponte do ALXclips e o copia para apps/web/public/editor/.
// Uso: node scripts/build-openreel.mjs [sha]
// O OpenReel entra como dependência isolada (clone em .cache/openreel + patch), não como fork.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const REPO_URL = "https://github.com/Augani/openreel-video.git";
const PINNED_SHA = "b358fabb45ed3e3c19a4d518b09b61660dff6bed";
const sha = process.argv[2] ?? PINNED_SHA;
if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error("informe o SHA completo (40 caracteres) do commit do OpenReel");

const cache = join(ROOT, ".cache", "openreel");
const patch = join(ROOT, "patches", "openreel-bridge.patch");
const out = join(ROOT, "apps", "web", "public", "editor");
const win = process.platform === "win32";

const run = (cmd, args, cwd = cache) => {
  console.log(`> ${cmd} ${args.join(" ")}`);
  execFileSync(cmd, args, { cwd, stdio: "inherit", shell: win && cmd !== "git" });
};

if (!existsSync(join(cache, ".git"))) {
  mkdirSync(dirname(cache), { recursive: true });
  run("git", ["clone", "--filter=blob:none", REPO_URL, cache], ROOT);
}
run("git", ["fetch", "origin"]);
run("git", ["checkout", "--force", sha]);
run("git", ["reset", "--hard", sha]);
run("git", ["clean", "-fdq", "apps/web/src"]);
run("git", ["apply", "--whitespace=nowarn", patch]);
// Trilha principal magnética: o arquivo-fonte (testado no repositório) entra no editor ao lado da ponte
copyFileSync(join(ROOT, "patches", "alx-magnet.ts"), join(cache, "apps", "web", "src", "alx-magnet.ts"));

// Sem scripts de pós-instalação das dependências (nada de código de terceiros rodando na instalação).
run("pnpm", ["install", "--frozen-lockfile", "--ignore-scripts"]);

rmSync(out, { recursive: true, force: true });
run("pnpm", ["--filter", "@openreel/web", "exec", "vite", "build", "--base", "/editor/", "--outDir", out, "--emptyOutDir"]);
// Cena de exemplo das miniaturas dos efeitos (a do OpenReel é uma cidadezinha lisa): colorida, com contraste e brilho
copyFileSync(join(ROOT, "assets", "effect-preview-sample.jpg"), join(out, "effect-previews", "sample-scene.jpg"));
console.log(`\nEditor compilado em ${out} (commit ${sha}, com a ponte do ALXclips).`);
