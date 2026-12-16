# EPISODE — Visual Identity, Design System and UI/UX Specification

**Canonical reference.** Version 1.0, aligned with `blueprint.md` v1.4 (Part 40). This document is the single source for visual identity, design tokens, component standards, screen specifications, the Screen Registry and visual QA. Other documents reference it and do not duplicate it.

---

## 0. Authority, scope and decisions

### 0.1 Authority and precedence

1. `blueprint.md` governs architecture, security, tenancy, product boundaries and governance. Parts 25 and 30 define the page archetypes, tiers, motion rules and synchronization mechanisms and remain in force.
2. **This document governs** visual identity, tokens, component standards, the Screen Registry and visual QA. Where it and Parts 25 or 30 describe the same visual detail differently, this document wins and the difference is recorded in Appendix C.
3. `EPISODE_Build_Guide.md` schedules the work; the HTML specification describes behavior and is extended by its addendum.

Development agents must not invent design decisions. If something is not specified here, they record an open decision (Appendix E) and ask the owner instead of improvising.

### 0.2 Scope

This is a documentation specification. No frontend code is implemented by it. It covers four product experiences that share one design system but have separate information architecture, navigation, permissions and data:

| Environment | Code | Route namespace | Audience |
|---|---|---|---|
| Platform Admin / Command Center | `PA` | `/platform/*` | EPISODE owner and authorized staff only |
| Agency Workspace | `AG` | `/agency/*` | Marketing agencies |
| Client Workspace | `CL` | `/client/*` | Brands served by an agency |
| Direct Brand Workspace | `DB` | `/brand/*` | Businesses that subscribe directly (blueprint Part 27.6) |
| Shared account and system screens | `SH` | `/account/*`, `/guide/*` | All authenticated users, filtered by role |

Route namespaces are proposed and must be confirmed by ADR (Open decision D-ROUTES). Namespaces are separated in the router, layouts, navigation definitions and authorization policies; shared components never decide permissions on their own (section 12.4).

The Direct Brand Workspace is not in the original three-environment list; it is kept because blueprint Part 27.6 requires it. It reuses Client Workspace and Agency Studio components in a simplified navigation.

### 0.3 Decisions made and conflicts resolved

| ID | Topic | Decision | Basis |
|---|---|---|---|
| D-LANG | Interface language | **Fixed English interface, no language switcher.** The architecture is *localization-ready* (central string catalog, direction-aware components, locale-aware formatting for content) but ships one interface language. Multilingual behavior is in input and content (briefs in any language, content generated and adapted per language, right-to-left content rendering). | Owner decision recorded in blueprint Part 25.9 and 29.5. The integration brief for this document asked for English, Hebrew and Arabic with language switching; that requirement is **not adopted** and is listed as an open owner decision (E-1) so it can be reversed by ADR. |
| D-THEME | Theme baseline | **Dark Premium is the baseline**; a complete light theme is defined with the same semantic tokens. Customers may choose theme; Platform Admin defaults to dark. | Integration brief |
| D-DIRECT | Fourth experience | Direct Brand Workspace is retained as a simplified variant. | Blueprint 27.6 |
| D-GUIDE | Guide Assistant | A persistent help entry exists in every environment, filtered by audience. | Blueprint Part 32 |
| D-ARCH | Page structure | Page archetypes and tiers from Part 30 are the structural basis of all screens (section 5). | Blueprint Part 30 |

### 0.4 What is proposed and needs owner approval

The palette, typefaces, logo treatment and icon set are **proposed defaults** chosen to be accessible and implementation-ready. The owner approves or replaces them (Open decision D-BRAND) before design system v1 is built. Replacing values changes token files only; components and screens must not change.

---

## 1. Visual identity

### 1.1 Direction

**Premium Enterprise SaaS and AI Creative Technology Platform.** EPISODE should feel like a sophisticated global software company with a cinematic creative edge, never like a generic AI dashboard or a collection of unrelated tools.

| Quality | What it means in the interface |
|---|---|
| Premium | Restrained palette, generous spacing in creative areas, precise alignment, no decorative clutter |
| Modern | Clean geometry, calm surfaces, purposeful motion |
| Professional | Plain language, exact numbers, clear states, no novelty gimmicks |
| Minimal but powerful | One primary action per screen, depth available through progressive disclosure |
| Consistent | One token source, one component per concept, one status vocabulary |
| Intuitive | The user always sees what is happening, what comes next, what it costs and whether approval is needed |
| Scalable | Works from a solo brand to an enterprise agency; handles long lists and long text |
| International | Neutral wording, locale-aware formatting for content, direction-aware layout for content |

### 1.2 Character of the three expressive modes

-   **Operational surfaces** (Platform Admin, ledgers, settings, monitoring): compact, text-forward, data-dense, quiet.
-   **Creative surfaces** (Studio, Gallery, Review, onboarding): media-first, larger scale, richer but still disciplined motion.
-   **Client-facing surfaces**: the customer's showroom; calm, spacious, polished; no operational vocabulary.

These correspond to the operational and expressive tiers of blueprint Part 30.4; tiers change token values, not components.

### 1.3 Brand elements

-   **Wordmark:** "EPISODE" in the display typeface, tracked, with a one-color variant for dark and light themes. Final logo artwork is an owner-supplied asset (Open decision D-BRAND). Until supplied, the wordmark is typeset, not drawn.
-   **Brand signature:** a single accent gradient reserved for brand moments (login, onboarding, empty hero states, primary generation call to action). It is never used for data, status or body UI.
-   **Imagery:** product screens and customer media are the imagery. No stock illustrations of robots, brains or glowing circuitry.
-   **Voice in the interface:** direct, plain, accurate; no exclamation marks in system messages; costs and consequences stated explicitly.

---

## 2. Design tokens

### 2.1 Architecture and naming

Three layers, one source file (`design/tokens/*.json`), generated into every consumer (web CSS custom properties, typed TypeScript constants, mobile tokens, email and report templates):

1.  **Primitive tokens:** raw values, named by scale. `ep.prim.color.indigo.600`
2.  **Semantic tokens:** roles that components use. `ep.color.bg.surface`, `ep.color.text.secondary`, `ep.color.border.control`
3.  **Component tokens:** component-specific aliases of semantic tokens, only when needed. `ep.button.primary.bg`

**Naming:** `ep.<category>.<role>[.<variant>][.<state>]`; CSS form `--ep-<category>-<role>-<variant>-<state>`. Categories: `color`, `font`, `size`, `space`, `radius`, `shadow`, `border`, `motion`, `z`, `opacity`, `breakpoint`. Names describe role, never appearance (`danger`, not `red`). Themes (`dark`, `light`) override only semantic tokens. Feature code may use semantic or component tokens only; raw hex, pixel and millisecond values in feature code fail CI (blueprint Part 30.9).

### 2.2 Color: dark theme (baseline)

| Token | Value | Use |
|---|---|---|
| `ep.color.bg.canvas` | `#0A0C12` | Application background |
| `ep.color.bg.surface` | `#11141D` | Cards, panels, sidebar |
| `ep.color.bg.raised` | `#171B27` | Inputs, hovered rows, nested cards |
| `ep.color.bg.elevated` | `#1E2332` | Popovers, menus, selected rows |
| `ep.color.bg.overlay` | `#262C3E` | Modals and drawers |
| `ep.color.border.subtle` | `#222838` | Dividers inside a surface |
| `ep.color.border.default` | `#2E3548` | Card outlines |
| `ep.color.border.strong` | `#434C66` | Emphasis, table headers |
| `ep.color.border.control` | `#5A6484` | Input and control boundaries (3:1) |
| `ep.color.text.primary` | `#F3F5FB` | Headings and body |
| `ep.color.text.secondary` | `#B4BBCF` | Supporting text |
| `ep.color.text.tertiary` | `#949CB6` | Hints, metadata |
| `ep.color.text.disabled` | `#5D6580` | Disabled (exempt from contrast rules) |
| `ep.color.brand.default` | `#5B4BEA` | Primary buttons, selected indicators |
| `ep.color.brand.hover` | `#6C5DF5` | Hover and pressed variants |
| `ep.color.brand.text` | `#9A8FFF` | Links and brand-colored text |
| `ep.color.accent.creative` | `#2DD4BF` | Creative highlights, progress for generation |
| `ep.color.success` / `warning` / `danger` / `info` | `#3DDC97` / `#F7B955` / `#FF6B81` / `#5BAEFF` | Semantic status |
| `ep.color.focus.ring` | `#B7ACFF` | Focus indicator |
| `ep.color.brand.gradient` | `linear-gradient(135deg, #5B4BEA, #2DD4BF)` | Brand moments only |

### 2.3 Color: light theme

| Token | Value |
|---|---|
| `ep.color.bg.canvas` / `surface` / `raised` | `#F5F6FA` / `#FFFFFF` / `#F0F2F8` |
| `ep.color.bg.elevated` / `overlay` | `#FFFFFF` with elevation shadow / `#FFFFFF` |
| `ep.color.border.subtle` / `default` / `strong` / `control` | `#E6E9F2` / `#D8DCE8` / `#B7BDD0` / `#8A92AB` |
| `ep.color.text.primary` / `secondary` / `tertiary` | `#121626` / `#454C63` / `#5B637C` |
| `ep.color.brand.default` / `hover` / `text` | `#4B3DE0` / `#3A2DC4` / `#4B3DE0` |
| `ep.color.accent.creative` | `#0F8F7E` |
| `ep.color.success` / `warning` / `danger` / `info` | `#0B7A57` / `#8A5300` / `#C2283F` / `#1B5FC2` |
| `ep.color.focus.ring` | `#3A2DC4` |

### 2.4 Contrast verification (computed)

Ratios are WCAG 2.x contrast ratios computed for the values above. Required: 4.5:1 for normal text, 3:1 for large text and for non-text UI boundaries.

| Pair (dark theme) | Ratio | Requirement |
|---|---|---|
| Primary text on canvas / surface / overlay | 17.9 / 16.9 / 12.7 | 4.5 passed |
| Secondary text on canvas / surface / overlay | 10.2 / 9.6 / 7.2 | 4.5 passed |
| Tertiary text on canvas / surface / elevated / overlay | 7.2 / 6.7 / 5.7 / 5.1 | 4.5 passed |
| White text on brand default `#5B4BEA` | 5.8 | 4.5 passed |
| White text on brand hover `#6C5DF5` | 4.6 | 4.5 passed |
| Brand text `#9A8FFF` on canvas / surface / overlay | 7.2 / 6.8 / 5.1 | 4.5 passed |
| Success, warning, danger, info on surface | 10.4 / 10.5 / 6.7 / 7.8 | 4.5 passed |
| Control border `#5A6484` on surface | 3.2 | 3.0 passed |
| Focus ring on surface | 9.1 | 3.0 passed |

| Pair (light theme) | Ratio | Requirement |
|---|---|---|
| Primary / secondary / tertiary text on white | 18.0 / 8.5 / 6.0 | 4.5 passed |
| Tertiary text on canvas / raised | 5.5 / 5.3 | 4.5 passed |
| Brand `#4B3DE0` on white; white on brand | 6.9 / 6.9 | 4.5 passed |
| Success, warning, danger, info on white | 5.3 / 6.3 / 5.7 / 6.1 | 4.5 passed |
| Control border `#8A92AB` on white | 3.1 | 3.0 passed |
| Focus ring on white | 8.9 | 3.0 passed |

Rules: status is never conveyed by color alone (icon and text accompany it); disabled text is exempt but disabled controls remain identifiable; any value changed by the owner must be re-verified before release (visual QA, section 13). Tinted status backgrounds are verified per combination in the token test suite.

### 2.5 Data visualization palette

Eight categorical colors per theme, assigned in order, with a mandatory second encoding (pattern, label, marker or direct labeling) so meaning never depends on hue.

| Series | Dark | Light |
|---|---|---|
| 1 | `#8B7CFF` | `#4B3DE0` |
| 2 | `#2DD4BF` | `#0F8F7E` |
| 3 | `#F7B955` | `#9A5B00` |
| 4 | `#FF6B81` | `#C2283F` |
| 5 | `#5BAEFF` | `#1B5FC2` |
| 6 | `#A3E635` | `#4D7C0F` |
| 7 | `#F472B6` | `#B4237A` |
| 8 | `#94A3B8` | `#475569` |

All series have at least 3:1 against their surface (verified: dark 5.6 to 12.2, light 4.0 to 7.6). Sequential and diverging scales are generated from the brand and semantic hues by the token pipeline and are contrast-tested the same way. **Actual values, forecasts and estimates use different treatments:** actual is a solid line or fill; forecast is dashed with a label; estimate carries an "estimate" badge and a range band.

### 2.6 Typography

Typefaces are proposed (D-BRAND). All are open-licensed (SIL OFL) and **self-hosted** to avoid third-party requests; license verification is an acceptance item.

| Role | Family | Fallback stack |
|---|---|---|
| Display and headings | Bricolage Grotesque (600, 800) | `"Segoe UI", system-ui, sans-serif` |
| Interface and body | DM Sans (400, 500, 700) | `"Segoe UI", system-ui, sans-serif` |
| Data, IDs, code | JetBrains Mono (400, 500) | `ui-monospace, "Cascadia Mono", monospace` |
| Content in Hebrew and Arabic scripts | Noto Sans Hebrew, Noto Sans Arabic | System fonts for the script |

Numbers in tables, KPIs and ledgers use tabular numerals. Content surfaces use the content script's font stack automatically, chosen per content container.

| Token | Size / line height | Weight | Use |
|---|---|---|---|
| `ep.font.size.display` | 48 / 52 | 800 | Hero numbers, onboarding |
| `ep.font.size.h1` | 32 / 38 | 800 | Page title |
| `ep.font.size.h2` | 24 / 30 | 700 | Section title |
| `ep.font.size.h3` | 20 / 26 | 700 | Card and panel title |
| `ep.font.size.h4` | 16 / 22 | 700 | Subsection, table group |
| `ep.font.size.body` | 14 / 21 | 400 | Default interface text |
| `ep.font.size.body-lg` | 16 / 24 | 400 | Reading text in creative and review surfaces |
| `ep.font.size.caption` | 12 / 16 | 500 | Metadata, badges, helper text |
| `ep.font.size.overline` | 11 / 14, tracked | 700 | Labels above groups (never the only label) |

Minimum interface text is 12 px; body text on mobile is 16 px for inputs to prevent zoom. Text must reflow at 200 percent zoom without loss.

### 2.7 Spacing, grid, radius, elevation, borders

| Token group | Values |
|---|---|
| `ep.space` (4 px base) | 0, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96 |
| `ep.radius` | `none` 0, `sm` 4, `md` 8, `lg` 12, `xl` 16, `full` 9999 |
| `ep.border.width` | 1 (default), 2 (focus and selected) |
| `ep.shadow` | `0` none; `1` `0 1px 2px rgba(0,0,0,.35)`; `2` `0 4px 12px rgba(0,0,0,.4)`; `3` `0 12px 32px rgba(0,0,0,.5)`; `4` `0 24px 64px rgba(0,0,0,.55)` (light theme uses lighter alpha) |
| `ep.z` | base 0, sticky 10, dropdown 20, drawer 30, modal 40, popover 50, toast 60, tooltip 70 |

In the dark theme elevation is shown mainly by surface color steps and borders, with shadow as reinforcement.

**Layout grid:** 12 columns on laptop and desktop, 8 on tablet, 4 on mobile. Gutters 24 / 16 / 16; page margins 32 / 24 / 16. Maximum content width 1440 for operational pages, 1280 for reading and review, fluid for studio canvases. Sidebar 264 expanded, 72 collapsed.

**Breakpoints:** `mobile` below 640, `tablet` 640 to 1023, `laptop` 1024 to 1439, `desktop` 1440 and above. Container queries are preferred for components so they adapt to their container, not only the viewport.

### 2.8 Iconography

One icon family with a 1.5 px stroke on a 24 px grid, rendered at 16, 20 (default) and 24. Candidate: Lucide (license and completeness verified in Phase 0, D-ICON). Rules: icons accompany text for status and primary actions; icon-only buttons have an accessible name and a tooltip; directional icons (arrows, chevrons, back, forward, progress direction, reply) mirror automatically when the content direction is right-to-left; icons that depict real objects (play, clock, upload) never mirror.

### 2.9 Motion

Tokens: `ep.motion.duration.instant` 0, `fast` 120, `base` 200, `slow` 320, `expressive` 520 ms; easings `standard` `cubic-bezier(.2,0,0,1)`, `enter` `cubic-bezier(0,0,0,1)`, `exit` `cubic-bezier(.3,0,1,1)`. Patterns, constraints and the reduced-motion mapping follow blueprint Part 30.5. Additional rules: no looping motion except real running tasks; skeletons replace spinners where the layout is known; a media reveal uses opacity and scale up to 1.02 only; progress never invents percentages.

### 2.10 Interaction states

Every interactive element defines these states, using tokens, never ad hoc styles:

| State | Treatment |
|---|---|
| Default | Base tokens |
| Hover | One surface step lighter (dark) or darker (light); pointer devices only |
| Focus (keyboard) | 2 px `focus.ring` outline with 2 px offset, never removed, never clipped |
| Active / pressed | One step beyond hover; for buttons, no scale transform |
| Selected | 2 px brand border or brand-tinted background plus a check or marker (never color only) |
| Disabled | `text.disabled`, no hover, `aria-disabled`, with an explanation tooltip where the reason is not obvious |
| Loading | Inline progress or skeleton; the control keeps its size; repeat activation blocked |
| Error | `danger` border, icon and message linked by `aria-describedby` |
| Read-only | No control chrome; text remains selectable |

---

## 3. Component standards

### 3.1 Rules for every component

1.  One component per concept (blueprint Part 30.7). Before building, check the inventory (Appendix A); extend or compose instead of copying.
2.  Components use semantic and component tokens only, support dark and light themes, all interaction states of 2.10, content in any script and direction, and 200 percent zoom.
3.  Components never read the user's role to decide permissions. They receive capabilities as props from the permission layer and render hidden, disabled-with-reason or denied states accordingly; the server stays authoritative (12.4).
4.  Every component has a catalog entry with variants, states, accessibility notes and a visual regression baseline before it is used in a screen.
5.  The columns below define **Purpose and structure, Variants, States (beyond the standard states of 2.10), Responsive behavior, Accessibility, Interaction and validation behavior** for each component.

### 3.2 Global components

| ID | Component | Purpose and structure | Variants | Extra states | Responsive | Accessibility | Interaction and validation |
|---|---|---|---|---|---|---|---|
| C-01 | Application sidebar | Primary navigation: logo, environment switcher, grouped items with icon and label, collapse control, footer with help and account | Expanded 264, collapsed 72 (icons with tooltips) | Item active, item with badge, item locked by plan | Desktop and laptop persistent; tablet collapsed rail; mobile becomes bottom bar plus drawer | `nav` landmark, `aria-current`, roving focus, labels visible to screen readers when collapsed | Items shown only if permitted; locked items explain why; collapse state remembered per user |
| C-02 | Top navigation | Organization and studio switcher, global search, notifications, guide button, account menu | Default, compact | Switching organization with unsaved work | Condenses to icons on tablet; search becomes an icon opening a full-width sheet on mobile | Landmark `banner`, switcher is a labeled combobox, announced organization change | Switcher warns before discarding unsaved work; shows the active organization explicitly |
| C-03 | Breadcrumbs | Location path | Default, truncated middle | Current page | Collapses to parent link plus overflow menu on mobile | `nav aria-label="Breadcrumb"`, `aria-current` on last item | Each crumb is a real link; labels follow the glossary |
| C-04 | Page header | Title, status badge, description, primary and secondary actions, tabs slot | With tabs, with metrics, creative (large) | Scrolled (sticky compact) | Actions collapse into a menu below tablet; the primary action remains visible | One `h1` per page; actions are buttons in a toolbar | The single primary action is visually dominant; destructive actions are never primary |
| C-05 | Button | Triggers an action | Primary, secondary, tertiary (ghost), danger, link | Loading, with confirm | Min 44 px touch target on touch | Native button; loading announces via live region | Prevent double submit; loading keeps width; danger needs confirmation when irreversible |
| C-06 | Icon button | Compact action | Default, toggle | Pressed (toggle) | 44 px hit area on touch | Accessible name required; tooltip | Toggle state exposed with `aria-pressed` |
| C-07 | Text input | Single-line entry | Default, with prefix or suffix, with counter | Error, read-only, validating | Full width on mobile; 16 px text | Visible label, hint and error linked by `aria-describedby`, `autocomplete` set | Validate on blur and on submit; never block typing; errors say how to fix |
| C-08 | Text area | Multi-line entry | Auto-grow, fixed | Error, at limit | Full width | As input; counter announced politely | Preserves content on failure; paste of long text supported |
| C-09 | Select and dropdown | Choose one or many | Single, multi, searchable, async | Loading options, no results | Becomes a bottom sheet on mobile | Combobox or listbox pattern, full keyboard support | Typeahead; selection remains visible; clear control where optional |
| C-10 | Search | Find within scope | Global, in-page, in-table | Searching, no results | Full-width on mobile | `role="search"`, results announced | Debounced; shows scope; keeps query on navigation back |
| C-11 | Filters | Narrow lists | Inline chips, side panel, saved views | Applied count, none match | Panel becomes a full-screen sheet on mobile | Filter changes announce result counts | Active filters always visible and removable; reset all |
| C-12 | Tabs | Switch sections of one resource | Underline, segmented | Disabled, with badge | Scrollable on mobile | Tab pattern with arrow keys | Selected tab reflected in the URL |
| C-13 | Card | Group related content | Static, interactive, media, KPI, selectable | Skeleton, error | Stacks to one column on mobile | Interactive cards expose one primary link; no nested interactive confusion | Entire-card click only when there is a single action |
| C-14 | Data table | Dense records | Compact, comfortable, selectable rows, expandable rows, sticky header and first column | Empty, loading skeleton, error, stale | Transforms to stacked record cards on mobile, with the same actions | Real table semantics, sortable headers with `aria-sort`, row selection announced | Server-side sort, filter and pagination; column visibility; bulk actions with confirmation; export respects permissions |
| C-15 | Pagination and virtual list | Navigate large sets | Pages, cursor, infinite with virtualization | Loading more | Compact controls on mobile | Page changes announced; focus management after change | Page size configurable; scroll position restored |
| C-16 | Chart | Visualize data | Line, bar, area, stacked, donut, sparkline, heatmap | Loading, no data, partial data | Simplifies (fewer ticks, legend below) on small screens | Text alternative and data table toggle; color plus pattern or label; keyboard-focusable points | Tooltips on hover and focus; actual, forecast and estimate styles per 2.5 |
| C-17 | Progress indicator | Show running work | Determinate, indeterminate, stepper, job rail | Failed, paused, awaiting approval | Compact on mobile | `progressbar` role with value or labeled indeterminate text | Never shows an invented percentage; shows last update time |
| C-18 | Status badge | State of an object | Registry-driven (blueprint 30.8) | None | Text may wrap, never truncate the status word | Icon plus text, never color alone | Labels come from the status registry only |
| C-19 | Notification and toast | Feedback | Toast, banner, inline alert, notification center item | Persistent for errors | Toasts at top on mobile | `role="status"` or `alert` by severity; not auto-dismissed if actionable | Errors persist until acknowledged; every toast with an action stays long enough to use |
| C-20 | Modal dialog | Focused task or decision | Standard, confirm, form | Submitting, error summary | Full-screen sheet on mobile | `dialog` role, focus trap, Escape closes, focus returns | Destructive confirm names the object; primary action never preselected for destructive |
| C-21 | Drawer | Secondary detail or editing | Right, left (direction-aware), bottom sheet | Dirty (unsaved) | Bottom sheet on mobile | Same as dialog; background inert | Warns on close with unsaved changes |
| C-22 | Tooltip | Short supplementary label | Default | None | Not relied on for touch; essential content is never tooltip-only | Appears on focus and hover, dismissible, hoverable | No interactive content inside |
| C-23 | Popover | Richer contextual content | Menu, info, form | Open | Becomes a sheet on mobile | Focus managed, Escape closes | Closes on outside click |
| C-24 | Empty state | First use or no results | First-use, no-results, no-permission, no-data-yet | None | Centered, compact | Heading plus actionable text | Always offers a next action the user is permitted to take |
| C-25 | Loading state | Pending data | Skeleton (known layout), inline spinner (unknown) | Slow (over threshold) | Same structure at every size | Busy state announced once, not repeatedly | Replaces content in place without layout shift |
| C-26 | Error state | Failure | Inline, section, page, network, permission denied | Retrying | Same structure | Error summary receives focus on page-level failures | Says what happened, what is safe, how to retry; permission-denied never leaks record details |
| C-27 | Confirmation dialog | Irreversible or external actions | Delete, publish, send, spend, role change | Typed confirmation for the most severe | Full-screen sheet on mobile | As dialog | States consequences and cost; typed confirmation of the object name for the most severe actions |
| C-28 | Form pattern | Field groups, sections, validation summary, save bar | Single page, multi-step, inline edit | Dirty, saving, saved, conflict | Single column on mobile | Error summary at top with links, fieldsets and legends | Optimistic concurrency conflict dialog; unsaved-change guard; server validation mirrors client rules |
| C-29 | Date, time and range pickers | Temporal input | Date, time, range, presets | Invalid range | Native pickers on touch where suitable | Keyboard entry always possible, format hint | Time zone shown explicitly; stored in UTC |
| C-30 | File uploader | Select and upload | Single, multi, drop zone | Queued, uploading, validating, rejected, retrying | Camera and gallery options on mobile | Drop zone has a button equivalent; per-file status announced | Per-file retry; validation reasons stated; matches blueprint Part 36.4 |

### 3.3 Advanced components

| ID | Component | Purpose and structure | Variants | Extra states | Responsive | Accessibility | Interaction and validation |
|---|---|---|---|---|---|---|---|
| A-01 | AI generation panel | Parameters, reference selection, cost estimate, generate action | Image, video, voice, avatar, text | Estimating, over budget, awaiting approval, running, failed | Collapses into a bottom sheet on mobile | Cost and approval requirements announced before the action | Shows low, expected and high estimate and the credit balance; requires approval above limits (Part 35.6) |
| A-02 | Agent status card | Identity (from registry), role, state, current task, cost to date | Compact, detailed | Idle, running, waiting for tool, waiting for approval, blocked, failed, paused | Stacks | State as icon plus text; live region for state change | Actions limited to permitted pause, takeover, open task |
| A-03 | Activity timeline | Chronological events with actor, action, evidence, time | Task replay, audit, project activity | Live, stale, redacted entries | Single column | List semantics, redaction marked in text | Filters by actor and type; shows last updated time |
| A-04 | Credit consumption indicator | Balance, reserved, consumed, forecast | Inline, meter, ledger summary | Low balance, exhausted | Compact | Values with units; threshold text | Links to ledger; warns before spending, never after |
| A-05 | Video preview card | Poster, duration, status, quick actions | Grid, list, review | Generating, failed, rights-restricted | Tap to play on mobile | Captions toggle, keyboard play, no autoplay audio | Muted preview on hover or focus for creative tier only; pausable |
| A-06 | Image gallery | Browse and select images | Grid, masonry, lightbox | Loading thumbnails, selection mode | Two to three columns on phone | Alt text from metadata, arrow-key navigation in lightbox | Multi-select, compare, zoom; selection count announced |
| A-07 | Asset card and picker | Asset thumbnail, name, type, rights badge, usage | Card, row, picker dialog | Archived, analyzing, awaiting verification | Picker is a full-screen sheet on mobile | Name and type available to screen readers | Reference role selector for scenes (Part 36.8) |
| A-08 | Storyboard component | Ordered frames with shot notes, duration, references | Board, list, timeline | Frame generating, frame failed | Horizontal scroll replaced by vertical list on mobile | Ordered list semantics, reorder via keyboard | Drag and keyboard reorder; frame detail drawer |
| A-09 | Episode card | Episode title, status, version, progress, owner | Compact, detailed | Locked, awaiting approval | Stacks | Status text | Opens episode workspace |
| A-10 | Campaign card | Campaign name, goal, dates, status, health | Compact, detailed | At risk, paused | Stacks | Status text | Opens campaign workspace |
| A-11 | Approval component | Version-bound decision with comments | Inline bar, panel, queue row | Pending, approved, changes requested, expired | Decision bar sticks to the bottom on mobile | Decision outcomes announced | Approves a specific version only; reason required for change requests (Part 30.7) |
| A-12 | Workflow visualizer and builder | Nodes, edges, inspector, list alternative | View-only, editable | Validation error, running, paused | Compact view-only mode on mobile | Complete keyboard alternative and list view | Cycle detection at save; version and publish lifecycle (Part 25) |
| A-13 | Content calendar | Month, week, list, channel lanes | Agency, client (read-mostly) | Collision, failed publish | List view by default on mobile | Grid semantics with labeled dates | Drag with keyboard alternative; reschedule confirmation |
| A-14 | Financial KPI card | Metric, definition, actual versus forecast, delta, freshness | Single, with sparkline | Stale, estimate | Two per row on mobile | Value and trend as text | Definition and source on focus; drill-through |
| A-15 | Analytics visualization set | Standard dashboard charts with filters | Overview, channel, campaign | Partial data | Simplified | As charts | Date range and comparison controls |
| A-16 | Agent dependency graph | Task and agent dependency view | Graph, critical path, table alternative | Blocked, cycle detected | Table alternative by default on mobile | Complete table alternative | Highlights blockers and critical path |
| A-17 | System health indicator | Service status, SLO, last check | Dot with label, panel | Degraded, down, unknown | Compact | Text plus icon | Shows last check time; unknown is never shown as healthy |
| A-18 | Cost estimate and approval dialog | Estimate range, balance, policy, approve or adjust | Task, batch, regeneration | Insufficient credits, needs approver | Full-screen sheet | Costs read as text before the action buttons | Blocks dispatch until acknowledged (Part 35.6) |
| A-19 | Reference selector | Choose assets with roles and priority for a scene | Panel, dialog | Conflict, provider limit exceeded | Full-screen on mobile | Priority order operable by keyboard | Shows dropped optional references and blocked required ones (Part 36.8) |
| A-20 | Routing explanation panel (admin) | Candidates, rejections with reasons, scores | Summary, detail | None | Table | Table semantics | Visible to platform roles only (Part 37.13) |
| A-21 | Guide panel | Guide Assistant conversation, steps, highlights | Side panel, bottom sheet | Thinking, no source, escalated | Bottom sheet | Live region for answers; keyboard operable | Emits only registered guide intents (Part 32.11) |
| A-22 | Findings list (Red Team, assurance) | Findings with severity, gate, status, retest | Table, board | Exception expiring | Cards | Severity as text and icon | Closure only through retest rules (Part 39) |

---

## 4. Four product experiences: information architecture

All environments share tokens and components. They do **not** share navigation definitions, routes, layouts, permission policies or data. Navigation items are declared per environment, filtered by capability, and every route is authorized on the server regardless of what the menu shows.

### 4.1 Platform Admin (owner and authorized staff only)

A private operating environment for running the EPISODE company: an enterprise control center, a financial intelligence platform and an AI operations command center. Always shows an environment label (DEV, STAGING, PROD) and uses the operational tier. Dark theme by default.

| Group | Modules |
|---|---|
| Overview | Executive Overview |
| Customers | Customer Management, Onboarding analytics |
| Money | Financial Intelligence Center, Billing and subscriptions, Credit ledger |
| AI operations | AI Cost Intelligence, Production Router controls, AI Agent Organization |
| Growth | Sales and CRM, EPISODE Marketing |
| Support | Customer Support and Mail Center, Privacy requests |
| Product | Product Intelligence |
| Engineering | Platform Engineering, GitHub Integration, Infrastructure and DevOps |
| Governance | Security and Governance, Red Team Center, Assurance Center, Audit logs |
| System | System Configuration, Staff and roles, Staff Guide |

### 4.2 Agency Workspace

A creative and marketing operations environment. Not an ERP, HR, payroll, accounting or procurement system.

| Group | Modules |
|---|---|
| Home | Executive Dashboard |
| Clients | Clients and Brands, Briefs |
| Strategy | Brand Brain, Campaign Strategy |
| Creative | Series and Episodes, AI Creative Studio, Asset Library |
| Work | Workflow and Approvals, Content Calendar, Publishing |
| Insight | Analytics, Customer Intelligence, Financial Intelligence (authorized) |
| People | Team Management, Collaborators, Scope and Change Requests |
| Account | Billing and Credits, Settings |

### 4.3 Client Workspace

A simplified, polished environment for a brand served by an agency. It must not expose agency margins, supplier rates, staff records, internal notes, other clients, Platform Admin functions or internal AI infrastructure details (no routing, provider names unless the owner decides otherwise, costs or prompts).

| Group | Modules |
|---|---|
| Home | Dashboard, Brand Overview |
| Campaigns | Campaign Overview, Performance |
| Review | Content Review, Approvals, Feedback |
| Plan | Content Calendar, Publishing Status |
| Brand | Brand Assets |
| Work with the agency | Requests and Communication, Brief submission |

### 4.4 Direct Brand Workspace

One organization that is both tenant and brand, with no agency concepts and at most six primary navigation items: Home, Campaigns, Studio, Assets, Review and Publish, Results, with Billing and Settings under the account menu. Advanced features (workflow builder, multiple studios, integrations) are revealed progressively (blueprint 27.6).

---

## 5. Screen specification system

### 5.1 How a screen is specified

Every screen is specified by three things, which together provide all twenty required fields:

1.  its **archetype template** (5.2), which defines layout, header and toolbar, standard states, mobile behavior and accessibility once for all screens of that archetype;
2.  its **registry row** (section 6), which defines identity, environment, purpose, route, roles, navigation location, main content and components, primary actions and data dependencies;
3.  its **screen-specific notes** (sections 7 and 8 for the dashboards and the Creative Studio, and notes in the registry where it departs from its archetype).

| Required field | Where it is defined |
|---|---|
| 1 Screen ID, 2 name, 3 environment | Registry: ID, Screen, ID prefix |
| 4 Business purpose | Registry: Screen and Main content; module purpose in section 4 |
| 5 Primary user and permissions | Registry: Roles |
| 6 Navigation location | Registry: Nav |
| 7 Page layout, 8 header and toolbar | Archetype template |
| 9 Main content sections, 10 cards, charts, tables, components | Registry: Main content |
| 11 Primary actions, 12 secondary actions | Registry: Primary actions; archetype template for secondary actions (filters, export, share, help) |
| 13 User interactions | Archetype template and component standards (section 3) |
| 14 Data displayed, 20 API and data dependencies | Registry: Data |
| 15 Empty, 16 loading, 17 error states | Archetype template (section 5.2) and component standards C-24 to C-26 |
| 18 Mobile behavior | Archetype template and section 9 |
| 19 Accessibility | Archetype template and section 11 |

A screen that departs from its archetype must say so in the registry. A screen is not complete until its registry row, its archetype behavior and its visual, accessibility, role and state tests are satisfied (section 13).

### 5.2 Archetype templates (defaults inherited by every screen)

| Archetype (tier) | Layout | Header and toolbar | Empty / loading / error | Mobile | Accessibility |
|---|---|---|---|---|---|
| Overview (operational for PA, expressive for CL and DB) | KPI row, then two-column cards and activity feed, max width 1440 | Title, date range, environment or organization context, refresh with last-updated time | First-use card with the next step; skeleton tiles; per-card error with retry | KPI tiles two per row, cards stacked, charts simplified | Cards are landmarks with headings; every chart has a data table alternative |
| Studio (expressive) | Stage rail on the start side, canvas in the center, parameter and cost panel on the end side, job rail below | Project title, version, stage, cost estimate, primary Generate | Guided prompt with examples; canvas placeholder; failed-generation panel with reason and options | Stage selector at top, canvas first, parameters in bottom sheet | Stage changes announced; canvas controls keyboard operable; media has captions and descriptions |
| Gallery (expressive) | Filter rail, media grid, detail drawer | Search, type and status filters, view toggle, upload | Upload prompt; thumbnail skeletons; retry per item | Two-column grid, filters in sheet | Alt text from metadata; arrow-key grid navigation |
| Pipeline (operational) | Board or table with status columns, side detail drawer | Search, filters, saved views, bulk actions | Create-first prompt; row skeletons; error banner | Table becomes cards; board becomes stage tabs | Drag has a keyboard alternative; status as text |
| Canvas (operational) | Pan and zoom surface, inspector, mini-map, list alternative | Mode (edit or view), zoom, undo and redo, validate, publish | Template picker; skeleton canvas; validation panel | View-only compact mode and list alternative | Complete keyboard and list alternative |
| Review (expressive) | Large preview, versions side by side, comment rail, decision bar | Title, version selector, status, deadline | "Nothing to review" with next step; preview skeleton; media failure with download or retry | Preview first, comments in sheet, sticky decision bar | Media controls labeled, captions, decisions announced |
| Schedule (operational) | Calendar and list, channel lanes, side detail | Range, channel filters, view toggle, schedule | Empty calendar with create prompt; skeleton grid | List view default | Grid semantics; keyboard move and reschedule |
| Report (operational, expressive for client reports) | Filter bar, chart sections with definitions, summary narrative | Date range, comparison, export | "No data yet" with reason and freshness; chart skeletons; partial-data notice | Stacked charts, simplified legends | Text alternatives, data tables, no color-only encoding |
| Ledger (operational) | Dense table, totals row, filters, drill-through | Period, filters, export, reconcile status | Explanation of no records; skeleton rows; error with retry and reference ID | Stacked record cards with identical actions | Table semantics, sticky headers, announced sorting |
| Settings (operational) | Grouped forms in sections with side index | Search settings, save bar | Defaults shown; skeleton form; per-field and summary errors | Single column, sticky save bar | Fieldsets, error summary with links |
| Live activity (operational) | Timeline plus detail, state indicators, staleness label | Live toggle, filters, last-updated time | "No activity" with reason; skeleton timeline; connection-lost banner with retry | Single column, detail as sheet | Live regions rate-limited; redaction explained in text |
| Guided flow (expressive) | Stepper, one decision per step, progress, save and resume | Step title, exit and save | Never empty; step skeleton; inline error with recovery | One step per screen, fixed footer actions | Step changes announced; focus to step heading |

All archetypes also provide: permission-denied state that does not leak record details; stale-data state with explicit refresh; partial-success state for bulk or multi-step actions; and success states linking to the resulting resource (HTML specification section 4).

### 5.3 Role shorthand used in the registry

Platform: `Owner`, `PFin` (Platform Finance), `PSup` (Support), `PEng` (Engineering), `PSec` (Security or Auditor), `PAny` (any platform role with the screen's capability). Agency: `AdmA` (agency admin), `Str` (strategist), `Crt` (creator), `Rev` (reviewer), `FinA` (agency finance, authorized), `Col` (external collaborator, scoped). Client: `CliO` (client owner), `CliA` (client approver), `CliV` (client viewer). Direct brand: `BrO`, `BrE` (editor), `BrA` (approver), `BrV` (viewer). Shared: `Any` (any authenticated user). Roles are minimum audiences; final visibility is computed from capabilities (blueprint 26.7). Platform roles never appear on non-platform screens and vice versa.

### 5.4 Test reference convention

Every screen `<ID>` has, by convention, the tests `E2E-<ID>` (primary flow), `VR-<ID>` (visual regression, light and dark, desktop and mobile, plus right-to-left content samples where the screen shows content), `A11Y-<ID>` (automated plus manual checks), `RBAC-<ID>` (role visibility and server refusal), `STATE-<ID>` (empty, loading, error, permission-denied, stale) and `RESP-<ID>` (breakpoint behavior). The machine-readable registry (`docs/frontend/screen-registry.json`) links each ID to its route, roles, components and test files, and CI fails when any link is missing.

---

## 6. Screen Registry

Routes are relative to the environment namespace and are proposals confirmed by ADR (D-ROUTES). Data names refer to domain areas whose API contracts are defined in the API specification.

### 6.1 Shared screens (`SH`, all authenticated users)

| ID | Screen | Archetype | Route | Roles | Nav | Main content and components | Primary actions | Data |
|---|---|---|---|---|---|---|---|---|
| SH-01 | Sign in | Guided flow | `/account/sign-in` | Any | Entry | Sign-in form, method choices per ADR, brand signature panel | Sign in, recover access | identity |
| SH-02 | Sign up | Guided flow | `/account/sign-up` | Any | Entry | Choice "business or agency", verification, plan or trial summary | Create account | identity, plans |
| SH-03 | Accept invitation | Guided flow | `/account/invite/:token` | Invitee | Email link | Organization, role, terms acceptance | Accept, decline | invitations |
| SH-04 | Verify email and organization | Guided flow | `/account/verify` | Any | Onboarding | Verification status and steps | Verify, resend | identity |
| SH-05 | Recover access | Guided flow | `/account/recover` | Any | Entry | Recovery steps, MFA recovery | Recover | identity |
| SH-06 | Account and security | Settings | `/account/security` | Any | Account menu | Sessions, MFA, passkeys, notification preferences | Revoke session, enroll MFA | identity |
| SH-07 | Notification center | Pipeline | `/account/notifications` | Any | Top bar | Notification list, filters, preferences | Mark read, open item | notifications |
| SH-08 | Onboarding checklist | Guided flow | `/account/onboarding` | Any (scenario-specific) | Home banner | Scenario checklist with progress and stall hints | Continue step | onboarding |
| SH-09 | Terms and consent records | Settings | `/account/consents` | Any | Account menu | Accepted terms with versions, rights confirmations | View, re-accept | consents |
| SH-10 | Guide Assistant | Overlay panel | `/guide` (panel) | Any | Help button | A-21 panel, article links, escalation | Ask, show me, talk to a person | guide |
| SH-11 | Global search results | Pipeline | `/account/search` | Any | Top bar | Results grouped by area, filtered by permission | Open result | search |
| SH-12 | Not found and access denied | Settings | `/account/denied` | Any | System | Neutral explanation, next steps, no record details | Go home, request access | none |

### 6.2 Platform Admin screens (`PA`, owner and authorized staff only)

| ID | Screen | Archetype | Route | Roles | Nav | Main content and components | Primary actions | Data |
|---|---|---|---|---|---|---|---|---|
| PA-01 | Executive Dashboard | Overview | `/platform/overview` | Owner, PFin, PEng, PSec (scoped) | Overview | KPI cards (section 7.1), alerts, agent activity, approvals pending | Drill down, acknowledge alert | finance, tenants, infra, agents |
| PA-02 | Customers and tenants | Ledger | `/platform/customers` | Owner, PFin, PSup | Customers | A-table of tenants with plan, status, usage, health, margin (role-scoped) | Open tenant, filter, export | tenants |
| PA-03 | Tenant detail | Overview | `/platform/customers/:id` | Owner, PFin, PSup | Customers | Plan, credits, usage, health, support sessions, onboarding state | Change plan, start support session, suspend | tenants, billing |
| PA-04 | Support sessions and access | Ledger | `/platform/support-access` | Owner, PSup, PSec | Customers | Requested, approved and active sessions with reason and expiry | Request, approve, revoke | access audit |
| PA-05 | Onboarding analytics | Report | `/platform/onboarding` | Owner, PSup | Customers | Funnels per scenario, time to first value, stall points | Filter scenario | onboarding events |
| PA-06 | Financial Intelligence overview | Overview | `/platform/finance` | Owner, PFin | Money | Revenue, cost, margin, alerts, pending overrun approvals | Drill down | finance |
| PA-07 | Cost explorer | Report | `/platform/finance/costs` | Owner, PFin | Money | Cost by provider, model, operation, tenant and period | Filter, export | cost events |
| PA-08 | Customer profitability | Ledger | `/platform/finance/customers` | Owner, PFin | Money | Margin by customer with heavy-user flags | Open customer | margin snapshots |
| PA-09 | Plan and usage-type profitability | Report | `/platform/finance/plans` | Owner, PFin | Money | Margin by plan and usage type, margin floor status | Compare | margin snapshots |
| PA-10 | Failure and retry cost | Report | `/platform/finance/failures` | Owner, PFin, PEng | Money | Cost of failure per provider, model, content type, classification | Inspect failures | cost events |
| PA-11 | Credit economics | Report | `/platform/finance/credits` | Owner, PFin | Money | Cost per credit, breakage, expiry, trial cost | Adjust assumptions (simulation) | credit ledger |
| PA-12 | Forecasts and budgets | Pipeline | `/platform/finance/budgets` | Owner, PFin | Money | Budget policies, pending approvals, forecast accuracy | Approve, edit policy (two-person rule) | budgets |
| PA-13 | Alerts and anomalies | Pipeline | `/platform/finance/alerts` | Owner, PFin | Money | Alert list with severity and owner | Acknowledge, assign | alerts |
| PA-14 | Reconciliation | Ledger | `/platform/finance/reconcile` | Owner, PFin | Money | Provider and payment reconciliation, variances | Resolve, sign off | reconciliation |
| PA-15 | Pricing lab | Report | `/platform/finance/pricing-lab` | Owner, PFin | Money | What-if plan and credit price simulation, labeled hypotheses | Run simulation | usage history |
| PA-16 | Billing and subscriptions | Ledger | `/platform/billing` | Owner, PFin | Money | Plans, subscriptions, invoices, payment events | Open invoice, retry | billing |
| PA-17 | Credit ledger | Ledger | `/platform/billing/ledger` | Owner, PFin | Money | Immutable ledger entries, filters | Export | credit ledger |
| PA-18 | AI usage and costs | Report | `/platform/ai/usage` | Owner, PFin, PEng | AI operations | Tokens, media usage, cost anomalies by agent and provider | Filter, drill | usage |
| PA-19 | Providers and model registry | Ledger | `/platform/ai/providers` | Owner, PEng | AI operations | Provider and model records, capability provenance, health | Enable or disable, edit with approval | registry |
| PA-20 | Routing policies | Settings | `/platform/ai/routing` | Owner (two-person for material changes) | AI operations | Weights per plan and task type, simulation panel, A-20 | Simulate, activate | routing |
| PA-21 | Quality thresholds and fallback rules | Settings | `/platform/ai/quality` | Owner, PEng | AI operations | Thresholds per task type, fallback chains, retry caps | Edit with approval | routing |
| PA-22 | Provider benchmarks | Report | `/platform/ai/benchmarks` | Owner, PEng | AI operations | Metrics by provider, model, task type, language | Compare, propose change | benchmarks |
| PA-23 | Generation jobs and failed jobs | Pipeline | `/platform/ai/jobs` | Owner, PEng, PSup | AI operations | Job list, attempts, failures, execution logs (redacted) | Inspect, retry where allowed | jobs |
| PA-24 | Customer production limits | Ledger | `/platform/ai/limits` | Owner, PFin | AI operations | Limits per customer, series, episode, job | Edit with approval | limits |
| PA-25 | Asset storage usage | Report | `/platform/ai/storage` | Owner, PFin, PEng | AI operations | Storage by tenant, growth, quotas, lifecycle | Set quota | storage |
| PA-26 | Agent Directory | Ledger | `/platform/agents` | Owner, PEng, PSec | AI operations | Agent registry with group, version, status, address | Open agent | agents |
| PA-27 | Agent detail and manifest | Settings | `/platform/agents/:id` | Owner, PEng, PSec | AI operations | Identity, permission manifest, send modes, limits, evaluation results | Pause, change autonomy (approval) | agents |
| PA-28 | Department management | Settings | `/platform/departments` | Owner, PEng | AI operations | Team leaders, specialists, capacity, policies | Assign leader | agents |
| PA-29 | Live Task Monitor | Live activity | `/platform/tasks` | Owner, PEng | AI operations | Running, waiting and blocked tasks | Pause, cancel, retry where allowed | tasks |
| PA-30 | Agent Replay | Live activity | `/platform/tasks/:id/replay` | Owner, PEng, PSec | AI operations | Chronological trace, redacted tool I/O | Inspect step | execution records |
| PA-31 | Dependency Graph | Canvas | `/platform/tasks/graph` | Owner, PEng | AI operations | A-16 graph with table alternative | Find blocker | tasks |
| PA-32 | Evidence-Based Progress | Report | `/platform/progress` | Owner, PEng | Engineering | Verified milestones versus estimates, unmet gates | Inspect evidence | plan state, evidence |
| PA-33 | Leads and pipeline (EPISODE sales) | Pipeline | `/platform/sales` | Owner, PSup (sales capability) | Growth | EPISODE's own leads, demos, trials | Advance stage, create quote | leads |
| PA-34 | Quotes and proposals | Pipeline | `/platform/sales/quotes` | Owner, PFin | Growth | Quote drafts, approvals within price book | Approve, send | quotes |
| PA-35 | Invoices and collections | Ledger | `/platform/sales/invoices` | Owner, PFin | Growth | Issued documents, reminders, credit notes | Approve, send | invoices |
| PA-36 | EPISODE marketing | Report | `/platform/marketing` | Owner | Growth | Acquisition performance, CAC, campaigns for EPISODE itself | Filter | marketing |
| PA-37 | Support inbox | Pipeline | `/platform/support` | Owner, PSup | Support | Shared inbox, tickets, agent drafts for approval | Reply, take over, assign | tickets, mail |
| PA-38 | Mail Center | Live activity | `/platform/support/mail` | Owner, PSup, PSec | Support | Deliverability, bounces, DMARC summaries, quarantine, kill switch | Pause agent mail, release quarantined | mail |
| PA-39 | Privacy requests | Pipeline | `/platform/support/privacy` | Owner, PSec | Support | Access and deletion requests with verification | Verify, approve deletion | privacy |
| PA-40 | Product usage | Report | `/platform/product/usage` | Owner | Product | Feature adoption, usage by plan | Filter | analytics |
| PA-41 | Customer health and churn | Report | `/platform/product/health` | Owner, PSup | Product | Health indicators, churn signals, segments | Open customer | customer intelligence |
| PA-42 | Feedback and opportunities | Pipeline | `/platform/product/feedback` | Owner | Product | Feedback classification, product opportunities | Convert to backlog | feedback |
| PA-43 | Development Center | Pipeline | `/platform/engineering` | Owner, PEng | Engineering | Tasks, branches, builds, evidence | Assign, inspect | tasks, repo |
| PA-44 | Independent QA Center | Pipeline | `/platform/engineering/qa` | Owner, PEng, PSec | Engineering | Test plans, runs, defects (no source access view) | Create plan, run suite | tests |
| PA-45 | Test Results | Report | `/platform/engineering/tests` | Owner, PEng | Engineering | Runs, logs, artifacts, flaky tests | Inspect run | tests |
| PA-46 | Code Review Center | Pipeline | `/platform/engineering/review` | Owner, PEng | Engineering | Diffs, comments, change requests | Review, request changes | reviews |
| PA-47 | Architecture Decisions | Ledger | `/platform/engineering/adr` | Owner, PEng | Engineering | ADR registry with status and approvals | Propose, approve | ADRs |
| PA-48 | GitHub Integration | Settings | `/platform/engineering/github` | Owner, PEng | Engineering | Repository and webhook status, sync health | Re-authorize | integrations |
| PA-49 | Pull Request Monitor | Pipeline | `/platform/engineering/prs` | Owner, PEng | Engineering | PRs, checks, reviews, linked tasks | Request review | repo |
| PA-50 | Infrastructure Health | Live activity | `/platform/infra/health` | Owner, PEng | Engineering | A-17 service health, SLOs, capacity, alerts | Acknowledge | infra |
| PA-51 | Release Management | Pipeline | `/platform/infra/releases` | Owner, PEng, PSec | Engineering | Release gates, approvals, deploy and rollback state | Approve, deploy, roll back | releases |
| PA-52 | Environments and deployments | Ledger | `/platform/infra/environments` | Owner, PEng | Engineering | DEV, STAGING, PROD digests, drift | Promote with approval | deployments |
| PA-53 | Security and Risk Center | Pipeline | `/platform/governance/security` | Owner, PSec | Governance | Findings, risk decisions, exceptions with expiry | Triage, accept risk (approval) | findings |
| PA-54 | Red Team Center | Pipeline | `/platform/governance/red-team` | Owner, PSec | Governance | A-22 findings by gate, rounds used, exceptions | Assign, escalate | findings |
| PA-55 | Assurance Center | Report | `/platform/governance/assurance` | Owner, PSec | Governance | Coverage map, evidence age, blind spots | Open evidence | assurance |
| PA-56 | Activity and audit logs | Ledger | `/platform/governance/audit` | Owner, PSec | Governance | Immutable log with filters | Search, export (permission) | audit |
| PA-57 | Bugs and incidents | Pipeline | `/platform/governance/incidents` | Owner, PEng, PSec | Governance | Defects and incidents with severity and owner | Assign, resolve | incidents |
| PA-58 | Staff and roles | Settings | `/platform/system/staff` | Owner | System | Staff list, capability bundles, joiner, mover and leaver flows | Invite, change role (two-person), revoke | staff |
| PA-59 | Platform settings | Settings | `/platform/system/settings` | Owner | System | Provider credentials (write-only), policies, price book, authority limits | Edit with approval | config |
| PA-60 | Domain and mail settings | Settings | `/platform/system/mail` | Owner | System | Domains, DMARC status, send modes, agent addresses | Edit with approval | mail config |
| PA-61 | Staff Guide runbooks | Overlay panel | `/platform/system/runbooks` | PAny | System | Runbook articles and guided procedures | Open procedure | guide |

### 6.3 Agency Workspace screens (`AG`)

| ID | Screen | Archetype | Route | Roles | Nav | Main content and components | Primary actions | Data |
|---|---|---|---|---|---|---|---|---|
| AG-01 | Executive Dashboard | Overview | `/agency/overview` | AdmA, Str, FinA (scoped) | Home | KPI cards (section 7.2), approvals, calendar preview, team activity | Create campaign, resume work | campaigns, approvals, credits |
| AG-02 | Clients and brands | Pipeline | `/agency/clients` | AdmA, Str | Clients | Client list with status, brands, open work | Add client, open client | clients |
| AG-03 | Client detail | Overview | `/agency/clients/:id` | AdmA, Str | Clients | Brand summary, grants, service scope, projects, client users | Invite client user, edit scope | clients, grants |
| AG-04 | Briefs queue | Pipeline | `/agency/briefs` | AdmA, Str | Clients | Incoming and drafted briefs with status | Review, convert to campaign | briefs |
| AG-05 | Brief detail | Settings | `/agency/briefs/:id` | AdmA, Str | Clients | Brief content, clarifications, attachments | Request clarification, convert | briefs |
| AG-06 | Brand Brain | Settings | `/agency/brand/:id` | AdmA, Str | Strategy | Brand facts, rules, references, provenance labels, versions | Add fact, approve profile | brand |
| AG-07 | Brand Style Pack and language voice | Settings | `/agency/brand/:id/style` | AdmA, Str | Strategy | Palette, typography, motion principles, per-language voice and glossary | Edit, approve | brand |
| AG-08 | Campaign list | Pipeline | `/agency/campaigns` | AdmA, Str, Crt, Rev | Strategy | A-10 cards or table, filters, saved views | Create, duplicate, archive | campaigns |
| AG-09 | Campaign workspace | Overview | `/agency/campaigns/:id` | AdmA, Str, Crt, Rev | Strategy | Brief, strategy, assets, performance tabs, budget, status | Edit brief, assign work | campaigns |
| AG-10 | Series list | Gallery | `/agency/series` | AdmA, Str, Crt | Creative | Series cards, status | Create series | series |
| AG-11 | Series detail | Overview | `/agency/series/:id` | AdmA, Str, Crt | Creative | Episodes, characters, visual style, references | Add episode, edit style | series |
| AG-12 | Episode workspace | Studio | `/agency/episodes/:id` | AdmA, Str, Crt, Rev | Creative | Script, storyboard (A-08), scenes, references (A-19), versions | Generate, request review | episodes |
| AG-13 | AI Creative Studio project | Studio | `/agency/studio/:id` | AdmA, Str, Crt | Creative | 19-stage workspace (section 8) | Generate, advance stage | studio |
| AG-14 | Generation history and versions | Gallery | `/agency/studio/:id/history` | AdmA, Str, Crt | Creative | Attempts, versions, costs, results compare | Restore, compare | jobs, versions |
| AG-15 | Review and compare | Review | `/agency/review/:id` | AdmA, Str, Rev | Work | Versions side by side, comments, decision bar (A-11) | Approve, request changes | reviews |
| AG-16 | Asset Library | Gallery | `/agency/assets` | AdmA, Str, Crt, Col (scoped) | Creative | A-06, A-07, filters, search, usage | Upload, tag, archive | assets |
| AG-17 | Asset upload | Guided flow | `/agency/assets/upload` | AdmA, Str, Crt | Creative | C-30 uploader, metadata, rights confirmation, analysis review | Upload, confirm rights | assets |
| AG-18 | Asset detail | Overview | `/agency/assets/:id` | AdmA, Str, Crt | Creative | Preview, versions, relationships, usage, rights, AI suggestions to verify | Replace, associate, archive | assets |
| AG-19 | Character profiles | Gallery | `/agency/characters` | AdmA, Str, Crt | Creative | Profiles with references and series | Create profile | characters |
| AG-20 | Character profile detail | Studio | `/agency/characters/:id` | AdmA, Str, Crt | Creative | References, outfits, version history, consistency scores | Add reference, new version | characters |
| AG-21 | Workflow builder | Canvas | `/agency/workflows/:id` | AdmA, Str | Work | A-12 with list alternative, validation, versions | Save, publish version | workflows |
| AG-22 | Workflow templates | Gallery | `/agency/workflows` | AdmA, Str | Work | Template gallery and instances | Instantiate | workflows |
| AG-23 | Approvals queue | Pipeline | `/agency/approvals` | AdmA, Str, Rev | Work | Pending decisions with version and deadline | Open review | approvals |
| AG-24 | Content calendar | Schedule | `/agency/calendar` | AdmA, Str, Crt | Work | A-13, channel lanes, collisions | Schedule, move | calendar |
| AG-25 | Publishing Center | Pipeline | `/agency/publishing` | AdmA, Str | Work | Channel status, previews, platform validation, history | Publish, retry | publishing |
| AG-26 | Channel connections | Settings | `/agency/publishing/channels` | AdmA | Work | OAuth connections, health, scopes | Connect, re-authorize | integrations |
| AG-27 | Analytics | Report | `/agency/analytics` | AdmA, Str | Insight | A-15 charts, comparisons, freshness | Filter, export | analytics |
| AG-28 | Reports and exports | Report | `/agency/analytics/reports` | AdmA, Str | Insight | Report templates, schedules, client delivery | Generate, share | reports |
| AG-29 | Customer Intelligence (organization insights) | Report | `/agency/insights` | AdmA | Insight | Organization profile, usage insights, consent management | Correct, manage consent | customer intelligence |
| AG-30 | Financial Intelligence (agency) | Report | `/agency/finance` | AdmA, FinA | Insight | Budgets, generation and delivery costs, margin (never shown to clients) | Set budget | finance |
| AG-31 | Team management | Settings | `/agency/team` | AdmA | People | Members, roles, studios, invitations | Invite, change role | members |
| AG-32 | Collaborators | Settings | `/agency/team/collaborators` | AdmA | People | External collaborators with scope and expiry | Invite, revoke | grants |
| AG-33 | Scope and change requests | Pipeline | `/agency/scope` | AdmA, Str | People | Agreed deliverables, out-of-scope requests, estimates | Approve change | scope |
| AG-34 | Billing and credits | Ledger | `/agency/billing` | AdmA, FinA | Account | Plan, invoices, credit wallet, ledger, purchase | Buy credits | billing |
| AG-35 | Budgets and spending limits | Settings | `/agency/billing/limits` | AdmA, FinA | Account | Limits per client, series, episode, job, with modes | Edit limits | limits |
| AG-36 | Organization settings | Settings | `/agency/settings` | AdmA | Account | Organization profile, locales of content, notifications, retention | Save | settings |
| AG-37 | Integrations | Settings | `/agency/settings/integrations` | AdmA | Account | Connected services, API keys (write-only display) | Connect, revoke | integrations |
| AG-38 | Cost estimate and approval | Dialog (A-18) | in context | Roles with spend capability | Contextual | Estimate range, balance, policy, approve or adjust | Approve, reduce scope | estimator |

### 6.4 Client Workspace screens (`CL`)

| ID | Screen | Archetype | Route | Roles | Nav | Main content and components | Primary actions | Data |
|---|---|---|---|---|---|---|---|---|
| CL-01 | Client Dashboard | Overview (expressive) | `/client/overview` | CliO, CliA, CliV | Home | Section 7.3 cards, notifications | Open review | shared work only |
| CL-02 | Brand Overview | Overview | `/client/brand` | CliO, CliA, CliV | Home | Brand summary, approved guidelines | View | brand (shared) |
| CL-03 | Brand Assets | Gallery | `/client/assets` | CliO, CliA, CliV | Brand | Shared assets, downloads where allowed | Download, view | assets (shared) |
| CL-04 | Campaign Overview | Pipeline | `/client/campaigns` | CliO, CliA, CliV | Campaigns | Campaign cards with status and next milestones | Open campaign | campaigns (shared) |
| CL-05 | Campaign detail | Overview | `/client/campaigns/:id` | CliO, CliA, CliV | Campaigns | Goals, timeline, content, results | Open item | campaigns (shared) |
| CL-06 | Content Review queue | Pipeline | `/client/review` | CliO, CliA | Review | Items awaiting review with deadlines | Open item | reviews |
| CL-07 | Content Review | Review (expressive) | `/client/review/:id` | CliO, CliA | Review | Video and image preview, versions, comments, decision bar | Approve, request changes | reviews |
| CL-08 | Approvals history | Ledger | `/client/approvals` | CliO, CliA, CliV | Review | Decisions with version and time | View | approvals |
| CL-09 | Feedback and comments | Pipeline | `/client/feedback` | CliO, CliA | Review | Comment threads across items | Reply | comments |
| CL-10 | Content calendar | Schedule | `/client/calendar` | CliO, CliA, CliV | Plan | Read-mostly calendar, approvals | Approve date | calendar (shared) |
| CL-11 | Publishing status | Pipeline | `/client/publishing` | CliO, CliA, CliV | Plan | Scheduled, published, failed (plain language) | View | publishing (shared) |
| CL-12 | Campaign performance | Report (expressive) | `/client/results` | CliO, CliA, CliV | Campaigns | Client-visible metrics with definitions and freshness | Filter, download | analytics (shared) |
| CL-13 | Requests and communication | Pipeline | `/client/requests` | CliO, CliA | Work with the agency | Requests, messages with the agency | New request, reply | requests |
| CL-14 | Brief submission | Guided flow | `/client/briefs/new` | CliO | Work with the agency | Brief intake form with attachments | Submit | briefs |
| CL-15 | Reports and documents | Gallery | `/client/documents` | CliO, CliA, CliV | Work with the agency | Delivered reports, documents | Download | reports (shared) |
| CL-16 | Client settings | Settings | `/client/settings` | CliO | Account | Profile, notifications, users the agency has granted | Save | settings |

### 6.5 Direct Brand Workspace screens (`DB`)

| ID | Screen | Archetype | Route | Roles | Nav | Main content and components | Primary actions | Data |
|---|---|---|---|---|---|---|---|---|
| DB-01 | Home | Overview (expressive) | `/brand/home` | BrO, BrE, BrA, BrV | Home | Next steps, active campaigns, pending approvals, credits | Start campaign | campaigns, credits |
| DB-02 | Guided first campaign | Guided flow | `/brand/start` | BrO, BrE | Home | Website or document import for Brand Brain, template choice, estimate | Continue, generate | onboarding, estimator |
| DB-03 | Brand Brain (simple) | Settings | `/brand/brand` | BrO, BrE | Campaigns | Brand facts with verified versus suggested labels | Verify, edit | brand |
| DB-04 | Campaigns | Pipeline | `/brand/campaigns` | BrO, BrE, BrA, BrV | Campaigns | Campaign cards and detail | Create, open | campaigns |
| DB-05 | Studio | Studio | `/brand/studio/:id` | BrO, BrE | Studio | Same A-01 to A-08 components in simplified stage set | Generate | studio |
| DB-06 | Assets | Gallery | `/brand/assets` | BrO, BrE, BrV | Assets | Library, upload, character and reference basics | Upload | assets |
| DB-07 | Review and approve | Review | `/brand/review/:id` | BrO, BrA | Review and publish | Preview, comments, decision | Approve | reviews |
| DB-08 | Calendar and publishing | Schedule | `/brand/publish` | BrO, BrE | Review and publish | Calendar, connected channels, status | Schedule, publish | calendar, publishing |
| DB-09 | Results | Report | `/brand/results` | BrO, BrE, BrV | Results | Simplified performance report | Filter | analytics |
| DB-10 | Billing and credits | Ledger | `/brand/billing` | BrO | Account | Plan, credits, invoices, limits | Buy credits | billing |
| DB-11 | Team and collaborators | Settings | `/brand/team` | BrO | Account | Members and freelancers with simple roles | Invite | members |
| DB-12 | Settings | Settings | `/brand/settings` | BrO | Account | Profile, content language defaults, notifications | Save | settings |

---

## 7. Dashboards

Every figure shows its **definition, source and last-updated time** on focus or tap. Actual values, forecasts and estimates are visually and textually distinct (2.5). No dashboard shows data the viewer's capabilities do not allow; unauthorized tiles are absent, not blurred.

### 7.1 Platform Admin dashboard (PA-01)

Layout: KPI band, two charts, operational cards, activity feed.

| Block | Content | Notes |
|---|---|---|
| Recurring revenue | MRR, ARR, new, expansion, contraction | Actual only; forecast shown as dashed with label |
| Customers | Active customers, new customers, churn | Cohort drill-through |
| Margin | Gross margin, AI spend, GCP spend | Allocated costs labeled "allocated" |
| Acquisition | CAC, customer acquisition performance | Marked "estimate" when attribution is incomplete |
| Credits | Credit consumption versus credit revenue | Links to PA-11 |
| Provider performance | Success rate, cost per usable unit, latency by provider | Links to PA-22 |
| Infrastructure health | Service status, SLO burn | Unknown shows as unknown |
| Security alerts | Open findings by severity, expiring exceptions | Links to PA-53 and PA-54 |
| Agent activity | Running, blocked, waiting for approval | Links to PA-29 |
| Product usage | Feature adoption by plan | Links to PA-40 |
| Pending owner approvals | Overruns, refunds, exceptions, releases | The primary call to action |

Financial blocks are visible only to Owner and PFin; engineering blocks only to relevant roles.

### 7.2 Agency dashboard (AG-01)

Active clients, active campaigns, content in production, pending approvals, scheduled content, team activity, campaign performance, remaining credits, and production costs where the viewer is authorized. Agency margins and supplier rates appear only to `FinA` and `AdmA` and never in any client-facing screen.

### 7.3 Client dashboard (CL-01)

Active campaigns, recent content, pending approvals, upcoming publications, campaign results and important notifications. No agency or platform financial information, internal notes or AI infrastructure details appear.

---

## 8. AI Creative Studio: detailed UX

The Studio is the heart of EPISODE (archetype Studio, expressive tier). The experience must be powerful but never overwhelming: at every moment the user sees **what EPISODE is doing, what the next step is, what the next generation may cost, and whether human approval is required.**

### 8.1 Stages

Stages are shown on a stage rail (start side on desktop; a selector at the top on mobile). Each stage has a status (not started, in progress, needs attention, awaiting approval, complete) shown as icon plus text.

| # | Stage | What the user does | Agent involvement | Gate |
|---|---|---|---|---|
| 1 | Brief input | Enter brief in any language, attach references | Brief understanding | None |
| 2 | Brand selection | Choose brand and style pack | Brand Brain retrieval | Style pack approved |
| 3 | Audience and market context | Confirm audience, markets, content languages | Audience Research | Confirm assumptions |
| 4 | Campaign strategy | Review and edit strategy | Campaign Strategy | Approval if configured |
| 5 | Concept generation | Compare concepts, choose | Creative Concept | None |
| 6 | Series creation | Define series, style, characters | Series Development | None |
| 7 | Episode planning | Outline episodes | Episode Development | None |
| 8 | Script generation | Edit scripts per language | Scriptwriting, Localization | Review |
| 9 | Storyboard | Arrange and edit frames, assign references | Storyboard | Review |
| 10 | Character and visual identity | Manage profiles and references | Character Design | Profile approval |
| 11 | Image generation | Generate and select images | Image Generation | Cost approval above limit |
| 12 | Video generation | Generate scenes | Video Generation, Production router | Cost approval above limit |
| 13 | Voice and audio | Voice, music, sound | Voice, Audio | Consent for likeness or cloned voice |
| 14 | Editing and rendering | Edit on the timeline, render | Editing, Rendering, Motion Design | None |
| 15 | Localization | Produce language and market variants | Localization | Per-language review policy |
| 16 | Preview | Watch the assembled result | None | None |
| 17 | Revision | Request and apply changes | Relevant agents | None |
| 18 | Approval | Decide on a specific version | None (human) | Required |
| 19 | Export and publishing | Export or hand over to Publishing | Publishing (separate gates) | Publish approval |

Navigation: the user may move between stages freely; later stages show prerequisites instead of being hidden. Changing an earlier stage marks dependent later outputs as "outdated" and offers regeneration with a fresh estimate; it never silently regenerates. State (inputs, versions, approvals) is saved continuously, and the Studio resumes at the last stage.

### 8.2 Standing elements

| Element | Behavior |
|---|---|
| Stage header | Stage name, status, what is next, who must approve (if anyone) |
| Cost and credits (A-01, A-04, A-18) | A live estimate (low, expected, high) before any generation, balance after reservations, and an approval requirement when a limit applies; actual consumption appears afterward and is reconciled with the estimate |
| Agent activity (A-02, A-03) | Which agents are working, on what, and their state; collapsible so it never dominates the canvas |
| Job rail (C-17) | Every generation job with status, queue position, elapsed time, and cancel; no invented percentages |
| Generation history and versions | Every attempt with parameters, provider-neutral summary, cost, result and reason for failure; compare any two versions; restore |
| Retry and regeneration | Offered with the estimated cost; capped; shows what changes (provider, parameters); cooperative cancel never claims cancelled until confirmed |
| Failed generation | Plain-language reason, what was charged or released, alternatives (adjust references, change parameters, try another route), and the option to ask a person |
| Reference handling (A-19) | Required, optional, style, character, environment and scene-specific references with visible priority; notice when optional references are dropped; required references block rather than drop |
| Preview and comparison | Side-by-side or overlay compare, synchronized playback, frame stepping |
| Approval | Decision bound to a version; comments; shows who must approve |
| Assets | Picker dialog with search, filters, roles; drag from library to scene |
| Editing controls | Timeline basics per blueprint 29.8: trim, split, reorder, captions, text overlays, audio levels, brand template, aspect ratios, language variants |

### 8.3 Layout

-   **Desktop and laptop:** stage rail, central canvas, parameter and cost panel, job rail along the bottom. The agent activity drawer opens over the job rail.
-   **Tablet:** the stage rail collapses to icons; the parameter panel becomes a drawer; the canvas keeps priority.
-   **Mobile:** the Studio supports **review, approval, simple edits and monitoring** well. Heavy authoring stages (storyboard arrangement, timeline editing, character profile editing) are desktop-first; on mobile they show a clear message and offer the nearest supported action (view, comment, approve, continue later) rather than a degraded editor. Parameters open in a bottom sheet with the cost estimate always visible above the Generate button.

### 8.4 Direct Brand and Client variants

Direct brands see a simplified stage set (brief, brand, concept, script, scenes, generate, review, publish) with the same components. Clients never see the Studio; they see the Review screen and results (CL-07, CL-12).

---

## 9. Responsive design

Layouts are redesigned per breakpoint, not shrunk. Components adapt through container queries; screens adapt through their archetype template (5.2).

| Aspect | Desktop (1440+) | Laptop (1024 to 1439) | Tablet (640 to 1023) | Mobile (below 640) |
|---|---|---|---|---|
| Sidebar and navigation | Expanded sidebar 264 | Expanded, collapsible | Collapsed rail 72, opens as overlay | Bottom bar with up to five primary items plus a "More" drawer; sidebar content moves into the drawer |
| Top bar | Full | Full | Search and switcher compact | Organization switcher and menu only; search opens a full-width sheet |
| Dashboards | Multi-column KPI band and chart pairs | Same, narrower | Two columns | One column; KPI tiles two per row; charts simplified with a data table toggle |
| Tables | Full columns, sticky header, column chooser | Full, horizontal scroll for extra columns | Priority columns, rest in row detail | **Transformed to record cards** with the same actions and sort and filter controls in a sheet; never horizontal scrolling for primary data |
| Cards and galleries | 3 to 5 columns | 3 to 4 | 2 to 3 | 1 to 2, with large touch targets |
| Forms | Two-column groups where helpful | Same | Single column | Single column, sticky save bar, 16 px inputs |
| Modals and drawers | Centered modal, side drawer | Same | Modal and drawer | **Full-screen sheets** or bottom sheets; focus trap and Escape or back gesture close |
| Creative Studio | Full layout (8.3) | Parameter panel narrower | Drawer for parameters | Review, approve, monitor and simple edits; heavy authoring is desktop-first with an explicit message |
| Video and image preview | Large canvas with controls | Same | Full-width canvas | Full-width, controls in a bottom area, tap to play, pinch to zoom, captions toggle, orientation-aware |
| Approvals and review | Side-by-side versions | Same | Stacked versions with toggle | Stacked with swipe between versions; sticky decision bar |
| Calendar | Month and week | Month and week | Week and list | List by default, with a month overview sheet |
| Workflow canvas | Full editing | Full editing | View and light edits | View-only compact mode and list alternative |

Touch: minimum 44 by 44 px targets with at least 8 px spacing; no hover-only functions; gestures (swipe, long-press, pinch) always have a visible alternative; scroll areas never trap focus or gestures. Orientation changes preserve state. Performance budgets are measured on a reference mid-range phone (blueprint Part 25.8, 30.5).

---

## 10. Language, direction and localization readiness

### 10.1 Policy

The interface language is **English and fixed** (decision D-LANG). There is no language switcher and no per-user interface language. The architecture is nevertheless **localization-ready**, so that adding interface languages later is a configuration and translation task and not a refactor, and so that multilingual content works from the first release.

### 10.2 What is multilingual

-   **Input:** briefs, ideas, comments and documents in any language, preserved unchanged.
-   **Content:** each brand, campaign, series, episode and asset carries a `content_language`; deliverables carry a `deliverable_language`; content is adapted per market (blueprint 29.5).
-   **Rendering:** content surfaces render left-to-right, right-to-left and mixed-direction text correctly. Direction is set **per content container** (`dir` and logical CSS properties); the surrounding interface keeps its fixed layout. User-generated text is bidi-isolated so it cannot reorder interface text.
-   **Fonts:** content containers choose the script font stack (Hebrew, Arabic and others) with metrics-compatible fallbacks; the font-coverage check from 29.7 applies.
-   **Formatting:** dates, numbers, currencies, units and plurals inside content and customer deliverables use the content's or deliverable's locale through the platform `Intl` services; interface values use the interface locale with explicit units and currency codes.

### 10.3 Localization-ready architecture

-   No hardcoded interface text: every string lives in the central catalog with a stable key and an English value, context notes and placeholders; no string concatenation that builds sentences; plural and gender handled by message format rules.
-   Components use logical properties (`margin-inline-start`, `inset-inline-end`) and direction-aware icons; layouts tolerate strings 40 percent longer; truncation is never used for status words.
-   A pseudo-localization build (expanded and accented strings, plus a mirrored layout test harness) runs in visual QA so that overflow and hard-coded text are caught even though only English ships.
-   Mirroring rules for content containers: directional icons and progress flip; media, logos, numerals and real-object icons do not.

### 10.4 Reversal path

If the owner decides to ship interface languages (open decision E-1), the work is: translate the catalog, add a language setting, enable the mirrored layout for the whole shell, and extend visual regression to the new locales. No component changes are expected. This path is recorded here so that choosing it later is cheap.

---

## 11. Accessibility (WCAG 2.2 AA)

| Area | Requirement |
|---|---|
| Keyboard | Every function operable by keyboard; logical order; no traps; visible focus (2.10); skip links to main content and navigation; shortcuts never conflict with assistive technology and can be disabled |
| Focus management | Focus moves to the new context on route change, dialog open and error summary; returns on close; focus not obscured by sticky headers |
| Contrast and color | Section 2.4; non-text contrast 3:1 for controls, focus and chart marks; no color-only meaning |
| Screen readers | Landmarks, one `h1`, logical headings, names for all controls, live regions for status, jobs and toasts (rate-limited), tables with proper semantics |
| Forms | Visible labels, instructions before fields, `autocomplete`, errors identified in text, linked and summarized; no placeholder-only labels; redundant entry avoided; accessible authentication (no cognitive-test-only login; paste and password managers allowed) |
| Charts and media | Text alternative and data table for every chart; captions and transcripts for video where provided; audio descriptions where the content requires; no autoplay audio; pausable motion over 5 seconds |
| Alternative text | Images carry alt text from asset metadata; decorative images are marked decorative; AI-suggested alt text is flagged for verification |
| Reduced motion | `prefers-reduced-motion` and an in-app setting remove non-essential motion (Part 30.5) |
| Dialogs | Dialog semantics, focus trap, Escape, inert background |
| Validation | Clear, specific messages that say how to fix the problem; no time limits without warning and extension |
| Targets and zoom | 24 by 24 px minimum target (44 on touch); content reflows at 400 percent width zoom and text spacing overrides |
| Language of parts | Content containers set `lang` for their content language |
| Dragging | Every drag operation has a pointer-free alternative |
| Consistent help | Help entry (Guide) in a consistent place on every screen |

Testing is part of QA (section 13): automated checks on every screen and state in CI, manual keyboard and screen-reader passes on critical flows each release, and an annual external accessibility audit. Accessibility conformance is stated with scope and known exceptions, never as "fully compliant" without evidence.

---

## 12. Frontend architecture and implementation rules

The final technical choices follow the existing project stack and the framework decision recorded in Phase 0 (EP-0006). No new framework or dependency is added without an ADR that justifies it. The rules below are stack-neutral.

### 12.1 Layers

`tokens` → `primitives` (unstyled accessible building blocks) → `components` (styled with tokens) → `patterns` (forms, jobs, approvals, empty and error states) → `templates` (one per archetype) → `screens` → `environments` (shells, navigation, route guards). Dependencies point only downward. A lower layer never imports from a higher one; a screen never imports another environment's screens.

### 12.2 Token architecture

One source file generates web CSS variables, TypeScript types and mobile, email and report tokens (blueprint 30.1). Themes override semantic tokens only. Raw values in feature code fail the lint rule. A token change produces a visual regression diff report.

### 12.3 Shared layout, templates and routes

-   One shell per environment (`PA`, `AG`, `CL`, `DB`) built from shared sidebar, top bar and page header components, each with its own navigation definition.
-   One page template per archetype (5.2) providing slots, states and responsive behavior; screens fill slots and do not reimplement layout.
-   Routes live in environment namespaces (section 0.2). Each namespace has its own guard, layout and error boundary. Lazy loading by namespace. Route definitions and the Screen Registry are generated from one source so they cannot diverge.

### 12.4 Permissions in the UI

The permission layer exposes capabilities; components render hidden, disabled-with-reason or denied states from capabilities. The UI never infers permissions from role names. Shared components accept no data the viewer may not see; unauthorized content is absent from payloads, not merely hidden. Environment boundaries are enforced in the router, the data client and the server. No shared state store spans environments.

### 12.5 State, data and forms

-   Server state is cached through a data-fetching layer with typed clients generated from the API contract; local UI state stays local; URL state holds filters, sort, tab and selection so views are shareable and restorable.
-   Mutations are idempotent where they spend credits or send messages; optimistic updates only for safe, reversible actions; conflicts use version checks and show a conflict dialog.
-   Forms share validation schemas with the API; field-level and summary errors; unsaved-change guards; server validation is authoritative.
-   Long operations are jobs with visible status, never blocking requests.

### 12.6 Errors, loading and telemetry

Error boundaries per namespace and per region; normalized error model with a user message, a reference ID and a recovery action; skeletons for known layouts; retry with backoff for safe reads; no raw stack traces; client telemetry is minimal, redacted and tenant-scoped.

### 12.7 Theme and localization management

Theme stored per user (dark, light, system) and applied through a root attribute with no flash; the platform default is dark. Localization follows section 10: central catalog, `Intl` formatting, content-direction containers, pseudo-locale build.

### 12.8 Documents in the repository

`docs/frontend/` files named in blueprint 25.12 (`FRONTEND_ARCHITECTURE.md`, `DESIGN_SYSTEM.md`, `COMPONENT_LIBRARY.md`, `ROUTE_AND_PAGE_SPEC.md`, `INTERACTION_AND_STATE_MATRIX.md`, `ACCESSIBILITY_AND_CONTENT_LANGUAGE.md`, `FRONTEND_TEST_STRATEGY.md`) are **thin implementation companions that reference this document** and hold only repository-specific facts (actual packages, commands, file paths). They must not restate tokens, components or screens. `docs/frontend/screen-registry.json` and the token source files are generated or validated from this document's tables.

---

## 13. Visual QA and design governance

### 13.1 Checks

| Check | Method | Frequency |
|---|---|---|
| Token compliance | Lint and CI: no raw colors, spacing, durations, easings; token drift between consumers | Every change |
| Component reuse | Inventory check: no near-duplicate components; every screen composes cataloged components | Every change |
| Design consistency | Archetype and registry conformance: layout, header, states match the template | Every screen change |
| Responsive | Screenshot matrix at 360, 390, 768, 1024, 1280, 1440 and 1920 px, portrait and landscape for mobile | Every change to a screen |
| Direction | Content samples in left-to-right, right-to-left and mixed text; pseudo-locale layout test | Every change to a content surface |
| Accessibility | Automated checks on every screen and state; scripted keyboard flows; manual screen-reader pass on critical flows | Every change; each release |
| Visual regression | Pixel or perceptual comparison per archetype, tier and theme (dark and light) with reviewed diffs | Every change |
| Cross-browser | Current and previous major versions of Chrome, Edge, Firefox, Safari, plus iOS Safari and Android Chrome | Every release |
| States | Empty, loading, error, permission-denied, stale and partial-success captured and compared for every screen | Every change |
| Role-based visibility | Each screen and each action tested per role: visible, hidden, disabled-with-reason, refused by the server; cross-environment access refused | Every release |
| Screenshot review | Design/UX reviews annotated screenshots against the registry row and archetype for each new or changed screen | Each screen |
| Performance of motion | Reference-device frame budget, layout-shift limits | Each release |

### 13.2 Visual acceptance criteria per screen

A screen is complete only when **all** of the following hold, with evidence attached to its registry entry:

1.  The layout, header, content sections and primary action match the registry row and archetype template.
2.  All required states render and behave as specified: empty, loading, error, permission-denied, stale, partial success.
3.  It uses only cataloged components and semantic tokens.
4.  It passes the responsive matrix with the specified mobile behavior (not a shrunk desktop layout).
5.  Content in right-to-left and mixed-direction samples renders correctly where the screen shows content; the pseudo-locale layout holds.
6.  Automated and manual accessibility checks pass.
7.  Role-based visibility and server refusal tests pass; no data or control outside the viewer's capabilities appears.
8.  Dark and light themes both meet contrast requirements.
9.  Visual regression baselines are approved by Design/UX.
10.  The Guide article and control identifiers exist (blueprint 32.12).

A screen that renders without errors but misses any item above is **not complete**.

### 13.3 Release gate

Visual QA is a **release gate**: a release cannot be approved while any screen in scope has an unresolved failure of 13.1 or 13.2 without an owner-approved exception with an expiry date. Results are linked to the release record.

### 13.4 Governance

-   A named Design/UX owner approves changes to tokens, components and archetypes. Changes follow a lightweight proposal: need, alternatives, impact on screens, regression results.
-   Breaking token or component changes need an ADR and a migration note; the design system is versioned with a changelog.
-   New screens are added to the registry in the same pull request that builds them. A route without a registry row fails CI.
-   Open design questions are recorded in Appendix E, never invented during implementation.

---

## Appendix A. Component inventory

Generated from sections 3.2 and 3.3. Status of every component: **specified, not built**. Each needs a catalog entry, variants, states and a visual regression baseline before use.

| ID | Component | Layer | Status |
|---|---|---|---|
| C-01 | Application sidebar | component | Specified, not built |
| C-02 | Top navigation | component | Specified, not built |
| C-03 | Breadcrumbs | component | Specified, not built |
| C-04 | Page header | component | Specified, not built |
| C-05 | Button | component | Specified, not built |
| C-06 | Icon button | component | Specified, not built |
| C-07 | Text input | component | Specified, not built |
| C-08 | Text area | component | Specified, not built |
| C-09 | Select and dropdown | component | Specified, not built |
| C-10 | Search | component | Specified, not built |
| C-11 | Filters | component | Specified, not built |
| C-12 | Tabs | component | Specified, not built |
| C-13 | Card | component | Specified, not built |
| C-14 | Data table | component | Specified, not built |
| C-15 | Pagination and virtual list | component | Specified, not built |
| C-16 | Chart | component | Specified, not built |
| C-17 | Progress indicator | component | Specified, not built |
| C-18 | Status badge | component | Specified, not built |
| C-19 | Notification and toast | component | Specified, not built |
| C-20 | Modal dialog | component | Specified, not built |
| C-21 | Drawer | component | Specified, not built |
| C-22 | Tooltip | component | Specified, not built |
| C-23 | Popover | component | Specified, not built |
| C-24 | Empty state | component | Specified, not built |
| C-25 | Loading state | component | Specified, not built |
| C-26 | Error state | component | Specified, not built |
| C-27 | Confirmation dialog | component | Specified, not built |
| C-28 | Form pattern | component | Specified, not built |
| C-29 | Date, time and range pickers | component | Specified, not built |
| C-30 | File uploader | component | Specified, not built |
| A-01 | AI generation panel | pattern or advanced component | Specified, not built |
| A-02 | Agent status card | pattern or advanced component | Specified, not built |
| A-03 | Activity timeline | pattern or advanced component | Specified, not built |
| A-04 | Credit consumption indicator | pattern or advanced component | Specified, not built |
| A-05 | Video preview card | pattern or advanced component | Specified, not built |
| A-06 | Image gallery | pattern or advanced component | Specified, not built |
| A-07 | Asset card and picker | pattern or advanced component | Specified, not built |
| A-08 | Storyboard component | pattern or advanced component | Specified, not built |
| A-09 | Episode card | pattern or advanced component | Specified, not built |
| A-10 | Campaign card | pattern or advanced component | Specified, not built |
| A-11 | Approval component | pattern or advanced component | Specified, not built |
| A-12 | Workflow visualizer and builder | pattern or advanced component | Specified, not built |
| A-13 | Content calendar | pattern or advanced component | Specified, not built |
| A-14 | Financial KPI card | pattern or advanced component | Specified, not built |
| A-15 | Analytics visualization set | pattern or advanced component | Specified, not built |
| A-16 | Agent dependency graph | pattern or advanced component | Specified, not built |
| A-17 | System health indicator | pattern or advanced component | Specified, not built |
| A-18 | Cost estimate and approval dialog | pattern or advanced component | Specified, not built |
| A-19 | Reference selector | pattern or advanced component | Specified, not built |
| A-20 | Routing explanation panel (admin) | pattern or advanced component | Specified, not built |
| A-21 | Guide panel | pattern or advanced component | Specified, not built |
| A-22 | Findings list (Red Team, assurance) | pattern or advanced component | Specified, not built |
