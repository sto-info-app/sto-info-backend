import { CustomTrackingConditionAttribute } from '../enums/custom-tracking-condition-attribute.enum';
import { CustomTrackingConditionMatch } from '../enums/custom-tracking-condition-match.enum';

/** The attributes tested against a list of values, which is all but level. */
export type CustomTrackingListedAttribute = Exclude<
  CustomTrackingConditionAttribute,
  CustomTrackingConditionAttribute.LEVEL
>;

/**
 * A condition on level.
 *
 * At least is a minimum alone, at most a maximum alone, and between is both.
 * Both ends are included.
 */
export interface CustomTrackingLevelCondition {
  attribute: CustomTrackingConditionAttribute.LEVEL;
  minimum: number | null;
  maximum: number | null;
}

/** A condition met by any one of several values. */
export interface CustomTrackingListedCondition {
  attribute: CustomTrackingListedAttribute;
  /** Identifiers from the attribute's own lookup table. */
  valueIds: string[];
}

/** One condition, as it is stored. */
export type CustomTrackingCondition =
  CustomTrackingLevelCondition | CustomTrackingListedCondition;

/**
 * Everything deciding which Characters a Section, Tab or Field appears on.
 *
 * Never stored empty: an item with no conditions stores null.
 */
export interface CustomTrackingConditionSet {
  match: CustomTrackingConditionMatch;
  conditions: CustomTrackingCondition[];
}

/** What a caller submits, before it has been checked. */
export interface CustomTrackingConditionSetInput {
  match: CustomTrackingConditionMatch;
  conditions: {
    attribute: CustomTrackingConditionAttribute;
    valueIds?: string[] | null;
    minimum?: number | null;
    maximum?: number | null;
  }[];
}

/**
 * What conditions are tested against.
 *
 * The names are the Character's own columns, so a Character satisfies this as
 * it stands.
 */
export interface CustomTrackingCharacterAttributes {
  level: number | null;
  classId: string;
  factionId: string;
  generalFactionId: string;
  speciesId: string;
  sexId: string;
  recruitTypeId: string | null;
}
