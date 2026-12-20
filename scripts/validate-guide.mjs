import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { checkGuide, routeFromPagePath } from "./guide-check.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const appDir = join(root, "apps", "web", "app");
const articleDir = join(root, "docs", "guide", "articles");

function findPages(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return findPages(full);
    return entry.name === "page.tsx" ? [relative(appDir, full)] : [];
  });
}

const specs = JSON.parse(
  readFileSync(join(root, "docs", "guide", "page-specs.json"), "utf8"),
).pages;
const routes = findPages(appDir).map(routeFromPagePath);

const sources = new Map();
for (const spec of specs) {
  const path = join(root, spec.source);
  if (existsSync(path)) sources.set(spec.source, readFileSync(path, "utf8"));
}

const articles = new Map();
if (existsSync(articleDir)) {
  for (const file of readdirSync(articleDir)) {
    if (file.endsWith(".md"))
      articles.set(
        file.replace(/\.md$/, ""),
        readFileSync(join(articleDir, file), "utf8"),
      );
  }
}

const errors = checkGuide({ specs, routes, sources, articles });
if (errors.length > 0) {
  for (const error of errors) console.error(`guide: ${error}`);
  process.exitCode = 1;
} else {
  console.log(
    `guide valid: ${specs.length} pages, ${specs.reduce((n, s) => n + (s.controls?.length ?? 0), 0)} controls`,
  );
}
