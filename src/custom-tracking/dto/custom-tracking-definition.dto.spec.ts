import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { CustomTrackingFieldType } from '../enums/custom-tracking-field-type.enum';
import {
  CreateCustomTrackingFieldDto,
  UpdateCustomTrackingFieldDto,
} from './custom-tracking-field.dto';
import {
  CreateCustomTrackingSectionDto,
  UpdateCustomTrackingSectionDto,
} from './custom-tracking-section.dto';
import {
  CreateCustomTrackingTabDto,
  UpdateCustomTrackingTabDto,
} from './custom-tracking-tab.dto';

describe('inherited definition request validation', () => {
  const options = { whitelist: true, forbidNonWhitelisted: true };

  it.each([
    CreateCustomTrackingSectionDto,
    CreateCustomTrackingTabDto,
    CreateCustomTrackingFieldDto,
  ])(
    'preserves create defaults and validates inherited properties for %p',
    async Dto => {
      const dto = plainToInstance(Dto, {
        name: 'Reputation',
        ...(Dto === CreateCustomTrackingFieldDto
          ? { fieldType: CustomTrackingFieldType.INTEGER, configuration: {} }
          : {}),
      });
      expect(await validate(dto, options)).toEqual([]);
      expect(dto.description).toBeNull();
      expect(dto.publiclyVisible).toBe(false);
      expect(dto.conditions).toBeNull();
      dto.name = '';
      expect(
        (await validate(dto, options)).map(error => error.property),
      ).toContain('name');
    },
  );

  it.each([
    UpdateCustomTrackingSectionDto,
    UpdateCustomTrackingTabDto,
    UpdateCustomTrackingFieldDto,
  ])(
    'keeps omitted patch properties distinct from clearing them for %p',
    async Dto => {
      const absent = plainToInstance(Dto, {});
      expect(await validate(absent, options)).toEqual([]);
      expect(absent.name).toBeUndefined();
      expect(absent.description).toBeUndefined();
      expect(absent.publiclyVisible).toBeUndefined();
      expect(absent.conditions).toBeUndefined();
      const clear = plainToInstance(Dto, {
        description: null,
        publiclyVisible: false,
      });
      expect(await validate(clear, options)).toEqual([]);
      expect(clear.description).toBeNull();
      expect(clear.publiclyVisible).toBe(false);
      const invalid = plainToInstance(Dto, {
        name: 'x'.repeat(101),
        publiclyVisible: 'true',
        extra: true,
      });
      expect(
        (await validate(invalid, options)).map(error => error.property),
      ).toEqual(expect.arrayContaining(['name', 'publiclyVisible', 'extra']));
    },
  );

  describe('conditions', () => {
    const problemsWith = async (conditions: unknown): Promise<number> =>
      (
        await validate(
          plainToInstance(UpdateCustomTrackingSectionDto, { conditions }),
          options,
        )
      ).length;
    const level = { attribute: 'LEVEL', minimum: 1, maximum: 65 };
    const listed = {
      attribute: 'CLASS',
      valueIds: ['5f0c1f0e-3a55-4e0c-9d2f-0f6f3f1c2a11'],
    };
    const all = (...conditions: unknown[]): unknown => ({
      match: 'ALL',
      conditions,
    });

    it.each([
      ['a level range', all(level)],
      ['a list of values', { match: 'ANY', conditions: [listed] }],
      ['a level with one end', all({ ...level, maximum: null })],
      ['none at all', all()],
      ['their removal', null],
    ])('accepts %s', async (_name, conditions) => {
      await expect(problemsWith(conditions)).resolves.toBe(0);
    });

    it('checks them on creation as well', async () => {
      const dto = plainToInstance(CreateCustomTrackingTabDto, {
        name: 'Endgame',
        conditions: all({ ...level, maximum: 66 }),
      });

      expect(
        (await validate(dto, options)).map(error => error.property),
      ).toEqual(['conditions']);
    });

    it.each([
      ['something that is not a set', 'ALL'],
      ['an unknown way of matching', { match: 'NONE', conditions: [level] }],
      ['conditions that are not a list', { match: 'ALL', conditions: level }],
      ['an unknown attribute', all({ ...listed, attribute: 'RANK' })],
      ['a value that is no identifier', all({ ...listed, valueIds: ['x'] })],
      ['a level the game does not reach', all({ ...level, maximum: 66 })],
      ['a level below zero', all({ ...level, minimum: -1 })],
      ['a level that is not whole', all({ ...level, minimum: 1.5 })],
      ['more conditions than allowed', all(...new Array(11).fill(level))],
      ['anything it does not know', all({ ...level, negate: true })],
    ])('refuses %s', async (_name, conditions) => {
      await expect(problemsWith(conditions)).resolves.toBe(1);
    });
  });
});
