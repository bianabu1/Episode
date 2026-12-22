import { z } from 'zod';

// Pure scene classifier (EP-0411). Derives a scene_profile and the mandatory and
// preferred capabilities a routing decision must honour. A human override replaces
// classifier-owned fields; the result records which fields were overridden.

export class SceneClassifierError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SceneClassifierError';
  }
}

const SCENE_TYPES = ['dialogue', 'action', 'establishing', 'transition', 'product', 'other'] as const;
const ANIMATION_STYLES = ['live_action', 'animated_2d', 'animated_3d', 'stylized', 'mixed'] as const;
const CAMERA_MOVEMENTS = ['static', 'pan', 'tilt', 'dolly', 'handheld', 'crane', 'orbit'] as const;
const COMPLEXITY = ['low', 'medium', 'high'] as const;
const QUALITY_LEVELS = ['draft', 'standard', 'final'] as const;

const MAX_DURATION_SECONDS = 600;
const EXTENDED_DURATION_SECONDS = 15;

const classifierFields = {
  sceneType: z.enum(SCENE_TYPES),
  animationStyle: z.enum(ANIMATION_STYLES),
  characterCount: z.number().int().min(0),
  dialogue: z.boolean(),
  cameraMovement: z.enum(CAMERA_MOVEMENTS),
  actionComplexity: z.enum(COMPLEXITY),
  environmentComplexity: z.enum(COMPLEXITY),
  referenceCount: z.number().int().min(0),
  requiredQuality: z.enum(QUALITY_LEVELS),
  durationSeconds: z.number().min(1).max(MAX_DURATION_SECONDS),
} as const;

const inputSchema = z.object({ ...classifierFields, override: z.object(classifierFields).partial().strict().optional() }).strict();

export type SceneClassifierInput = z.input<typeof inputSchema>;
export type SceneProfile = z.infer<z.ZodObject<typeof classifierFields>> & { lipSync: boolean };

export type SceneCapability =
  | 'video_generation'
  | 'native_audio'
  | 'lip_sync'
  | 'multi_character_consistency'
  | 'reference_conditioning'
  | 'camera_control'
  | 'high_motion_fidelity'
  | 'environment_consistency'
  | 'extended_duration';

export interface SceneClassification {
  profile: SceneProfile;
  capabilities: { mandatory: SceneCapability[]; preferred: SceneCapability[] };
  source: 'classifier' | 'human_override';
  overriddenFields?: string[];
}

function deriveProfile(values: z.infer<z.ZodObject<typeof classifierFields>>): SceneProfile {
  return { ...values, lipSync: values.dialogue };
}

function deriveCapabilities(profile: SceneProfile): SceneClassification['capabilities'] {
  const mandatory: SceneCapability[] = ['video_generation'];
  if (profile.dialogue) mandatory.push('native_audio', 'lip_sync');
  if (profile.characterCount >= 2) mandatory.push('multi_character_consistency');
  if (profile.referenceCount > 0) mandatory.push('reference_conditioning');
  if (profile.cameraMovement !== 'static') mandatory.push('camera_control');

  const preferred: SceneCapability[] = [];
  if (profile.actionComplexity === 'high') preferred.push('high_motion_fidelity');
  if (profile.environmentComplexity === 'high') preferred.push('environment_consistency');
  if (profile.durationSeconds >= EXTENDED_DURATION_SECONDS) preferred.push('extended_duration');

  return { mandatory, preferred };
}

export function classifyScene(input: SceneClassifierInput): SceneClassification {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) {
    throw new SceneClassifierError(`Invalid scene input: ${parsed.error.issues.map((i) => i.path.join('.') || 'input').join(', ')}`);
  }

  const { override, ...base } = parsed.data;
  const overrideEntries = Object.entries(override ?? {}).filter(([, value]) => value !== undefined);
  const merged = { ...base, ...Object.fromEntries(overrideEntries) } as z.infer<z.ZodObject<typeof classifierFields>>;
  const profile = deriveProfile(merged);
  const capabilities = deriveCapabilities(profile);

  if (overrideEntries.length === 0) {
    return { profile, capabilities, source: 'classifier' };
  }
  return {
    profile,
    capabilities,
    source: 'human_override',
    overriddenFields: overrideEntries.map(([key]) => key),
  };
}
