/**
 * INDEX: the entry point, the only file that starts the server (npm start runs it) and its repeating job.
 * Not here: routes, wiring, logic (that is app.js). Tests import `app` without opening a port or starting
 * the job.
 *
 * The job is the check of the hikes that are not back (MH-24): every minute it raises the alerts and emails
 * the warden. It also runs at start-up, so a server that was down raises, once, what it missed.
 */
import { app, checkOverdueHikes } from './app.js';
import { config } from './config.js';
import { makeRepeater } from './scheduler.js';

const MINUTE_MS = 60 * 1000;

const port = config.port;
const server = app.listen(port, () => console.log(`Server listening on http://localhost:${port}`));

const overdueHikesJob = makeRepeater({
  task: async () => {
    const { overdueRaised, returnedRaised, emailsSent } = await checkOverdueHikes();
    if (overdueRaised + returnedRaised + emailsSent > 0) {
      console.log(`Overdue hikes: ${overdueRaised} alerts raised, ${returnedRaised} returned, ${emailsSent} emails sent.`);
    }
  },
  intervalMs: MINUTE_MS,
  onError: (error) => console.error('The check of the overdue hikes failed:', error),
});
overdueHikesJob.start();

const shutdown = () => {
  overdueHikesJob.stop();
  server.close(() => process.exit(0));
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
