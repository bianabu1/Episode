# ADR 0058: Scene classifier (EP-0411, partial)

Status: Accepted (partial, EP-0411)

## Context

EP-0411 requires every scene to carry a classification (scene type, animation style, camera movement, complexity, dialogue, character count, duration, required quality) that is stored with the scene and shown in the routing record. The `scenes` table (`database/migrations/0023_scene_references.sql`) has no classification column, so storage needs a new migration, SQL functions, and scene-store wiring. That is too large for one reviewable step.

## Decision

1. **Pure classifier first.** `apps/api/src/scenes/scene-classifier.ts` exports `classifyScene`, which takes a strict, validated input profile and an optional human override, and returns the profile, the derived capabilities, and a source record. It has no IO and follows the pattern of `reference-resolver.ts`.
2. **Enums chosen for this step.** sceneType: dialogue, action, establishing, transition, product, other. animationStyle: live_action, animated_2d, animated_3d, stylized, mixed. cameraMovement: static, pan, tilt, dolly, handheld, crane, orbit. complexity: low, medium, high. requiredQuality: draft, standard, final. These are proposals and are to be confirmed against `EPISODE_Build_Guide.md` §23.3 before storage ships.
3. **Limits.** characterCount and referenceCount are integers ≥ 0. durationSeconds is an integer in [1, 600].
4. **Derived fields.** `lipSync` is set to `dialogue`. Capabilities:
   - Mandatory: video_generation always; native_audio and lip_sync for dialogue; multi_character_consistency when characterCount ≥ 2; reference_conditioning when referenceCount > 0; camera_control when cameraMovement is not static.
   - Preferred: high_motion_fidelity when actionComplexity is high; environment_consistency when environmentComplexity is high; extended_duration when durationSeconds ≥ 15 (threshold chosen here, to be confirmed).
5. **Overrides.** `override` is a strict partial of the same fields. It cannot set protected keys such as `sceneId`. Any override entry sets `source: human_override` and records `overriddenFields` in key order. An empty override object counts as no override.

## Not built yet (explicit follow-ups)

- Migration `0024` to add the classification columns to `scenes`, with SECURITY DEFINER functions that follow the 0023 conventions (FORCE RLS, token-bound, REVOKE FROM PUBLIC, GRANT to episode_app).
- Scene-store wiring to save and read the classification, with zod validation and tests.
- Linking the classification into the routing record (EP-0413).
- Owner confirmation of the enum sets and thresholds above.
- Override authorization (open design note from security review, below threshold, about 6/10). Any caller of `classifyScene` can drop mandatory capabilities through `override` (for example `dialogue: false`, `cameraMovement: 'static'`, or `referenceCount: 0`). There is no role check and no actor audit beyond `source: human_override`. Before EP-0413 consumes `mandatory`, overrides must be gated by role, must flag any override that removes a mandatory capability, and must record the actor.

## Consequences

- The classifier is deterministic and testable without a database. Storage is deferred, so the classification is not yet persisted or visible to routing.
- Tests run on the in-process PGlite harness. Covered: base classification, mandatory and preferred capabilities, human override, and validation errors (unknown key, duration 0, non-integer characterCount, invalid enum, protected override key).
