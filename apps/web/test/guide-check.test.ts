import { describe, expect, it } from "vitest";
import {
  checkGuide,
  parseFrontmatter,
  routeFromPagePath,
  specHash,
} from "../../../scripts/guide-check.mjs";

const spec = {
  id: "campaigns",
  route: "/campaigns",
  source: "apps/web/src/campaigns/CampaignsPanel.tsx",
  purpose: "Lists campaigns.",
  audience: ["customer"],
  controls: [{ id: "campaigns.filter.status" }],
  articleId: "campaigns",
};
const source = '<select data-guide-id="campaigns.filter.status" />';

function articleFor(overrides: Record<string, string> = {}) {
  const fields = {
    id: "campaigns",
    version: "1",
    reviewedSpecHash: specHash(spec),
    reviewedBy: "owner",
    ...overrides,
  };
  const head = Object.entries(fields)
    .map(([key, value]) => `${key}: ${value}`)
    .join("\n");
  return `---\n${head}\n---\n\n# Campaigns\n`;
}

function run(overrides: Partial<Parameters<typeof checkGuide>[0]> = {}) {
  return checkGuide({
    specs: [spec],
    routes: ["/campaigns"],
    sources: new Map([[spec.source, source]]),
    articles: new Map([["campaigns", articleFor()]]),
    ...overrides,
  });
}

describe("guide check", () => {
  it("passes for a consistent spec, source, and reviewed article", () => {
    expect(run()).toEqual([]);
  });

  it("reports a control that is not marked in its source", () => {
    const errors = run({ sources: new Map([[spec.source, "<select />"]]) });
    expect(errors).toContain(
      "campaigns: control campaigns.filter.status is not marked in apps/web/src/campaigns/CampaignsPanel.tsx",
    );
  });

  it("reports an article whose reviewed hash is stale after the spec changes", () => {
    const changed = { ...spec, purpose: "Changed purpose." };
    const errors = run({ specs: [changed] });
    expect(
      errors.some((error) => error.includes("spec changed since review")),
    ).toBe(true);
  });

  it("reports a page route that has no spec", () => {
    expect(run({ routes: ["/campaigns", "/settings"] })).toContain(
      "route /settings has no page spec",
    );
  });
});

describe("route and frontmatter helpers", () => {
  it("derives URL routes from page paths, ignoring route groups and keeping dynamic segments", () => {
    expect(routeFromPagePath("(customer)\\campaigns\\[id]\\page.tsx")).toBe(
      "/campaigns/[id]",
    );
    expect(routeFromPagePath("page.tsx")).toBe("/");
  });

  it("returns null for text without frontmatter", () => {
    expect(parseFrontmatter("# no frontmatter")).toBeNull();
  });
});
