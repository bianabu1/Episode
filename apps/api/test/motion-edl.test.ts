import { describe, expect, it } from 'vitest';
import { renderTimeline, type MotionTemplate } from '../src/creative/motion-engine.ts';
import { buildEdl, timecode } from '../src/creative/edl.ts';

const template: MotionTemplate = {
  id: 'title-card',
  segments: [
    { slot: 'headline', durationMs: 2000, maxChars: 30 },
    { slot: 'sub', durationMs: 1500, maxChars: 60 },
  ],
};

describe('deterministic motion engine (EP-0609)', () => {
  it('renders the same timeline for the same inputs, with segments back to back', () => {
    const a = renderTimeline(template, { headline: 'Spring sale', sub: 'Up to 30% off' });
    const b = renderTimeline(template, { headline: 'Spring sale', sub: 'Up to 30% off' });
    expect(a).toEqual(b);
    expect(a).toMatchObject({ ok: true, timeline: { durationMs: 3500 } });
    if (a.ok) expect(a.timeline.segments[1]).toMatchObject({ slot: 'sub', startMs: 2000, endMs: 3500 });
  });

  it('refuses a missing slot and text over the slot limit', () => {
    expect(renderTimeline(template, { headline: 'x' })).toEqual({ ok: false, reason: 'missing_slot' });
    expect(renderTimeline(template, { headline: 'x'.repeat(31), sub: 'ok' })).toEqual({ ok: false, reason: 'text_too_long' });
  });
});

describe('edit decision list (EP-0610)', () => {
  it('writes clips on the record timeline one after another, with timecodes from frames', () => {
    const result = buildEdl({
      title: 'SPRING',
      fps: 25,
      clips: [
        { reel: 'A001', sourceInFrame: 0, sourceOutFrame: 50 },
        { reel: 'B002', sourceInFrame: 25, sourceOutFrame: 100 },
      ],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      const lines = result.text.split('\n');
      expect(lines[0]).toBe('TITLE: SPRING');
      expect(lines[3]).toMatch(/^001  A001 {5}V     C {8}00:00:00:00 00:00:02:00 00:00:00:00 00:00:02:00$/);
      expect(lines[4]).toMatch(/00:00:01:00 00:00:04:00 00:00:02:00 00:00:05:00$/);
    }
  });

  it('refuses an empty list, a bad reel name, and a range that is not ordered', () => {
    expect(buildEdl({ title: 't', fps: 24, clips: [] })).toEqual({ ok: false, reason: 'no_clips' });
    expect(buildEdl({ title: 't', fps: 24, clips: [{ reel: 'bad reel', sourceInFrame: 0, sourceOutFrame: 10 }] })).toEqual({ ok: false, reason: 'bad_reel' });
    expect(buildEdl({ title: 't', fps: 24, clips: [{ reel: 'A', sourceInFrame: 10, sourceOutFrame: 10 }] })).toEqual({ ok: false, reason: 'bad_range' });
  });

  it('formats timecode as hours, minutes, seconds and frames', () => {
    expect(timecode(90061, 30)).toBe('00:50:02:01');
  });
});
