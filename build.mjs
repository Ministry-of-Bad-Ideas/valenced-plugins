import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const repo = { name: "vibing's plugins", description: "Valenced plugins by vibing", icon: "voice_bar_bluetooth" };

function baseUrl() {
  if (process.argv[2]) return process.argv[2].replace(/\/$/, "");
  const origin = execFileSync("git", ["remote", "get-url", "origin"], { encoding: "utf8" }).trim();
  const m = origin.match(/github\.com[:/]([^/]+)\/(.+?)(?:\.git)?$/);
  if (!m) throw new Error(`can't derive pages url from ${origin}, pass it as an argument`);
  return `https://${m[1]}.github.io/${m[2]}`;
}

const base = baseUrl();
mkdirSync("docs", { recursive: true });
const plugins = {};

for (const id of readdirSync("plugins")) {
  const src = join("plugins", id);
  const manifest = JSON.parse(readFileSync(join(src, "manifest.json"), "utf8"));
  if (manifest.id !== id) throw new Error(`${src}: folder name must equal manifest id`);

  const stage = mkdtempSync(join(tmpdir(), "plugin-"));
  writeFileSync(join(stage, "manifest.json"), JSON.stringify(manifest) + "\n");
  execFileSync("npx", ["--yes", "esbuild@0.25.12", "--minify", "--target=es2020", "--legal-comments=none", join(src, manifest.dist.script), `--outfile=${join(stage, manifest.dist.script)}`], { stdio: "inherit" });

  const zip = resolve("docs", `${id}@${manifest.version}.zip`);
  execFileSync("zip", ["-q", "-X", "-r", zip, "."], { cwd: stage });
  const bytes = readFileSync(zip);

  plugins[id] = {
    name: manifest.name,
    description: manifest.description,
    author: manifest.author,
    icon: manifest.icon,
    channels: { latest: manifest.version },
    versions: {
      [manifest.version]: {
        url: `${base}/${id}@${manifest.version}.zip`,
        sha256: createHash("sha256").update(bytes).digest("hex"),
        size: bytes.length,
        dependencies: manifest.dependencies ?? {},
      },
    },
  };
}

writeFileSync("docs/index.json", JSON.stringify({ format: 1, ...repo, plugins }, null, 2) + "\n");
console.log(`wrote docs/index.json for ${base}`);
