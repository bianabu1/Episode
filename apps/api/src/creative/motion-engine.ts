// Deterministic motion engine (EP-0609). A template is a fixed sequence of timed segments, and a render fills its text slots. There is no
// randomness and no model: the same template and inputs always give the same timeline, so a render can be reproduced and checked.

export interface MotionSegment {
  slot: string;
  durationMs: number;
  maxChars: number;
}

export interface MotionTemplate {
  id: string;
  segments: MotionSegment[];
}

export interface RenderedSegment {
  slot: string;
  startMs: number;
  endMs: number;
  text: string;
}

export interface MotionTimeline {
  templateId: string;
  durationMs: number;
  segments: RenderedSegment[];
}

export type RenderResult = { ok: true; timeline: MotionTimeline } | { ok: false; reason: 'missing_slot' | 'text_too_long' | 'bad_template' };

export function renderTimeline(template: MotionTemplate, slots: Readonly<Record<string, string>>): RenderResult {
  if (template.segments.length === 0 || template.segments.some((s) => !(s.durationMs > 0) || !(s.maxChars > 0))) {
    return { ok: false, reason: 'bad_template' };
  }
  let cursor = 0;
  const segments: RenderedSegment[] = [];
  for (const segment of template.segments) {
    const text = slots[segment.slot];
    if (text === undefined || text.trim().length === 0) return { ok: false, reason: 'missing_slot' };
    if (text.length > segment.maxChars) return { ok: false, reason: 'text_too_long' };
    segments.push({ slot: segment.slot, startMs: cursor, endMs: cursor + segment.durationMs, text });
    cursor += segment.durationMs;
  }
  return { ok: true, timeline: { templateId: template.id, durationMs: cursor, segments } };
}
