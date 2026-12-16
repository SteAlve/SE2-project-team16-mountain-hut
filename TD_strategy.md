# Technical debt strategy

Team 16. We use SonarQube Cloud to find technical debt and we pay it back with a fixed share of every sprint.

## What SonarQube analyses
- Product code only: server/src and client/src. Tests, documents, workflows, Docker files (the demo image included), migrations, scripts, configuration files and the mock server are excluded: they are not code we maintain as a product.
- Branch `qa` only (free plan: one branch plus the Pull Requests into it). qa receives each batch as a whole, so the coverage is complete. Coverage comes from the server tests; goal: backend above 80%.

## Code quality checks in the sprint
- On every Pull Request: ESLint (with the layer rules), server and client tests, and E2E tests for the Pull Requests into qa and main. For the Pull Requests into qa, also the SonarQube analysis, read by the reviewer.
- The quality gate is informational: it does not block a merge. Rule of the team: before a batch goes from qa to main, there is no new blocker, critical or security issue on qa. If there is one, it is fixed first.
- Sprint planning: we choose the technical debt items for the sprint.
- Retrospective: we report the hours spent on technical debt and the issues closed.

## Paying back technical debt
- Priority: security first (vulnerabilities and hotspots), then reliability (bugs), then maintainability (code smells).
- Time: 2 hours in every sprint, in one YouTrack task, spent on the highest priority first.
- Workflow: a fix is a chore/* branch into dev, one Pull Request per kind of debt, with the SonarQube rule in the commit. If a batch already on qa fails the quality gate, the fix also goes to qa as a fix/* branch, so the batch can reach main. A GitHub issue with the label technical-debt is optional, for an item that needs discussion.
- An issue that is a false positive, or whose cost is higher than its gain, is closed in SonarQube with a comment that gives the reason.

## Sprint 3
- Security: X-Powered-By header removed (S5689); names and emails on more than one line refused (S5145). The last S5145 report is a false positive, closed with a comment.
- Reliability: 8 bugs fixed (5 sorts without a compare function S2871, 3 promises not handled S9383).
- Maintainability: 18 code smells accepted. The rating is already A, and the cost in time is higher than the gain.
- Result on qa (2 Dec): quality gate passed. Security A, reliability A, maintainability A; 0 vulnerabilities, 0 bugs, coverage 97%, duplication 0.4%.
- Time: 2 hours estimated, 1h55m spent (YouTrack MH-171).

## Sprint 4
- Security: client dependencies with known vulnerabilities updated (npm audit). 9 regular expressions that could backtrack rewritten (S8786): a crafted email or phone in one request could block the server for seconds. The other 3 only read the server configuration or run after the length limit, and are accepted with a comment.
- Reliability: 2 bugs of the qa batch fixed with a fix/* branch into qa, which made the quality gate pass again: a reduce without a start value (S6959) and a function passed directly to map (S7727).
- Maintainability: the 18 code smells accepted in Sprint 3 read again one by one. Fixed: 3 global parseFloat and NaN (S7773), the error handler with the same return in both branches (S3516, blocker) and the menu editor not declared as a tab stop (S6852). Accepted, with a comment: the 2 scrollable menu boxes that need tabIndex for the keyboard (S6845). The story 23 batch brought one new code smell, a key handler on a non-interactive element (S6848), fixed in the same sprint.
- Result on qa (15 Dec, after the promotion): quality gate passed. Security A, reliability A, maintainability A; 0 vulnerabilities, 0 bugs, 1 code smell (S6848, fixed on dev), coverage 97.6%, duplication 0.3%.
- Time: 3 hours estimated, 3h10m spent.
