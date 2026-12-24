// Content-type catalogue (EP-0608, guide section 17.2). Each type is declared once with its production path,
// editability and mandatory checks. A type is offered only when its path is verified (17.9) and its feature
// flag is on. Every row starts unverified, because the EP-0009 benchmark that verifies a path has not run.

export type ProductionPath = 'generative' | 'deterministic' | 'hybrid' | 'avatar' | 'provider_audio';
export type Editability = 'yes' | 'partly' | 'script_and_captions' | 'mix_levels';

export interface ContentType {
  id: string;
  label: string;
  productionPath: ProductionPath;
  editableAfterRender: Editability;
  mandatoryChecks: readonly string[];
  // Set to true only with EP-0009 benchmark evidence for this type.
  pathVerified: boolean;
}

export const CONTENT_TYPES: readonly ContentType[] = [
  { id: 'short_form_video', label: 'Short-form video (Reels, TikTok, Shorts)', productionPath: 'hybrid', editableAfterRender: 'yes', mandatoryChecks: ['resolution', 'fps', 'duration', 'safe_zones', 'caption_legibility', 'loudness'], pathVerified: false },
  { id: 'animated_social_post', label: 'Animated social posts and stories', productionPath: 'deterministic', editableAfterRender: 'yes', mandatoryChecks: ['brand_colors', 'font', 'legibility', 'platform_spec'], pathVerified: false },
  { id: 'motion_graphics', label: 'Motion graphics (kinetic text, lower thirds, transitions)', productionPath: 'deterministic', editableAfterRender: 'yes', mandatoryChecks: ['timing', 'contrast', 'rtl_correctness'], pathVerified: false },
  { id: 'animated_logo_sting', label: 'Animated logo and brand stings', productionPath: 'deterministic', editableAfterRender: 'yes', mandatoryChecks: ['logo_integrity', 'clear_space', 'color_accuracy'], pathVerified: false },
  { id: 'product_explainer_2d', label: 'Product and explainer animation (2D)', productionPath: 'hybrid', editableAfterRender: 'partly', mandatoryChecks: ['style_consistency', 'readability', 'pacing'], pathVerified: false },
  { id: 'avatar_presenter', label: 'Avatar presenter video', productionPath: 'avatar', editableAfterRender: 'script_and_captions', mandatoryChecks: ['lip_sync', 'likeness_consent', 'disclosure_label'], pathVerified: false },
  { id: 'series_episode', label: 'Series episodes', productionPath: 'generative', editableAfterRender: 'yes', mandatoryChecks: ['continuity'], pathVerified: false },
  { id: 'ad_banner_carousel', label: 'Animated and static ads (banners, carousels)', productionPath: 'deterministic', editableAfterRender: 'yes', mandatoryChecks: ['platform_size_matrix', 'text_to_image_ratio'], pathVerified: false },
  { id: 'audio', label: 'Audio (voice, music, sound design)', productionPath: 'provider_audio', editableAfterRender: 'mix_levels', mandatoryChecks: ['loudness', 'clipping', 'licensing_metadata'], pathVerified: false },
];

// Rejects a catalogue with a duplicate id, a missing check list, or an empty label, so a bad row fails
// at startup rather than reaching customers.
export function validateCatalogue(types: readonly ContentType[]): void {
  const seen = new Set<string>();
  for (const type of types) {
    if (seen.has(type.id)) throw new Error(`duplicate content type: ${type.id}`);
    seen.add(type.id);
    if (type.label.trim() === '') throw new Error(`content type ${type.id} has no label`);
    if (type.mandatoryChecks.length === 0) throw new Error(`content type ${type.id} has no mandatory checks`);
  }
}

// The types the Creative Studio may offer: verified path and an enabled feature flag.
export function offeredContentTypes(types: readonly ContentType[], enabledFlags: ReadonlySet<string>): ContentType[] {
  return types.filter((type) => type.pathVerified && enabledFlags.has(type.id));
}

export function requireOfferable(types: readonly ContentType[], enabledFlags: ReadonlySet<string>, id: string): ContentType {
  const type = types.find((candidate) => candidate.id === id);
  if (!type) throw new Error(`unknown content type: ${id}`);
  if (!offeredContentTypes([type], enabledFlags).length) throw new Error(`content type not offered: ${id}`);
  return type;
}

validateCatalogue(CONTENT_TYPES);
