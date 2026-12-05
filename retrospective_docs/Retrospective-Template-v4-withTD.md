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
- backend: more than 80% coverage on SonarQube
- frontend: written report for manual tests

> Please refine your DoD 

### Detailed statistics

| Story  | # Tasks | Points | Hours est. | Hours actual |
|--------|---------|--------|------------|--------------|
| _#0_   |         |    -   |            |              |
| n      |         |        |            |              |
   

> place technical tasks corresponding to story `#0` and leave out story points (not applicable in this case)

- Hours per task <span style="color:red">per person</span> (average, standard deviation)
- Total task estimation error ratio: sum of total hours estimation / sum of total hours spent -1

  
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
- Technical Debt management:
  - Strategy adopted (summary)
  - Total hours estimated estimated at sprint planning
  - Total hours spent
  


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