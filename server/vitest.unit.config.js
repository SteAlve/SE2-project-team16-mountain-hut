import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'test/usecases/*.test.js',
      'test/domain/menu.test.js',
      'test/domain/bookingCancelledEmail.test.js',
      'test/domain/hike.test.js',
      'test/domain/hikeParty.test.js',
      'test/domain/finishHike.test.js',
      'test/domain/hikeRegisteredEmail.test.js',
      'test/domain/overdueHike.test.js',
      'test/domain/hikeAlertEmails.test.js',
      'test/scheduler.test.js',
      'test/dto/hikes.test.js',
      'test/dto/cancelBooking.test.js',
      'test/dto/menus.test.js',
      'test/domain/monitorOccupancy.test.js',
      'test/clientPages.test.js',
    ],
    fileParallelism: false,
  },
});
