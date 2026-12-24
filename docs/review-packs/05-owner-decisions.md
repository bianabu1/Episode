# Pack 05: Owner decisions

These decisions block design or release. Each lists the options and what the system does until the owner decides. The system never
chooses for the owner. Until a decision is recorded, the safe default in the last column applies.

| # | Decision | Options | Blocks | Safe default until decided |
|---|---|---|---|---|
| 1 | ADR 0059: identity merge and split, agency-to-client transfer, role templates | accept, change, reject | EP-0209, EP-0210 | Merge, split and agency-to-client transfer are not offered |
| 2 | ADR 0061: release-one scenario marking | accept, change, reject | EP-0010, EP-0016 scope | Scenario marking not used for release |
| 3 | RT-0023: security-definer functions and a bypassing owner (ADR 0015) | accept risk, change design, fix | Red Team Gate 1 | Finding stays open; no closure |
| 4 | Failure policy matrix: which failure classes release credits and who bears cost. ADR 0010 (accepted under delegation) already decides provider failures and quality-gate failures (released, no charge), customer cancellation before delivery (finalized at actual cost), and platform absorption of provider cost for failed attempts. The rows for invalid input and platform error are not decided. | confirm ADR 0010 and decide the open rows; if a rule changes, revise ADR 0010 | EP-0911 outcomes | Follow ADR 0010 for the decided rows; undecided rows release nothing and charge nothing by policy. Note: the EP-0911 test fixture charges quality rejections, which contradicts ADR 0010 and must be aligned when the matrix is approved |
| 5 | Credit-to-currency rate (assumed 1 credit = 1 US cent) | confirm or change | EP-0905, EP-0908 pricing | Assumption stays flagged |
| 6 | Budget defaults and named approver roles | set values | EP-0910, EP-0415 | No default guard; each guard must be configured |
| 7 | Refund threshold above which two people approve | set value | EP-1111 | Every refund needs two people |
| 8 | Reconciliation tolerance | set value (cents) | EP-0906, EP-0912 | Zero tolerance; every difference is an exception |
| 9 | Show provider names to customers | yes or no | EP-0615, mobile review | Hidden |
| 10 | RTO and RPO values | set minutes | EP-1205 | No target; recovery is reported without a pass or fail |
| 11 | Performance budget values | set limits | EP-1304 | Unmeasured budgets fail |
| 12 | Mobile decisions: native or cross-platform, push token scope, store accounts | decide each | EP-1301 to EP-1303 | Mobile not started |
| 13 | Approval threshold for ad budget changes | set value | EP-0806 | Every change needs approval |
| 14 | Model-quality claim for customer-facing creative | do not claim until benchmarked | EP-0009, EP-0609 | No content type offered |

## Decision record
Decision number: ____   Choice: ____________________   Decided by: ____________________   Date: __________
