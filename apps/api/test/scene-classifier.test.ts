import { describe, expect, it } from 'vitest';
import { classifyScene, SceneClassifierError } from '../src/scenes/scene-classifier.ts';

const base = {
  sceneType: 'dialogue',
  animationStyle: 'live_action',
  characterCount: 1,
  dialogue: false,
  cameraMovement: 'static',
  actionComplexity: 'low',
  environmentComplexity: 'low',
  referenceCount: 0,
  requiredQuality: 'standard',
  durationSeconds: 5,
} as const;

describe('classifyScene', () => {
  it('produces a profile with the normalized fields and a base generation capability', () => {
    const result = classifyScene({ ...base });

    expect(result.profile).toMatchObject({
      sceneType: 'dialogue',
      animationStyle: 'live_action',
      characterCount: 1,
      dialogue: false,
      lipSync: false,
      cameraMovement: 'static',
      actionComplexity: 'low',
      environmentComplexity: 'low',
      referenceCount: 0,
      requiredQuality: 'standard',
      durationSeconds: 5,
    });
    expect(result.capabilities.mandatory).toEqual(['video_generation']);
    expect(result.capabilities.preferred).toEqual([]);
    expect(result.source).toBe('classifier');
  });

  it('derives mandatory capabilities from dialogue, multiple characters, references and camera movement', () => {
    const result = classifyScene({
      ...base,
      characterCount: 2,
      dialogue: true,
      referenceCount: 3,
      cameraMovement: 'dolly',
    });

    expect(result.profile.lipSync).toBe(true);
    expect(result.capabilities.mandatory).toEqual([
      'video_generation',
      'native_audio',
      'lip_sync',
      'multi_character_consistency',
      'reference_conditioning',
      'camera_control',
    ]);
  });

  it('derives preferred capabilities from high action, environment complexity and long duration', () => {
    const result = classifyScene({
      ...base,
      actionComplexity: 'high',
      environmentComplexity: 'high',
      durationSeconds: 15,
    });

    expect(result.capabilities.preferred).toEqual([
      'high_motion_fidelity',
      'environment_consistency',
      'extended_duration',
    ]);
  });

  it('applies a human override and records which fields were overridden', () => {
    const result = classifyScene({
      ...base,
      dialogue: true,
      override: { dialogue: false, requiredQuality: 'final' },
    });

    expect(result.profile.dialogue).toBe(false);
    expect(result.profile.lipSync).toBe(false);
    expect(result.profile.requiredQuality).toBe('final');
    expect(result.source).toBe('human_override');
    expect(result.overriddenFields).toEqual(['dialogue', 'requiredQuality']);
    expect(result.capabilities.mandatory).not.toContain('native_audio');
  });

  it('rejects unknown fields and out-of-range values', () => {
    expect(() => classifyScene({ ...base, unknownField: 1 } as never)).toThrow(SceneClassifierError);
    expect(() => classifyScene({ ...base, durationSeconds: 0 })).toThrow(SceneClassifierError);
    expect(() => classifyScene({ ...base, characterCount: 1.5 })).toThrow(SceneClassifierError);
    expect(() => classifyScene({ ...base, cameraMovement: 'teleport' } as never)).toThrow(
      SceneClassifierError,
    );
  });

  it('rejects an override that changes a field the classifier does not own', () => {
    expect(() =>
      classifyScene({ ...base, override: { sceneId: 'x' } } as never),
    ).toThrow(SceneClassifierError);
  });
});
