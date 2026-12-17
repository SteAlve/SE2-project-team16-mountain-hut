TEMPLATE FOR RETROSPECTIVE (Team ##)
=====================================

The retrospective should include _at least_ the following
sections:

- [process measures](#process-measures)
- [quality measures](#quality-measures)
- [general assessment](#assessment)

## PROCESS MEASURES 

### Macro statistics

- Number of stories committed vs done :
- Total points committed vs done :
- Nr of hours planned vs spent (as a team) :

**Remember**  a story is done ONLY if it fits the Definition of Done:
 
- Unit Tests passing
- Code review completed
- Code present on VCS
- End-to-End tests performed

> Please refine your DoD 

### Detailed statistics

| Story  | # Tasks | Points | Hours est. | Hours actual |
|--------|---------|--------|------------|--------------|
| _#0_   |         |    -   |            |              |
| n      |         |        |            |              |
   

> place technical tasks corresponding to story `#0` and leave out story points (not applicable in this case)

- Hours per task  <span style="color:red">per person</span>  (average, standard deviation)
- Total task estimation error ratio: sum of total hours estimation / sum of total hours spent -1

For additional analysis of the sprint performance and workflow, see [Sprint 4 Agile Process Metrics](./agile_metrics_sprint_4.md).  

## QUALITY MEASURES 

- Unit Testing:
  - Total hours estimated
  - Total hours spent
  - Nr of automated unit test cases 
  - Coverage (if available)
- Integration testing:
  - Total hours estimated
  - Total hours spent
- E2E testing:
  - Total hours estimated
  - Total hours spent
- Code review: 
  - Total hours estimated 
  - Total hours spent

  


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


### Which goals were not achieved? Why?



### Improvement goals for the next sprint

1. **Improve CI execution time.**

2. **Improve estimation accuracy by considering each developer’s previous experience with the task type.**

### One thing we are proud of as a team

We are proud of the **Needs Changes** column, the organization it brought to the workflow, and the high productivity achieved on Story 23: manual testing found many bugs and the team fixed them all. We also improved synchronization across the team and strengthened our internal collaboration throughout the sprint.
