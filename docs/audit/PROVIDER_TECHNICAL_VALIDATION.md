# Provider Technical Validation

Confidence labels:
- **Snippet**: seen in a web search result. Not checked on the official page.
- **Assumption**: not verified. Needs a sandbox test (EP-0009).

Pricing and limits change often. Re-check each value on the official page before use.

## Video generation

| Provider | Item | Value | Confidence | Source |
|---|---|---|---|---|
| Google Veo | Clip length | 4, 6, or 8 s | Snippet | Google Cloud Vertex AI docs |
| Google Veo | Outputs per prompt | Up to 4 | Snippet | Google Cloud Vertex AI docs |
| Google Veo | Resolution / ratio / FPS | 720p or 1080p; 9:16 and 16:9; 24 FPS | Snippet | Google Cloud Vertex AI docs |
| Google Veo | Price | Veo 3 $0.40/s; Veo 3 Fast $0.15/s | Snippet | Google blog |
| Runway | Price basis | $0.01 per credit; cost varies by model and resolution | Snippet | Runway pricing page |
| Runway | Reference images | 1 credit each | Snippet | Runway pricing page |
| Kling | Pricing | Prepaid units (e.g., $500 for 3250 units, 180-day validity) | Snippet | Kling pricing page |
| Kling | Concurrency | 20 concurrent tasks on that plan | Snippet | Kling pricing page |
| Kling | Draft mode | Billed at 480p first, then 1080p | Snippet | Kling docs |

## Avatars and voice

| Provider | Item | Value | Confidence | Product impact |
|---|---|---|---|---|
| HeyGen | Avatar consent | `consent_status` and `pending_consent` required | Snippet | Store consent state; block rendering until granted. |
| HeyGen | Digital twin | Consent needed before render | Snippet | Same as above. |
| HeyGen | Pricing | Pay-as-you-go from $5 | Snippet | Budget checks. |
| ElevenLabs | Commercial use | Paid plans only; free output not for commercial use; attribution required | Snippet | Gate commercial output on plan. |
| ElevenLabs | Voice cloning | Requires consent from the voice owner | Snippet | Consent record per voice. |
| ElevenLabs | Training licence | Perpetual licence to voice data for training | Snippet | Counsel review (A-06). |

## Assumptions to test

- Veo: that 8 s clips at 1080p fit the per-job budget. (Assumption.)
- Runway and Kling: that credit costs can be read before a job runs, so the budget gate works. (Assumption.)
- HeyGen: that the consent status can be read by API before each render. (Assumption.)
- All providers: that failed or moderated jobs are billed or not billed as expected. (Assumption.)

## Status

EP-0009 (benchmark) remains **blocked** until the owner provides sandbox credentials. No calls were made to any provider.
