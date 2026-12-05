# Retrospective — Sprint 3 (Team 16)

## PROCESS MEASURES

### Macro statistics

- Number of stories committed vs done: **5 / 5**
- Total points committed vs done: **20 / 20**
- Nr of hours planned vs spent (as a team): **96h 00m / TBD**

**Remember**  a story is done ONLY if it fits the Definition of Done:

- Unit Tests passing
- Code review completed
- Code present on VCS
- End-to-End tests performed
- backend: more than 80% coverage on SonarQube
- frontend: written report for manual tests

### Detailed statistics

| Story                            | # Tasks | Points | Hours est. | Hours actual |
| -------------------------------- | ------- | ------ | ---------- | ------------ |
| #0 - Uncategorized               | 14      | -      | 35h 00m    | TBD          |
| MH-09 - Repeat a weekly schedule | 10      | 5      | 10h 15m    | 12h 50m      |
| MH-10 - Define menus             | 12      | 5      | 14h 45m    | 15h 00m      |
| MH-11 - View meal details        | 7       | 2      | 7h 15m     | 7h 10m       |
| MH-20 - Register a hike          | 13      | 5      | 16h 00m    | 15h 05m      |
| MH-21 - View active hikes        | 10      | 3      | 12h 45m    | 12h 30m      |
| **Total**                        | **66**  | **20** | **96h 00m**| **TBD**      |
   

- Hours per task <span style="color:red">per person</span> (average, standard deviation)
- Total task estimation error ratio: sum of total hours estimation / sum of total hours spent -1

<br><br>
### Agile process metrics

During Sprint 3, 66 tasks have been created.

---

<br>

$\displaystyle Velocity = 20 \ SP$

```mermaid
xychart-beta
  title "Velocity per sprint"
  x-axis ["Sprint 1", "Sprint 2", "Sprint 3"]
  y-axis "Story points" 0 --> 25
  bar [16, 16, 20]
```

Velocity grew from 16 to 20 SP in Sprint 3 with one more story (4 → 5).

<br>

---

<br>

$\displaystyle Commitment \ reliability = \frac{20}{20} = 1.00$


  ```mermaid
  xychart-beta
    title "Commitment reliability"
    x-axis ["Sprint 1", "Sprint 2", "Sprint 3"]
    y-axis "Ratio" 0 --> 1.2
    bar [1.0, 1.0, 1.0]
    line [1.0, 1.0, 1.0]
  ```

In all three sprints we completed everything we committed to at planning (CR = 1.00, at the top of the healthy range of 0.8–1.0, with no under-commitment).


<br>

---

<br>

$\displaystyle Velocity \ stability: CV = \frac{σ}{mean \ velocity}= \frac{2.31}{17.33} = 0.13$<br>

Below 0.2, so velocity can be used to forecast the next sprint.

The commitment for the next sprint can be based on the average velocity, **17.3 SP**, or on the last value, **20 SP**.

<br>

---

<br>

SP added after planning = **0 SP** (0 tasks)<br>
All 66 tasks were created on 23 Nov during planning.

<br>

---

<br>


| Task type | In Progress (median) | To Verify (median) |
| --------- | -------------------- | ------------------ |
| Implementation | 2.3h | **37.9h** |
| Testing | 0.9h | **22.0h** |
| Mockup | 14.9h | **60.1h** |



The table shows the median time a task spends in each column of the board. For every task type, the time in To Verify is much longer than the time In Progress: **To Verify is the bottleneck** of our workflow.

This is not only time spent waiting for a reviewer. When the review finds errors, the task stays in To Verify while the author fixes them and the reviewer checks the fix again, so the time needed for corrections is also counted in this stage. On the board, a task waiting for its first review and a task waiting for corrections look the same.

For this reason, among the improvement goals for the next sprint (see below), we proposed adding a dedicated **"Needs Changes"** column. It will separate the time spent waiting for a review from the time spent fixing the issues found, and make pending corrections easier to see and track.

<br>

---

<br>

```mermaid
%%{init: {"themeVariables": {"xyChart": {"plotColorPalette": "#1F5FFF"}}}}%%
xychart-beta
  title "Throughput : Tasks Done per week"
  x-axis ["Week 1", "Week 2"]
  y-axis "Tasks" 0 --> 40
  bar [28, 38]
```

We did not work more in the second week (Week 1: **60h 00m**, Week 2: **37h 05m**): we simply completed more tasks, because many of them started in the first week and reached Done in the second.

<br>

---

<br>

$\displaystyle MMRE \ on \ tasks = \frac{1}{n} \sum_{i=1}^{n} \frac{|spent_i - estimate_i|}{spent_i} = 0.25$<br>

```mermaid
xychart-beta
  title "MMRE on tasks per sprint (bars) and the 0.25 benchmark (line)"
  x-axis ["Sprint 1", "Sprint 2", "Sprint 3"]
  y-axis "MMRE" 0 --> 0.7
  bar [0.60, 0.44, 0.25]
  line [0.25, 0.25, 0.25]
```

MMRE improved in every sprint and reached the 0.25 benchmark in Sprint 3. 

Over- and under-estimation are balanced: 27 tasks took longer than estimated, 26 took less and 12 matched exactly. 

At story level (sum of a story's tasks), the MMRE is only **0.06**, because errors on single tasks cancel out.

<br>

---

<br>

```mermaid
%%{init: {"themeVariables": {"pie1": "#5B9BD5", "pie2": "#F4A261", "pie3": "#6BBF73", "pie4": "#E76F6F", "pie5": "#B28DD6", "pie6": "#F2D16B", "pie7": "#4DC2C2", "pie8": "#C9A27E", "pieSectionTextColor": "#1A1A1A"}}}%%
pie showData
  title Sprint 3 effort by type of work (% of 97h 05m)
  "Testing" : 24.5
  "Meetings & planning" : 21.3
  "Implementation" : 21.0
  "Code review" : 11.5
  "Mockups" : 9.5
  "Bug fixing" : 5.5
  "Documentation/DevOps" : 4.8
  "Technical debt" : 1.9
```

  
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

- We improved our estimation accuracy compared to the previous sprint. Estimation errors were limited to isolated cases involving individual tasks rather than a general problem with our estimation process.
- Some bug-fixing tasks were underestimated because identifying and resolving specific issues required more time than expected.
- Code reviews were overestimated for some user stories. However, we intentionally kept the original estimates to maintain a time buffer for unexpected issues. When this extra time was not needed, we used it to address bugs and work on additional tasks.

### What lessons did we learn in this sprint?

- Reducing the number of stories developed in parallel during the first week allowed us to enter the second week with a more manageable workload, improving team coordination and reducing the risk of delays.
- Keeping a reasonable time buffer proved useful for managing unexpected issues and additional tasks without affecting the overall sprint plan.
- We learned the importance of flexibility in task assignment and effective communication. One of our six team members was unavailable during the second week of the sprint. We successfully adapted our organization and redistributed the remaining tasks among the available team members.
- Despite this temporary unavailability, frequent Scrum meetings and the retrospective meeting were regularly conducted with five out of six team members, ensuring effective communication, coordination, and progress monitoring.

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

We are proud of our team organization, collaboration, and time management. Despite the temporary unavailability of one team member during the second week, we successfully redistributed the workload, managed unexpected issues, and addressed bugs while maintaining effective teamwork.

Throughout the sprint, we maintained good communication, supported each other, and showed flexibility in managing tasks and code reviews. Our willingness to help each other and our ability to adapt to unexpected situations demonstrated strong team cohesion and allowed us to work effectively towards our common goals.