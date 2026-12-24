// Guide interface view model (EP-0513, guide section 13). The Guide shows an answer only with its sources, says plainly when it does
// not know, and offers only actions that are in the registry and that the user may use. Never-by-bot actions never appear.

export interface GuideSource {
  title: string;
  url: string;
}

export interface GuideAnswer {
  text: string;
  sources: readonly GuideSource[];
}

export interface GuideAction {
  type: 'navigate' | 'highlight' | 'prefill' | 'open_dialog';
  label: string;
  allowed: boolean;
  neverByBot: boolean;
}

export interface GuideView {
  body: string;
  sources: readonly GuideSource[];
  actions: GuideAction[];
  notice: string | null;
}

export function buildGuideView(answer: GuideAnswer | null, actions: readonly GuideAction[]): GuideView {
  if (answer === null || answer.sources.length === 0) {
    return {
      body: "I don't know yet. I can't answer this from the help articles I can see.",
      sources: [],
      actions: [],
      notice: 'Ask a person if you need this answered.',
    };
  }
  return {
    body: answer.text,
    sources: [...answer.sources],
    actions: actions.filter((a) => a.allowed && !a.neverByBot),
    notice: null,
  };
}
