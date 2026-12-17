# Retrospective - Sprint 4 (Team 16)

## PROCESS MEASURES

### Macro statistics

- Number of stories committed vs done: **4 / 4**
- Total points committed vs done: **17 / 17**
- Nr of hours planned vs spent (as a team): **100h 25m / 96h 02m**

**Remember** a story is done ONLY if it fits the Definition of Done:

- Unit Tests passing
- Code review completed
- Code present on VCS
- End-to-End tests performed
- backend: more than 80% coverage on SonarQube
- frontend: written report for manual tests

### Detailed statistics

| Story                              | # Tasks | Points | Hours est.  | Hours actual |
| ---------------------------------- | ------- | ------ | ----------- | ------------ |
| #0 - Uncategorized                 | 18      | -      | 37h 00m     | 34h 51m      |
| MH-12 - Monitor occupancy          | 10      | 3      | 14h 00m     | 10h 15m      |
| MH-22 - Confirm safe arrival       | 11      | 3      | 14h 25m     | 15h 40m      |
| MH-23 - Register party members     | 12      | 3      | 14h 00m     | 15h 32m      |
| MH-24 - Identify overdue hikers    | 14      | 8      | 21h 00m     | 19h 44m      |
| **Total**                          | **65**  | **17** | **100h 25m**| **96h 02m**  |

- Hours per task per person: average **1.094 hours** (about 66 minutes), standard deviation **0.700 hours** (about 42 minutes).
- Total task estimation error ratio: **-4.37%** (96h 02m / 100h 25m - 1).

For additional analysis of the sprint performance and workflow, see [Sprint 4 Agile Process Metrics](./agile_metrics_sprint_4.md).

## QUALITY MEASURES

- Unit Testing:
  - Total hours estimated: **3h 00m**
  - Total hours spent: **3h 05m**
  - Nr of automated unit test cases: **1384**
  - Coverage: **97.76% lines, 97.71% statements, 95.68% branches, 98.65% functions**

- Integration testing:
  - Total hours estimated: **3h 00m**
  - Total hours spent: **3h 45m**

- E2E testing:
  - Total hours estimated: **11h 00m**
  - Total hours spent: **8h 52m**

- Code review:
  - Total hours estimated: **10h 45m**
  - Total hours spent: **11h 20m**

- Technical Debt management:
  - Strategy adopted: Technical debt was addressed according to the same order of priority as in Sprint 3: security first, followed by reliability and maintainability.

    During Sprint 4, we updated the client dependencies with known vulnerabilities and rewrote 9 regular expressions that could backtrack (S8786); the other 3 were accepted with a comment. We fixed the 2 bugs that blocked the Quality Gate of a qa batch (S6959, S7727). We also reviewed again, one by one, the code smells accepted in Sprint 3: we fixed 5 of them (3 x S7773, S3516, S6852) and kept 2 accepted with a comment (S6845). The new code smell brought by Story 23 (S6848) was fixed in the same sprint. These decisions are documented in SonarQube and in the [technical debt strategy](../TD_strategy.md).

    The final Quality Gate passed, with A ratings for security, reliability, and maintainability, zero vulnerabilities, zero bugs, zero code smells, 97.6% coverage, and 0.3% code duplication.

  - Total hours estimated at sprint planning: **3h 00m**
  - Total hours spent: **3h 10m**

## ASSESSMENT

### What caused errors in estimation?

- Mockup and frontend implementation took longer than estimated because one developer was working with mockups for the first time and some requirements were clarified by the Product Owner during implementation.
- In Story 23, adapting the implementation to clarified requirements required more time than expected.
- Some implementation tasks were completed faster than estimated, but manual testing revealed bugs that required additional fixing time.

### What lessons did we learn in this sprint?

- The **Needs Changes** column improved communication, organization and visibility of review feedback.
- A developer may need more time when working on a task type for the first time; estimation should consider previous experience with mockups, testing and similar work.
- CI execution time is a trade-off. Parallelizing tests could reduce feedback time, but dependencies between tests, databases and email services make parallel execution complex and require careful organization.
- The team must consciously decide whether to accept the current technical debt and CI cost or invest time in solving it.

### Which improvement goals from the previous retrospective were achieved?

The main goal from Sprint 3 was achieved: the team introduced and used a dedicated **Needs Changes** column on the Agile Board. Tasks returned by review were moved there while being corrected and then returned to **To Verify** for a new check.


### Which goals were you not able to achieve? Why?

- None. We achieved the improvement goal set in the previous retrospective.

### Improvement goals for the next sprint and how to achieve them

1. **Improve CI execution time.** Split the E2E tests into parallel jobs, each one with its own database and mail service, so that the tests do not share data. Before doing it, check that no test depends on data created by another test file.

2. **Improve estimation accuracy by considering each developer’s previous experience with the task type.** During sprint planning, when a task is assigned to a team member who has never done that type of task (for example mockups or E2E tests), add extra time to its estimate.

### One thing we are proud of as a team

We are proud of the **Needs Changes** column, the organization it brought to the workflow, and the high productivity achieved on Story 23: manual testing found many bugs and the team fixed them all. We also improved synchronization across the team and strengthened our internal collaboration throughout the sprint.
