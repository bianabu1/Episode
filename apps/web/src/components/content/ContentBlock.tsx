import { contentDirection } from '../../i18n/direction.ts';

interface ContentBlockProps {
  text: string;
  // BCP 47 tag of the content, for example "he" or "en-GB". Null when unknown.
  locale?: string | null;
}

// Renders user or generated content in its own direction. The interface around it stays left-to-right.
// The browser isolates the block (see .ep-content), so mixed-direction text cannot reorder surrounding UI.
export function ContentBlock({ text, locale = null }: ContentBlockProps) {
  return (
    <div className="ep-content" dir={contentDirection(locale, text)} lang={locale ?? undefined}>
      {text}
    </div>
  );
}
