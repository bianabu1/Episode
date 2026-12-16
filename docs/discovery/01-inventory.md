# EP-0001 — Source Document Inventory

Status: Phase 0 deliverable. Documentation only.

| # | File | Size (approx.) | Role | Precedence |
|---|------|----------------|------|-----------|
| 1 | `blueprint.md` | ~248 KB, v1.3, Parts 1–39 | Authoritative architecture and governance | 1 (highest) |
| 2 | `EPISODE_Build_Guide.md` | ~143 KB | Phase tasks, conventions, owner-decision table (§16.4) | 2 |
| 3 | `EPISODE — Phase-by-Phase Build Guide for Claude Code.md` | ~99 KB | Second phase guide | Unverified, see gap register |
| 4 | `EPISODE_Master_End_to_End_Claude_Code_Specification.html` | ~186 KB | End-to-end spec; embedded blueprint is outdated | 3 |
| 5 | `EPISODE_Master_Claude_Code_Activation_Prompt.md` | — | Governing procedure and first action | Procedural |
| 6 | `EPISODE_Resume_Prompt.md` | — | Recovery procedure and handoff template | Procedural |
| 7 | `EPISODE_PreDevelopment_Audit_Prompt.md` | — | Audit deliverables (`docs/audit/`, 9 files) | Procedural |
| 8 | `EPISODE_Visual_Identity_and_UI_UX_Design_System.md` | ~95 KB | Design tokens and UI/UX rules (EP-0105/0105a) | Domain |

## Read status

- Fully read: 5, 6, 7; `blueprint.md` Parts 1, 4, 7.1–7.4, 10, 19, 23, 33.5; Build Guide §1–3, §16.
- Read in part: HTML spec §16–17 (open decisions, end-to-end scenarios).
- **Not yet read:** items 3, 4 (other than §16–17), 8, and blueprint Parts 2–3, 5–6, 8–9, 11–18, 20–22, 24–32, 34–39.

Phase 0 cannot be marked complete until the unread items are reviewed. These gaps are recorded in `docs/discovery/04-gap-register.md`.

## Environment snapshot (EP-0008)

| Tool | Status |
|------|--------|
| Node.js | v26.15.0 |
| npm | 11.16.0 |
| Python | 3.11.9 |
| pip | 26.0.1 |
| Docker | 29.3.1 |
| Git | 2.53.0 |
| gcloud | 562.0.0 |
| psql | NOT FOUND |
| redis-cli | NOT FOUND |
| terraform | NOT FOUND |

Ports were not probed. Blueprint example port ranges must not be used blindly (see EP-0108 note in `blueprint.md`).
