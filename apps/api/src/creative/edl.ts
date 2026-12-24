// Edit decision list (EP-0610). Clips are placed one after another on the record timeline, and each line is written in CMX 3600 form.
// Timecodes are computed from frame counts, so the list is reproducible. Source in and out points must be ordered and inside the frame rate.

export interface EdlClip {
  reel: string; // up to 8 letters or digits
  sourceInFrame: number;
  sourceOutFrame: number;
}

export interface EdlInput {
  title: string;
  fps: 24 | 25 | 30;
  clips: EdlClip[];
}

export type EdlResult = { ok: true; text: string } | { ok: false; reason: 'no_clips' | 'bad_reel' | 'bad_range' };

export function timecode(frames: number, fps: number): string {
  const f = frames % fps;
  const totalSeconds = Math.floor(frames / fps);
  const s = totalSeconds % 60;
  const m = Math.floor(totalSeconds / 60) % 60;
  const h = Math.floor(totalSeconds / 3600);
  return [h, m, s, f].map((n) => String(n).padStart(2, '0')).join(':');
}

export function buildEdl(input: EdlInput): EdlResult {
  if (input.clips.length === 0) return { ok: false, reason: 'no_clips' };
  let record = 0;
  const lines = [`TITLE: ${input.title}`, 'FCM: NON-DROP FRAME', ''];
  for (let index = 0; index < input.clips.length; index += 1) {
    const clip = input.clips[index]!;
    if (!/^[A-Za-z0-9]{1,8}$/.test(clip.reel)) return { ok: false, reason: 'bad_reel' };
    if (!(Number.isInteger(clip.sourceInFrame) && Number.isInteger(clip.sourceOutFrame) && clip.sourceInFrame >= 0 && clip.sourceOutFrame > clip.sourceInFrame)) {
      return { ok: false, reason: 'bad_range' };
    }
    const length = clip.sourceOutFrame - clip.sourceInFrame;
    const recordIn = record;
    const recordOut = record + length;
    lines.push(
      `${String(index + 1).padStart(3, '0')}  ${clip.reel.padEnd(8)} V     C        ${timecode(clip.sourceInFrame, input.fps)} ${timecode(clip.sourceOutFrame, input.fps)} ${timecode(recordIn, input.fps)} ${timecode(recordOut, input.fps)}`,
    );
    record = recordOut;
  }
  return { ok: true, text: lines.join('\n') + '\n' };
}
