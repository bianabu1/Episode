import { createHash } from "node:crypto";

/** Stable JSON: object keys sorted at every level so the hash does not depend on key order. */
export function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const keys = Object.keys(value).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function specHash(spec) {
  return createHash("sha256").update(canonicalJson(spec)).digest("hex");
}

/** Maps a path relative to apps/web/app (e.g. "(customer)/campaigns/[id]/page.tsx") to its URL route. */
export function routeFromPagePath(relativePath) {
  const segments = relativePath
    .replace(/\\/g, "/")
    .replace(/\/?page\.tsx$/, "")
    .split("/")
    .filter((segment) => segment && !/^\(.*\)$/.test(segment));
  return `/${segments.join("/")}`;
}

/** Reads the simple `key: value` frontmatter block at the top of an article. */
export function parseFrontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!match) return null;
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    const pair = /^([A-Za-z]+):\s*(.*)$/.exec(line.trim());
    if (pair) fields[pair[1]] = pair[2].replace(/^["']|["']$/g, "");
  }
  return fields;
}

/**
 * Pure guide check.
 * @param {object} input
 * @param {Array<object>} input.specs Page spec entries.
 * @param {string[]} input.routes Routes discovered from apps/web/app page.tsx files.
 * @param {Map<string, string>} input.sources Source file contents keyed by repo-relative path.
 * @param {Map<string, string>} input.articles Article contents keyed by article id.
 * @returns {string[]} Error messages; empty when the guide is valid.
 */
export function checkGuide({ specs, routes, sources, articles }) {
  const errors = [];
  const specIds = new Set();
  const specRoutes = new Set();
  const articleIds = new Set();

  for (const spec of specs) {
    const label = spec.id ?? "<missing id>";
    if (!spec.id) errors.push("spec is missing id");
    if (specIds.has(spec.id)) errors.push(`duplicate spec id ${spec.id}`);
    specIds.add(spec.id);
    if (specRoutes.has(spec.route))
      errors.push(`duplicate spec route ${spec.route}`);
    specRoutes.add(spec.route);
    if (typeof spec.purpose !== "string" || spec.purpose.trim() === "")
      errors.push(`${label}: purpose is empty`);
    if (!Array.isArray(spec.audience) || spec.audience.length === 0)
      errors.push(`${label}: audience is empty`);
    if (!sources.has(spec.source)) {
      errors.push(`${label}: source ${spec.source} does not exist`);
      continue;
    }
    const source = sources.get(spec.source);
    const controlIds = new Set();
    for (const control of spec.controls ?? []) {
      if (controlIds.has(control.id))
        errors.push(`${label}: duplicate control ${control.id}`);
      controlIds.add(control.id);
      if (!source.includes(`data-guide-id="${control.id}"`)) {
        errors.push(
          `${label}: control ${control.id} is not marked in ${spec.source}`,
        );
      }
    }
    checkArticle(spec, label, articles, errors, articleIds);
  }

  for (const route of routes) {
    if (!specRoutes.has(route)) errors.push(`route ${route} has no page spec`);
  }
  for (const route of specRoutes) {
    if (!routes.includes(route))
      errors.push(`spec route ${route} has no page.tsx`);
  }
  for (const id of articles.keys()) {
    if (!articleIds.has(id)) errors.push(`article ${id} has no page spec`);
  }
  return errors;
}

function checkArticle(spec, label, articles, errors, articleIds) {
  if (!spec.articleId) {
    errors.push(`${label}: articleId is missing`);
    return;
  }
  articleIds.add(spec.articleId);
  if (!articles.has(spec.articleId)) {
    errors.push(`${label}: article ${spec.articleId} does not exist`);
    return;
  }
  const frontmatter = parseFrontmatter(articles.get(spec.articleId));
  if (!frontmatter) {
    errors.push(`article ${spec.articleId}: missing frontmatter`);
    return;
  }
  if (frontmatter.id !== spec.articleId)
    errors.push(`article ${spec.articleId}: id does not match`);
  if (!frontmatter.reviewedBy)
    errors.push(`article ${spec.articleId}: reviewedBy is empty`);
  if (frontmatter.reviewedSpecHash !== specHash(spec)) {
    errors.push(
      `article ${spec.articleId}: spec changed since review (update reviewedSpecHash after review)`,
    );
  }
}
