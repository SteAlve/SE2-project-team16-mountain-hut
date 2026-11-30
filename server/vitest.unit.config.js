import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'test/usecases/*.test.js',
      'test/domain/bookingCancelledEmail.test.js',
      'test/domain/hike.test.js',
      'test/domain/hikeRegisteredEmail.test.js',
      'test/dto/hikes.test.js',
      'test/dto/cancelBooking.test.js',
    ],
    fileParallelism: false,
  },
});
