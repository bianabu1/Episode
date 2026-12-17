export const ARCHETYPES = {
  overview: { name: 'Overview', purpose: 'See state at a glance and find the next action', density: 'medium', motion: 'subtle' },
  studio: { name: 'Studio', purpose: 'Make creative things', density: 'low-medium', motion: 'expressive' },
  gallery: { name: 'Gallery', purpose: 'Browse and choose media', density: 'low', motion: 'expressive' },
  pipeline: { name: 'Pipeline', purpose: 'Move work through stages', density: 'medium-high', motion: 'functional' },
  canvas: { name: 'Canvas', purpose: 'Build structure visually', density: 'high', motion: 'functional' },
  review: { name: 'Review', purpose: 'Judge one deliverable and decide', density: 'low', motion: 'calm' },
  schedule: { name: 'Schedule', purpose: 'Plan in time', density: 'medium', motion: 'functional' },
  report: { name: 'Report', purpose: 'Understand performance', density: 'medium', motion: 'subtle' },
  ledger: { name: 'Ledger', purpose: 'Audit exact records', density: 'high', motion: 'minimal' },
  settings: { name: 'Settings', purpose: 'Configure and secure', density: 'medium', motion: 'minimal' },
  'live-activity': { name: 'Live activity', purpose: 'Watch real-time work', density: 'high', motion: 'functional' },
  'guided-flow': { name: 'Guided flow', purpose: 'Complete a multi-step task', density: 'low', motion: 'gentle' },
} as const;

export type ArchetypeId = keyof typeof ARCHETYPES;
