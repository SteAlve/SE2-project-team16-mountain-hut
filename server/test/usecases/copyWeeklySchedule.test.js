import { describe, expect, it } from 'vitest';
import { ConflictError, ForbiddenError, UnprocessableError, ValidationError } from '../../src/domain/errors.js';
import { makeCopyWeeklySchedule } from '../../src/usecases/copyWeeklySchedule.js';

const employee = { id: 1, role: 'EMPLOYEE' };
const HUT_TIME_ZONE = 'Europe/Rome';
const input = {
  user: employee,
  sourceStart: '2090-11-04',
  destinationIntervals: [
    { from: '2090-11-18', to: '2090-12-01' },
    { from: '2090-12-16', to: '2090-12-22' },
  ],
};

// The use case with the day of the hut fixed: by default before every destination of `input`.
const makeCopy = (slots, today = '2090-11-10') => makeCopyWeeklySchedule({
  slots,
  clock: {
    today: (timeZone) => {
      expect(timeZone).toBe(HUT_TIME_ZONE);
      return today;
    },
  },
  hutTimeZone: HUT_TIME_ZONE,
});

describe('copyWeeklySchedule', () => {
  it('requires staff access and forwards all destination intervals to the dao', async () => {
    let received;
    const copyScheduleIntervals = async (value) => {
      received = value;
      return { copiedSlots: 6, replacedSlots: 0 };
    };
    const copy = makeCopy({ copyScheduleIntervals });

    await expect(copy(input)).resolves.toEqual({ copiedSlots: 6, replacedSlots: 0 });
    expect(received).toEqual({
      sourceStart: input.sourceStart,
      destinationIntervals: input.destinationIntervals,
    });
  });

  it('rejects a hiker before calling the dao', async () => {
    let called = false;
    const copy = makeCopy({ copyScheduleIntervals: async () => { called = true; } });

    await expect(copy({ ...input, user: { id: 2, role: 'HIKER' } })).rejects.toBeInstanceOf(ForbiddenError);
    expect(called).toBe(false);
  });

  it.each([
    ['INVALID_DESTINATION_INTERVAL', ValidationError],
    ['OVERLAPPING_WEEKS', ValidationError],
    ['EMPTY_SOURCE_WEEK', ValidationError],
  ])('maps %s to a validation error', async (code, ErrorType) => {
    const error = Object.assign(new RangeError('invalid schedule'), { code });
    const copy = makeCopy({ copyScheduleIntervals: async () => { throw error; } });

    await expect(copy(input)).rejects.toBeInstanceOf(ErrorType);
  });

  it('maps a destination booking to a conflict with its stable code', async () => {
    const error = Object.assign(new RangeError('A destination period contains bookings.'), {
      code: 'WEEK_HAS_BOOKINGS',
    });
    const copy = makeCopy({ copyScheduleIntervals: async () => { throw error; } });

    await expect(copy(input)).rejects.toMatchObject({
      name: ConflictError.name,
      code: 'WEEK_HAS_BOOKINGS',
    });
  });

  // PO clarification #61 (#208): only periods whose first day at 00:00 is still to come.
  it.each([
    ['starts today', '2090-11-18'],
    ['started yesterday', '2090-11-19'],
    ['ended', '2090-12-02'],
  ])('rejects a destination that %s, before calling the dao', async (_, today) => {
    let called = false;
    const copy = makeCopy({ copyScheduleIntervals: async () => { called = true; } }, today);

    const error = await copy(input).catch((e) => e);
    expect(error).toBeInstanceOf(UnprocessableError);
    expect(error).toMatchObject({ code: 'WEEK_STARTED' });
    expect(called).toBe(false);
  });

  it('copies into a destination that starts tomorrow', async () => {
    const copy = makeCopy({ copyScheduleIntervals: async () => ({ copiedSlots: 3, replacedSlots: 0 }) }, '2090-11-17');

    await expect(copy(input)).resolves.toEqual({ copiedSlots: 3, replacedSlots: 0 });
  });
});
