# Agile Process Metrics — Sprint 3 (Team 16)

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

| Task type      | In Progress (median) | To Verify (median) |
| -------------- | -------------------- | ------------------ |
| Implementation | 2.3h                 | **37.9h**          |
| Testing        | 0.9h                 | **22.0h**          |
| Mockup         | 14.9h                | **60.1h**          |

The table shows the median time a task spends in each column of the board. For every task type, the time in To Verify is much longer than the time In Progress: **To Verify is the bottleneck** of our workflow.

This is not only time spent waiting for a reviewer. When the review finds errors, the task stays in To Verify while the author fixes them and the reviewer checks the fix again, so the time needed for corrections is also counted in this stage. On the board, a task waiting for its first review and a task waiting for corrections look the same.

For this reason, among the improvement goals for the next sprint (see the [Assessment](./retrospective_sprint_3.md#assessment) in the retrospective), we proposed adding a dedicated **"Needs Changes"** column. It will separate the time spent waiting for a review from the time spent fixing the issues found, and make pending corrections easier to see and track.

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

We did not work more in the second week (Week 1: **60h 00m**, Week 2: **37h 50m**): we simply completed more tasks, because many of them started in the first week and reached Done in the second.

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

Over- and under-estimation are balanced: 27 tasks took longer than estimated, 26 took less and 13 matched exactly.

At story level (sum of a story's tasks), the MMRE is only **0.06**, because errors on single tasks cancel out.

<br>

---

<br>

```mermaid
%%{init: {"themeVariables": {"pie1": "#5B9BD5", "pie2": "#F4A261", "pie3": "#6BBF73", "pie4": "#E76F6F", "pie5": "#B28DD6", "pie6": "#F2D16B", "pie7": "#4DC2C2", "pie8": "#C9A27E", "pieSectionTextColor": "#1A1A1A"}}}%%
pie showData
  title Sprint 3 effort by type of work (% of 97h 50m)
  "Testing" : 24.3
  "Meetings & planning" : 21.1
  "Implementation" : 20.9
  "Code review" : 11.4
  "Mockups" : 9.5
  "Bug fixing" : 5.5
  "Documentation/DevOps" : 5.5
  "Technical debt" : 1.9
```