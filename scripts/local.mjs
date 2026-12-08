// Inicia o sistema no próprio computador, para testes. Uso: npm run local  (ou --demo)
import { spawnSync, spawn } from "node:child_process";
import { existsSync, statSync, readdirSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const run = (args, extraEnv = {}) => {
  const r = spawnSync(npm, args, { stdio: "inherit", shell: process.platform === "win32", env: { ...process.env, ...extraEnv } });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

if (process.env.DATABASE_URL) {
  console.log("\n⚠ DATABASE_URL está definida: o sistema vai usar esse banco, não o banco local.\n");
}

console.log("\n▶ Preparando o banco de dados local…");
run(["run", "db:migrate"]);
run(["run", "db:seed"]);
if (process.argv.includes("--demo")) run(["run", "db:demo"], { NODE_ENV: "development" });

// Compila só quando o código mudou desde a última vez.
const newest = (dir) => {
  let t = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    t = Math.max(t, e.isDirectory() ? newest(p) : statSync(p).mtimeMs);
  }
  return t;
};
const buildId = path.join(root, ".next", "BUILD_ID");
const srcTime = Math.max(newest(path.join(root, "src")), statSync(path.join(root, "package.json")).mtimeMs);
if (!existsSync(buildId) || statSync(buildId).mtimeMs < srcTime) {
  console.log("\n▶ Compilando o sistema (só na primeira vez ou depois de atualizações, ~1 min)…");
  run(["run", "build"]);
}

const port = process.env.PORT || "3000";
const url = `http://localhost:${port}`;
console.log(`\n✅ Sistema no ar em ${url}\n   Para desligar, feche esta janela (ou Ctrl+C).\n`);
const server = spawn(npm, ["run", "start", "--", "-p", port], { stdio: "inherit", shell: process.platform === "win32" });
setTimeout(() => {
  const opener = process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  // Se não conseguir abrir o navegador, segue normalmente (basta abrir o endereço à mão).
  try {
    const child = spawn(opener[0], opener[1], { stdio: "ignore", detached: true });
    child.on("error", () => console.log(`   Abra no navegador: ${url}`));
    child.unref();
  } catch {
    console.log(`   Abra no navegador: ${url}`);
  }
}, 2500);
server.on("exit", (c) => process.exit(c ?? 0));
