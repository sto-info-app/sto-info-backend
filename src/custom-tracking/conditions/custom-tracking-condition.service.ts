import { BadRequestException, Injectable } from '@nestjs/common';

import { DataSource, EntityTarget, In } from 'typeorm';

import { CharacterClassEntity } from 'src/sto/character/entities/character-class.entity';
import { FactionEntity } from 'src/sto/character/entities/faction.entity';
import { GeneralFactionEntity } from 'src/sto/character/entities/general-faction.entity';
import { RecruitTypeEntity } from 'src/sto/character/entities/recruit-type.entity';
import { SexEntity } from 'src/sto/character/entities/sex.entity';
import { SpeciesEntity } from 'src/sto/character/entities/species.entity';

import { CustomTrackingConditionAttribute } from '../enums/custom-tracking-condition-attribute.enum';
import { CustomTrackingTargetScope } from '../enums/custom-tracking-target-scope.enum';
import {
  CustomTrackingCondition,
  CustomTrackingConditionSet,
  CustomTrackingConditionSetInput,
  CustomTrackingLevelCondition,
  CustomTrackingListedAttribute,
} from './custom-tracking-condition.interface';

/** One condition, as it was submitted. */
type SubmittedCondition = CustomTrackingConditionSetInput['conditions'][number];

/** Where the values of each listed attribute live, and what to call it. */
const LISTED_ATTRIBUTES: Record<
  CustomTrackingListedAttribute,
  { entity: EntityTarget<{ id: string }>; label: string }
> = {
  [CustomTrackingConditionAttribute.CLASS]: {
    entity: CharacterClassEntity,
    label: 'class',
  },
  [CustomTrackingConditionAttribute.FACTION]: {
    entity: FactionEntity,
    label: 'faction',
  },
  [CustomTrackingConditionAttribute.ALLEGIANCE]: {
    entity: GeneralFactionEntity,
    label: 'allegiance',
  },
  [CustomTrackingConditionAttribute.SPECIES]: {
    entity: SpeciesEntity,
    label: 'species',
  },
  [CustomTrackingConditionAttribute.SEX]: { entity: SexEntity, label: 'sex' },
  [CustomTrackingConditionAttribute.RECRUIT_TYPE]: {
    entity: RecruitTypeEntity,
    label: 'recruit type',
  },
};

/**
 * Checking the conditions a user sets before they are stored.
 *
 * The column is JSONB and will accept any shape, so this is what keeps what is
 * in it meaningful. Everything is refused rather than repaired: a condition
 * quietly changed would hide or show something its owner did not ask for.
 */
@Injectable()
export class CustomTrackingConditionService {
  /**
   * Creates an instance of CustomTrackingConditionService.
   *
   * @param _dataSource - Reads the lookup tables conditions refer to.
   */
  constructor(private readonly _dataSource: DataSource) {}

  /**
   * Checks an item's conditions and puts them in the shape they are stored in.
   *
   * @param targetScope - Whether the item describes Accounts or Characters.
   * @param submitted - What was asked for, or null for none.
   * @returns What to store, or null where the item always shows.
   * @throws BadRequestException when a condition could not mean anything.
   */
  async validate(
    targetScope: CustomTrackingTargetScope,
    submitted: CustomTrackingConditionSetInput | null | undefined,
  ): Promise<CustomTrackingConditionSet | null> {
    if (!submitted || submitted.conditions.length === 0) {
      return null;
    }

    if (targetScope !== CustomTrackingTargetScope.CHARACTER) {
      throw new BadRequestException(
        'Conditions can only be set on what you track for characters.',
      );
    }

    const conditions: CustomTrackingCondition[] = [];

    for (const condition of submitted.conditions) {
      conditions.push(await this.check(condition));
    }

    return { match: submitted.match, conditions };
  }

  /**
   * Checks one condition.
   *
   * @param condition - What was submitted.
   * @returns The condition, as it is stored.
   * @throws BadRequestException when it could not mean anything.
   */
  private async check(
    condition: SubmittedCondition,
  ): Promise<CustomTrackingCondition> {
    return condition.attribute === CustomTrackingConditionAttribute.LEVEL
      ? this.checkLevel(condition)
      : this.checkListed(condition.attribute, condition);
  }

  /**
   * Checks a condition on level.
   *
   * @param condition - What was submitted.
   * @returns The condition, as it is stored.
   * @throws BadRequestException when it has no bound, or the bounds cross.
   */
  private checkLevel(
    condition: SubmittedCondition,
  ): CustomTrackingLevelCondition {
    const minimum = condition.minimum ?? null;
    const maximum = condition.maximum ?? null;

    if (condition.valueIds?.length) {
      throw new BadRequestException(
        'A condition on level takes a lowest or highest level, not a list of values.',
      );
    }

    if (minimum === null && maximum === null) {
      throw new BadRequestException(
        'A condition on level needs a lowest level, a highest level or both.',
      );
    }

    if (minimum !== null && maximum !== null && minimum > maximum) {
      throw new BadRequestException(
        'The lowest level in a condition cannot be above the highest.',
      );
    }

    return {
      attribute: CustomTrackingConditionAttribute.LEVEL,
      minimum,
      maximum,
    };
  }

  /**
   * Checks a condition on anything but level.
   *
   * @param attribute - What it tests.
   * @param condition - What was submitted.
   * @returns The condition, as it is stored.
   * @throws BadRequestException when it lists nothing, or something that does
   *   not exist.
   */
  private async checkListed(
    attribute: CustomTrackingListedAttribute,
    condition: SubmittedCondition,
  ): Promise<CustomTrackingCondition> {
    const { entity, label } = LISTED_ATTRIBUTES[attribute];
    const valueIds = [...new Set(condition.valueIds)];

    if ((condition.minimum ?? condition.maximum ?? null) !== null) {
      throw new BadRequestException(
        `A condition on ${label} takes a list of values, not a level.`,
      );
    }

    if (valueIds.length === 0) {
      throw new BadRequestException(
        `A condition on ${label} needs at least one value.`,
      );
    }

    const known = await this._dataSource.manager.count(entity, {
      where: { id: In(valueIds) },
    });

    if (known !== valueIds.length) {
      throw new BadRequestException(
        `A condition on ${label} uses a value that no longer exists. Reload the page and try again.`,
      );
    }

    return { attribute, valueIds };
  }
}
