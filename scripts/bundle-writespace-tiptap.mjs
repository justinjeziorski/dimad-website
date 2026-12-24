import * as esbuild from "esbuild";
import path from "path";
import { fileURLToPath } from "url";
import { copyFileSync, mkdirSync } from "fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const outfile = path.join(root, "public", "embeds", "writespace-tiptap.js");

mkdirSync(path.dirname(outfile), { recursive: true });
const dictDir = path.join(root, "public", "dictionaries");
mkdirSync(dictDir, { recursive: true });
copyFileSync(path.join(root, "node_modules", "dictionary-en", "index.aff"), path.join(dictDir, "en.aff"));
copyFileSync(path.join(root, "node_modules", "dictionary-en", "index.dic"), path.join(dictDir, "en.dic"));
copyFileSync(path.join(root, "node_modules", "an-array-of-english-words", "index.json"), path.join(dictDir, "en-words.json"));

await esbuild.build({
  entryPoints: [path.join(root, "src", "embeds", "writespace-tiptap.ts")],
  bundle: true,
  format: "iife",
  globalName: "DimadWriteSpaceTiptap",
  outfile,
  platform: "browser",
  target: ["es2020"],
  minify: true,
  legalComments: "none",
  sourcemap: false,
  treeShaking: true,
  define: {
    "process.env.NODE_ENV": JSON.stringify("production")
  },
  logLevel: "info"
});

console.log("bundled", path.relative(root, outfile));
