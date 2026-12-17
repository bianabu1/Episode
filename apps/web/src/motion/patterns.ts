export interface MotionPattern {
  id: string;
  use: string;
  tokens: string[];
  reducedMotion: string;
  // Milliseconds of motion that run without user input; null when the user triggers it.
  autoStartMs: number | null;
  pausable: boolean;
}

// Durations reference the generated motion tokens in design/tokens/scale.json.
export const MOTION_PATTERNS: readonly MotionPattern[] = [
  {
    id: 'page-enter',
    use: 'Route and drawer changes',
    tokens: ['ep.motion.duration.fast', 'ep.motion.easing.standard'],
    reducedMotion: 'Instant, or a short fade with no movement',
    autoStartMs: null,
    pausable: false,
  },
  {
    id: 'list-reorder',
    use: 'Pipeline, calendar and library lists',
    tokens: ['ep.motion.duration.fast'],
    reducedMotion: 'Instant reposition',
    autoStartMs: null,
    pausable: false,
  },
  {
    id: 'skeleton-to-content',
    use: 'Known layouts only',
    tokens: ['ep.motion.duration.fast'],
    reducedMotion: 'Instant swap',
    autoStartMs: null,
    pausable: false,
  },
  {
    id: 'decision-confirmation',
    use: 'Approval, save and publish',
    tokens: ['ep.motion.duration.base'],
    reducedMotion: 'Static confirmation text and icon',
    autoStartMs: null,
    pausable: false,
  },
  {
    id: 'job-progress',
    use: 'Generation, render, upload',
    tokens: ['ep.motion.duration.slow'],
    reducedMotion:
      'Determinate bar when measurable, otherwise an indeterminate text state; never an invented percentage',
    autoStartMs: null,
    pausable: false,
  },
  {
    id: 'media-reveal',
    use: 'A generated asset arrives',
    tokens: ['ep.motion.duration.base', 'ep.motion.easing.standard'],
    reducedMotion: 'Crossfade or instant',
    autoStartMs: null,
    pausable: false,
  },
  {
    id: 'version-compare',
    use: 'Review version comparison',
    tokens: ['ep.motion.duration.fast'],
    reducedMotion: 'Instant toggle',
    autoStartMs: null,
    pausable: false,
  },
  {
    id: 'muted-autoplay-preview',
    use: 'Expressive-tier preview on hover or focus',
    tokens: ['ep.motion.duration.slow'],
    reducedMotion: 'Static poster frame; no autoplay',
    autoStartMs: 8000,
    pausable: true,
  },
];

export const AUTOPLAY_PAUSE_THRESHOLD_MS = 5000;
