import * as esbuild from "esbuild";
import path from "path";
import { fileURLToPath } from "url";
import { existsSync, mkdirSync } from "fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const outfile = path.join(root, "public", "embeds", "city-research.js");

mkdirSync(path.dirname(outfile), { recursive: true });

function resolveSrcAlias(spec) {
  const rel = spec.slice(2);
  const base = path.join(root, "src", rel);
  if (existsSync(base) && !base.endsWith(path.sep)) return base;
  for (const ext of [".tsx", ".ts", ".jsx", ".js", ".json"]) {
    const candidate = base + ext;
    if (existsSync(candidate)) return candidate;
  }
  for (const ext of ["/index.tsx", "/index.ts", "/index.js"]) {
    const candidate = base + ext;
    if (existsSync(candidate)) return candidate;
  }
  return base;
}

const aliasPlugin = {
  name: "alias",
  setup(build) {
    build.onResolve({ filter: /^@\// }, (args) => ({
      path: resolveSrcAlias(args.path)
    }));
  }
};

await esbuild.build({
  entryPoints: [path.join(root, "src", "embeds", "city-research-entry.ts")],
  bundle: true,
  format: "iife",
  outfile,
  platform: "browser",
  target: ["es2020"],
  minify: true,
  legalComments: "none",
  sourcemap: false,
  treeShaking: true,
  plugins: [aliasPlugin],
  loader: {
    ".ts": "ts",
    ".tsx": "tsx"
  },
  logLevel: "info"
});

console.log("bundled", path.relative(root, outfile));
