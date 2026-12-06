# Retrospective — Sprint 3 (Team 16)

## PROCESS MEASURES

### Macro statistics

- Number of stories committed vs done: **5 / 5**
- Total points committed vs done: **20 / 20**
- Nr of hours planned vs spent (as a team): **96h 00m / 97h 50m**

**Remember** a story is done ONLY if it fits the Definition of Done:

- Unit Tests passing
- Code review completed
- Code present on VCS
- End-to-End tests performed
- backend: more than 80% coverage on SonarQube
- frontend: written report for manual tests

### Detailed statistics

| Story                            | # Tasks | Points | Hours est. | Hours actual |
| -------------------------------- | ------- | ------ | ---------- | ------------ |
| #0 - Uncategorized               | 14      | -      | 35h 00m    | 35h 15m      |
| MH-09 - Repeat a weekly schedule | 10      | 5      | 10h 15m    | 12h 50m      |
| MH-10 - Define menus             | 12      | 5      | 14h 45m    | 15h 00m      |
| MH-11 - View meal details        | 7       | 2      | 7h 15m     | 7h 10m       |
| MH-20 - Register a hike           | 13      | 5      | 16h 00m    | 15h 05m      |
| MH-21 - View active hikes         | 10      | 3      | 12h 45m    | 12h 30m      |
| **Total**                        | **66**  | **20** | **96h 00m**| **97h 50m**  |

- Hours per task per person: average **1.133 hours** (about 68 minutes), standard deviation **0.635 hours** (about 38 minutes).
- Total task estimation error ratio: **+1.91%** (97h 50m / 96h 00m - 1).

For additional analysis of the sprint performance and workflow, see [Sprint 3 Agile Process Metrics](./agile_metrics_sprint_3.md).

## QUALITY MEASURES

- Unit Testing:
  - Total hours estimated: **3h 00m**
  - Total hours spent: **3h 05m**
  - Nr of automated unit test cases: **851**
  - Coverage: **97.56% lines, 97.45% statements, 94.97% branches, 98.56% functions**

- Integration testing:
  - Total hours estimated: **3h 00m**
  - Total hours spent: **3h 25m**

- E2E testing:
  - Total hours estimated: **7h 15m**
  - Total hours spent: **9h 30m**

- Code review:
  - Total hours estimated: **12h 30m**
  - Total hours spent: **11h 10m**

- Technical Debt management:
  - Strategy adopted: Technical debt was addressed according to a defined order of priority: security first, followed by reliability and maintainability.

    During Sprint 3, we addressed security issues, resolved eight bugs, and accepted 18 code smells whose resolution cost exceeded the expected benefits. These decisions, along with identified false positives, were documented in SonarQube.

    The final Quality Gate passed, with A ratings for security, reliability, and maintainability, zero vulnerabilities, zero bugs, 97% coverage, and 0.4% code duplication.

  - Total hours estimated at sprint planning: **2h 00m**
  - Total hours spent: **1h 50m**

## ASSESSMENT

### What caused errors in estimation?

- Overall, our estimates were accurate, and we did not make significant estimation errors. The only noticeable exception was one bug-fixing task, which was underestimated because identifying and resolving the issue required more time than expected.
- The remaining small deviations depended on individual tasks and were not predictable in advance: some were caused by fixes requested during code reviews, others by tasks that turned out to be easier or harder than expected.
- The main issue that affected our plans was not an estimation error: for personal reasons, one team member could only work during the first week of the sprint and used up all their planned hours earlier than expected. As a result, their tasks for the second week had to be reassigned to other team members, which forced us to revise the sprint plan.

### What lessons did we learn in this sprint?

- In previous sprints, we usually started working on all the stories in parallel during the first week. In this sprint, we instead worked on only three stories in parallel during the first week. This allowed us to enter the second week with a more manageable workload, improving team coordination and reducing the risk of delays.
- Keeping a reasonable time buffer proved useful for managing unexpected issues and additional tasks without affecting the overall sprint plan.
- The change in the sprint plan described above taught us the importance of flexibility in task assignment and effective communication: we quickly adapted our organization and redistributed the remaining tasks among the other five team members.
- Even during the second week, frequent Scrum meetings and the retrospective meeting were regularly conducted with five out of six team members, ensuring effective communication, coordination, and progress monitoring.

### Which improvement goals from the previous retrospective were achieved?

All improvement goals from the previous retrospective were achieved.

- We reduced implementation estimates where development was expected to be faster.
- We increased the time allocated to manual testing.
- We increased the time allocated to mockup implementation and discussion.

### Which goals were you not able to achieve? Why?

- None. We achieved all the improvement goals set in the previous retrospective.

### Improvement goals for the next sprint and how to achieve them

- Improve the organization of the Agile Board by adding a dedicated "Needs Changes" column. This will make tasks that require further work after a code review more visible, allowing team members to easily identify pending corrections, track their progress, and avoid overlooking requested changes. The goal is to improve the overall workflow and ensure that all requested changes are addressed before tasks are marked as done.

### One thing we are proud of as a team

We are proud of our team organization, collaboration, and time management. Even with a smaller team in the second week, we successfully redistributed the workload, managed unexpected issues, and addressed bugs while maintaining effective teamwork.

Throughout the sprint, we maintained good communication, supported each other, and showed flexibility in managing tasks and code reviews. Our willingness to help each other and our ability to adapt to unexpected situations demonstrated strong team cohesion and allowed us to work effectively towards our common goals.