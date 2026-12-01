import { Validate, validateSync, ValidationArguments } from 'class-validator';

import { IsCalendarDateConstraint } from './is-calendar-date.constraint';

/**
 * The weekly full mutation run tests this file against this spec alone
 * (`ownSpecFiles` in stryker.shard.config.mjs), because it reaches most of
 * the suite through DTO validators. So it has to kill the constraint's
 * mutants by itself, not lean on the DTO specs.
 */
describe('IsCalendarDateConstraint', () => {
  const constraint = new IsCalendarDateConstraint();

  it.each([
    ['an ordinary date', '2026-09-04'],
    ['a leap day', '2028-02-29'],
  ])('accepts %s', (_description, value) => {
    expect(constraint.validate(value)).toBe(true);
  });

  it.each([
    ['a day the month does not have', '2026-02-30'],
    ['a full instant', '2026-09-04T00:00:00Z'],
    ['an empty string', ''],
    ['a number', 20260904],
    ['nothing', undefined],
  ])('refuses %s', (_description, value) => {
    expect(constraint.validate(value)).toBe(false);
  });

  it('names the property and the shape it needs', () => {
    expect(
      constraint.defaultMessage({
        property: 'startsOn',
        value: '2026-02-30',
      } as ValidationArguments),
    ).toBe('startsOn must be a date that exists, written as YYYY-MM-DD.');
  });

  describe('as a class-validator constraint', () => {
    class Example {
      @Validate(IsCalendarDateConstraint)
      startsOn!: unknown;
    }

    const errorsFor = (value: unknown) =>
      validateSync(Object.assign(new Example(), { startsOn: value }));

    it('passes a real date', () => {
      expect(errorsFor('2026-09-04')).toEqual([]);
    });

    it('fails a day that does not exist under its own name, with its message', () => {
      const [error] = errorsFor('2026-04-31');

      expect(error.property).toBe('startsOn');
      expect(error.constraints).toEqual({
        isCalendarDate:
          'startsOn must be a date that exists, written as YYYY-MM-DD.',
      });
    });
  });
});
