import { jest } from '@jest/globals';
import { DataSource } from 'typeorm';

import { CharacterClassEntity } from 'src/sto/character/entities/character-class.entity';
import { FactionEntity } from 'src/sto/character/entities/faction.entity';
import { GeneralFactionEntity } from 'src/sto/character/entities/general-faction.entity';
import { RecruitTypeEntity } from 'src/sto/character/entities/recruit-type.entity';
import { SexEntity } from 'src/sto/character/entities/sex.entity';
import { SpeciesEntity } from 'src/sto/character/entities/species.entity';

import { CustomTrackingConditionAttribute } from '../enums/custom-tracking-condition-attribute.enum';
import { CustomTrackingConditionMatch } from '../enums/custom-tracking-condition-match.enum';
import { CustomTrackingTargetScope } from '../enums/custom-tracking-target-scope.enum';
import {
  CustomTrackingConditionSet,
  CustomTrackingConditionSetInput,
} from './custom-tracking-condition.interface';
import { CustomTrackingConditionService } from './custom-tracking-condition.service';

describe('CustomTrackingConditionService', () => {
  let service: CustomTrackingConditionService;
  let count: jest.Mock<(...args: unknown[]) => Promise<number>>;

  const level = CustomTrackingConditionAttribute.LEVEL as const;

  beforeEach(() => {
    count = jest
      .fn<(...args: unknown[]) => Promise<number>>()
      .mockResolvedValue(1);
    service = new CustomTrackingConditionService({
      manager: { count },
    } as unknown as DataSource);
  });

  const validate = (
    ...conditions: CustomTrackingConditionSetInput['conditions']
  ): Promise<CustomTrackingConditionSet | null> =>
    service.validate(CustomTrackingTargetScope.CHARACTER, {
      match: CustomTrackingConditionMatch.ANY,
      conditions,
    });

  it.each([null, undefined])(
    'stores nothing where there are none (%p)',
    async none => {
      await expect(
        service.validate(CustomTrackingTargetScope.ACCOUNT, none),
      ).resolves.toBeNull();
    },
  );

  it('stores an empty list as none', async () => {
    await expect(validate()).resolves.toBeNull();
  });

  it('refuses them on something tracked for accounts', async () => {
    await expect(
      service.validate(CustomTrackingTargetScope.ACCOUNT, {
        match: CustomTrackingConditionMatch.ALL,
        conditions: [{ attribute: level, minimum: 1 }],
      }),
    ).rejects.toThrow(/only be set on what you track for characters/);
  });

  it('stores a level range with both its ends written out', async () => {
    await expect(
      validate(
        { attribute: level, minimum: 50 },
        { attribute: level, maximum: 10 },
        { attribute: level, minimum: 20, maximum: 20 },
      ),
    ).resolves.toEqual({
      match: CustomTrackingConditionMatch.ANY,
      conditions: [
        { attribute: level, minimum: 50, maximum: null },
        { attribute: level, minimum: null, maximum: 10 },
        { attribute: level, minimum: 20, maximum: 20 },
      ],
    });
  });

  it.each([
    ['no bound', {}, /needs a lowest level/],
    ['crossed bounds', { minimum: 20, maximum: 10 }, /cannot be above/],
    ['a list of values', { minimum: 1, valueIds: ['a'] }, /not a list/],
  ])('refuses a level condition with %s', async (_name, rest, message) => {
    await expect(validate({ attribute: level, ...rest })).rejects.toThrow(
      message,
    );
  });

  it.each([
    [CustomTrackingConditionAttribute.CLASS, CharacterClassEntity],
    [CustomTrackingConditionAttribute.FACTION, FactionEntity],
    [CustomTrackingConditionAttribute.ALLEGIANCE, GeneralFactionEntity],
    [CustomTrackingConditionAttribute.SPECIES, SpeciesEntity],
    [CustomTrackingConditionAttribute.SEX, SexEntity],
    [CustomTrackingConditionAttribute.RECRUIT_TYPE, RecruitTypeEntity],
  ])('looks %s values up in their own table', async (attribute, entity) => {
    await expect(
      validate({ attribute, valueIds: ['value-1', 'value-1'] }),
    ).resolves.toEqual({
      match: CustomTrackingConditionMatch.ANY,
      conditions: [{ attribute, valueIds: ['value-1'] }],
    });
    expect(count).toHaveBeenCalledWith(entity, expect.anything());
  });

  it.each([
    ['no values', {}, /at least one value/],
    ['an empty list', { valueIds: [] }, /at least one value/],
    ['a level', { valueIds: ['value-1'], maximum: 5 }, /not a level/],
    [
      'a value that does not exist',
      { valueIds: ['value-1', 'gone'] },
      /no longer exists/,
    ],
  ])('refuses a listed condition with %s', async (_name, rest, message) => {
    await expect(
      validate({ attribute: CustomTrackingConditionAttribute.CLASS, ...rest }),
    ).rejects.toThrow(message);
  });
});
