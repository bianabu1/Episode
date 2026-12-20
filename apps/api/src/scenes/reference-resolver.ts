// Reference Resolution (EP-0321). Pure function: given a scene's references, decide which ones
// are sent to a generation provider, in what order, and whether the scene can run at all.
// Rules:
// - An unavailable required reference blocks the scene. An unavailable optional one is dropped.
// - Two available references with the same role and slot conflict. A single override wins and
//   the rest are dropped. Otherwise the scene needs a customer choice.
// - Sent references are ordered by tier (required scene-specific, required character,
//   required environment/object, style, optional), then by customer position.
// - If a provider limit is set, optional references are dropped from the end until the list fits.
//   If the required references alone exceed the limit, the scene is blocked.
// `order` is only filled when the status is `ready`.

export const REFERENCE_ROLES = ['character', 'environment', 'object', 'style', 'scene_specific'] as const;
export type ReferenceRole = (typeof REFERENCE_ROLES)[number];

export interface SceneReferenceInput {
  position: number;
  role: ReferenceRole;
  required: boolean;
  override: boolean;
  slot: string;
  available: boolean;
}

export type ResolutionAction = 'send' | 'drop' | 'block' | 'choose';

export interface ReferenceDecision {
  position: number;
  role: ReferenceRole;
  action: ResolutionAction;
  reason: string;
}

export type ResolutionStatus = 'ready' | 'blocked' | 'needs_customer_choice';

export interface ResolutionResult {
  status: ResolutionStatus;
  decisions: ReferenceDecision[];
  order: number[];
}

export function tierOf(ref: Pick<SceneReferenceInput, 'role' | 'required'>): number {
  if (!ref.required) return 5;
  switch (ref.role) {
    case 'scene_specific':
      return 1;
    case 'character':
      return 2;
    case 'environment':
    case 'object':
      return 3;
    case 'style':
      return 4;
  }
}

export function resolveReferences(
  references: readonly SceneReferenceInput[],
  providerMaxReferences: number | null = null,
): ResolutionResult {
  const decisions = new Map<number, ReferenceDecision>();
  const decide = (ref: SceneReferenceInput, action: ResolutionAction, reason: string) => {
    decisions.set(ref.position, { position: ref.position, role: ref.role, action, reason });
  };

  const candidates: SceneReferenceInput[] = [];
  for (const ref of references) {
    if (ref.available) {
      candidates.push(ref);
    } else if (ref.required) {
      decide(ref, 'block', 'required reference is missing, archived, or not clean');
    } else {
      decide(ref, 'drop', 'optional reference is missing, archived, or not clean');
    }
  }

  const groups = new Map<string, SceneReferenceInput[]>();
  for (const ref of candidates) {
    const key = `${ref.role}\u0000${ref.slot}`;
    const group = groups.get(key) ?? [];
    group.push(ref);
    groups.set(key, group);
  }

  const sending: SceneReferenceInput[] = [];
  for (const group of groups.values()) {
    const [only] = group;
    if (group.length === 1 && only) {
      sending.push(only);
      continue;
    }
    const overrides = group.filter((ref) => ref.override);
    const winner = overrides[0];
    if (overrides.length === 1 && winner) {
      sending.push(winner);
      for (const ref of group) {
        if (ref !== winner) decide(ref, 'drop', 'overridden by another reference in the same slot');
      }
    } else {
      for (const ref of group) decide(ref, 'choose', 'conflicts with another reference in the same slot');
    }
  }

  const byPriority = (a: SceneReferenceInput, b: SceneReferenceInput) =>
    tierOf(a) - tierOf(b) || a.position - b.position;
  sending.sort(byPriority);

  if (providerMaxReferences !== null) {
    const requiredCount = sending.filter((ref) => ref.required).length;
    if (requiredCount > providerMaxReferences) {
      for (const ref of sending) {
        if (ref.required) decide(ref, 'block', 'provider cannot accept this many required references');
      }
    } else {
      while (sending.length > providerMaxReferences) {
        const dropped = sending.pop()!;
        decide(dropped, 'drop', 'dropped to fit the provider reference limit');
      }
    }
  }

  for (const ref of sending) {
    if (!decisions.has(ref.position)) decide(ref, 'send', 'sent in priority order');
  }

  const sorted = [...decisions.values()].sort((a, b) => a.position - b.position);
  const hasBlock = sorted.some((d) => d.action === 'block');
  const hasChoice = sorted.some((d) => d.action === 'choose');
  const status: ResolutionStatus = hasBlock ? 'blocked' : hasChoice ? 'needs_customer_choice' : 'ready';
  const order = status === 'ready' ? sending.map((ref) => ref.position) : [];

  return { status, decisions: sorted, order };
}
