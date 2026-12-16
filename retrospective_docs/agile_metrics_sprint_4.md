# Agile Process Metrics — Sprint 4 (Team 16)

During Sprint 4, 65 tasks have been created.

---

<br>

$\displaystyle Velocity = 17 \ SP$

```mermaid
xychart-beta
  title "Velocity per sprint"
  x-axis ["Sprint 1", "Sprint 2", "Sprint 3", "Sprint 4"]
  y-axis "Story points" 0 --> 25
  bar [16, 16, 20, 17]
```

Velocity went from 20 to 17 SP in Sprint 4 with one story less (5 → 4), but with a larger story: MH-24 - Identify overdue hikers alone was worth 8 SP.

During sprint planning we decided to commit to 17 SP, the average velocity of the three previous sprints ((16 + 16 + 20) / 3 = 17.33, rounded down).

<br>

---

<br>

$\displaystyle Commitment \ reliability = \frac{17}{17} = 1.00$

```mermaid
xychart-beta
  title "Commitment reliability"
  x-axis ["Sprint 1", "Sprint 2", "Sprint 3", "Sprint 4"]
  y-axis "Ratio" 0 --> 1.2
  bar [1.0, 1.0, 1.0, 1.0]
  line [1.0, 1.0, 1.0, 1.0]
```

In all four sprints we completed everything we committed to at planning (CR = 1.00, at the top of the healthy range of 0.8–1.0, with no under-commitment).

<br>

---

<br>

$\displaystyle Velocity \ stability: CV = \frac{σ}{mean \ velocity}= \frac{1.89}{17.25} = 0.11$<br>

Below 0.2 (and lower than 0.13 in Sprint 3), so velocity can be used to forecast the next sprint.

The commitment for the next sprint can be based on the average velocity, **17.25 SP**, or on the last value, **17 SP**.

<br>

---

<br>

SP added after planning = **0 SP** (8 tasks, 5h 55m estimated)<br>
57 of the 65 tasks were created on 7 Dec during planning. No story was added after planning, but 8 tasks were: 3 bug-fixing tasks on 9 Dec, and 5 tasks on 15 Dec (bug fixes, the fix of E2E test regressions and a "page not found" enhancement). These bugs only emerged during the sprint, so it was not possible to foresee them in advance during sprint planning.

<br>

---

<br>

| Task type      | In Progress (median) | To Verify (median) | Needs Changes (median) |
| -------------- | -------------------- | ------------------ | ---------------------- |
| Implementation | 1.6h                 | 3.1h               | 5.0h                   |
| Testing        | 2.1h                 | **12.5h**          | 1.8h                   |
| Mockup         | 13.5h                | **21.3h**          | **18.0h**              |

The table shows the median time a task spends in each column of the board, computed on the tasks that went through that column.

In Sprint 4 we introduced the dedicated **"Needs Changes"** column, one of the improvement goals from the [Sprint 3 retrospective](./retrospective_sprint_3.md#assessment). When a review finds errors, the task now moves to Needs Changes while the author fixes them, and goes back to To Verify for a new check. This makes pending corrections visible: 22 of the 45 tasks that reached To Verify were sent back at least once (26 times in total).

To Verify is still the slowest column for testing and mockup tasks, but much less than before. 

The median time in To Verify dropped from 37.9h to **3.1h** for implementation (-92%), from 22.0h to **12.5h** for testing (-43%) and from 60.1h to **21.3h** for mockups (-65%). 

```mermaid
%%{init: {"themeVariables": {"xyChart": {"plotColorPalette": "#B0B7C3, #1F5FFF"}}}}%%
xychart-beta
  title "Median time in To Verify: Sprint 3 (grey) vs Sprint 4 (blue)"
  x-axis ["Implementation", "Testing", "Mockup"]
  y-axis "Hours" 0 --> 70
  bar [37.9, 22.0, 60.1]
  bar [3.1, 12.5, 21.3]
```

The drop is not only due to moving the correction time into the new column: even adding To Verify and Needs Changes together, the medians (8.1h, 16.0h and 31.2h) are well below the Sprint 3 values.

Overall, tasks moved through the review phase much faster than in Sprint 3, while the time spent In Progress stayed similar (slightly lower for implementation and mockups, higher for testing).

<br>

---

<br>

<table>
<tr>
<td>

```mermaid
%%{init: {"themeVariables": {"xyChart": {"plotColorPalette": "#B0B7C3"}}}}%%
xychart-beta
  title "Throughput Sprint 3: Tasks Done per week"
  x-axis ["Week 1", "Week 2"]
  y-axis "Tasks" 0 --> 40
  bar [28, 38]
```

</td>
<td>

```mermaid
%%{init: {"themeVariables": {"xyChart": {"plotColorPalette": "#1F5FFF"}}}}%%
xychart-beta
  title "Throughput Sprint 4: Tasks Done per week"
  x-axis ["Week 1", "Week 2"]
  y-axis "Tasks" 0 --> 40
  bar [34, 29]
```

</td>
</tr>
</table>

Unlike in Sprint 3, we completed more tasks in the first week, which is also when we worked the most hours (Week 1: **64h 17m**, Week 2: **28h 05m**).

The data was collected on 16 Dec: 2 tasks (Demo preparation and Retrospective writing) are still open and will be counted in Week 2.

<br>

---

<br>

$\displaystyle MMRE \ on \ tasks = \frac{1}{n} \sum_{i=1}^{n} \frac{|spent_i - estimate_i|}{spent_i} = 0.40$<br>

```mermaid
xychart-beta
  title "MMRE on tasks per sprint (bars) and the 0.25 benchmark (line)"
  x-axis ["Sprint 1", "Sprint 2", "Sprint 3", "Sprint 4"]
  y-axis "MMRE" 0 --> 0.7
  bar [0.60, 0.44, 0.25, 0.40]
  line [0.25, 0.25, 0.25, 0.25]
```

MMRE went back above the 0.25 benchmark in Sprint 4. The mean is pulled up by a few small tasks that took much less time than estimated: because the error is divided by the time spent, a mockup discussion estimated at 1h and completed in 10 minutes counts as an error of 5.0. Most of these tasks belong to Story MH-12 - Monitor occupancy (14h 00m estimated, 10h 15m spent). Without the two largest outliers the MMRE would be 0.29, and the median error on tasks (0.18) is in line with Sprint 3 (0.20).

Over- and under-estimation are balanced: 25 tasks took longer than estimated, 29 took less and 8 matched exactly. The 3 tasks with no time logged are excluded (the 2 tasks still open and one task closed without logged time).

At story level (sum of a story's tasks), the MMRE is **0.15**, because errors on single tasks partially cancel out.

<br>

---

<br>

```mermaid
%%{init: {"themeVariables": {"pie1": "#5B9BD5", "pie2": "#F4A261", "pie3": "#6BBF73", "pie4": "#E76F6F", "pie5": "#B28DD6", "pie6": "#F2D16B", "pie7": "#C9A27E", "pie8": "#4DC2C2", "pieSectionTextColor": "#1A1A1A"}}}%%
pie showData
  title Sprint 4 effort by type of work (% of 92h 22m)
  "Testing" : 25.9
  "Meetings & planning" : 21.8
  "Implementation" : 18.4
  "Code review" : 12.3
  "Mockups" : 10.6
  "Bug fixing" : 5.9
  "Technical debt" : 3.4
  "Documentation/DevOps" : 1.6
```
