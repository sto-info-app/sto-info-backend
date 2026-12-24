import {
  CustomTrackingSectionNode,
  CustomTrackingTabNode,
} from '../definitions/custom-tracking-definition-tree.service';
import { CustomTrackingConditionAttribute } from '../enums/custom-tracking-condition-attribute.enum';
import { CustomTrackingConditionMatch } from '../enums/custom-tracking-condition-match.enum';
import {
  CustomTrackingCharacterAttributes,
  CustomTrackingCondition,
  CustomTrackingConditionSet,
  CustomTrackingLevelCondition,
  CustomTrackingListedAttribute,
} from './custom-tracking-condition.interface';

/** Which of a Character's columns answers each listed attribute. */
const ATTRIBUTE_COLUMNS: Record<
  CustomTrackingListedAttribute,
  Exclude<keyof CustomTrackingCharacterAttributes, 'level'>
> = {
  [CustomTrackingConditionAttribute.CLASS]: 'classId',
  [CustomTrackingConditionAttribute.FACTION]: 'factionId',
  [CustomTrackingConditionAttribute.ALLEGIANCE]: 'generalFactionId',
  [CustomTrackingConditionAttribute.SPECIES]: 'speciesId',
  [CustomTrackingConditionAttribute.SEX]: 'sexId',
  [CustomTrackingConditionAttribute.RECRUIT_TYPE]: 'recruitTypeId',
};

/**
 * Picks out what conditions test from a Character.
 *
 * @param character - The Character, or anything carrying the same columns.
 * @returns Its tested attributes and nothing else.
 */
export function characterAttributes(
  character: CustomTrackingCharacterAttributes,
): CustomTrackingCharacterAttributes {
  return {
    level: character.level,
    classId: character.classId,
    factionId: character.factionId,
    generalFactionId: character.generalFactionId,
    speciesId: character.speciesId,
    sexId: character.sexId,
    recruitTypeId: character.recruitTypeId,
  };
}

/**
 * Determines whether an item applies to a Character.
 *
 * This is the only statement of the rule. Anything reading Custom Tracking
 * values for a Character has to come through here or through
 * {@link applicableSections}, or it will show what the conditions hide.
 *
 * A Character with no value for an attribute does not meet a condition on it.
 * Neither does one tested against a lookup value that has since been deleted,
 * because no Character can hold it.
 *
 * @param set - The item's conditions, or null where it has none.
 * @param attributes - The Character's, or null for an Account.
 * @returns True when the item should be shown.
 */
export function conditionsMet(
  set: CustomTrackingConditionSet | null | undefined,
  attributes: CustomTrackingCharacterAttributes | null,
): boolean {
  if (!set) {
    return true;
  }

  // Only Characters can have conditions, so nothing should reach this. If
  // something did, hiding it is the answer that cannot leak.
  if (!attributes) {
    return false;
  }

  const isMet = (condition: CustomTrackingCondition): boolean =>
    conditionMet(condition, attributes);

  return set.match === CustomTrackingConditionMatch.ANY
    ? set.conditions.some(isMet)
    : set.conditions.every(isMet);
}

/**
 * Keeps only what applies to one Character.
 *
 * A hidden Section or Tab takes everything inside it. One left with nothing in
 * it by its contents' own conditions goes too, because its bare heading would
 * be a page with nothing on it; one its owner never put anything in stays, as
 * it did before conditions existed.
 *
 * @param sections - The owner's whole hierarchy.
 * @param attributes - The Character's attributes, or null for an Account.
 * @returns The Sections, Tabs and Fields that apply.
 */
export function applicableSections(
  sections: CustomTrackingSectionNode[],
  attributes: CustomTrackingCharacterAttributes | null,
): CustomTrackingSectionNode[] {
  return sections
    .filter(node => conditionsMet(node.section.conditions, attributes))
    .flatMap(node => {
      const tabs = applicableTabs(node.tabs, attributes);

      return wasEmptied(node.tabs, tabs) ? [] : [{ ...node, tabs }];
    });
}

/**
 * Keeps only the Tabs that apply to one Character, with their Fields.
 *
 * @param tabs - Every Tab in a Section.
 * @param attributes - The Character's attributes, or null for an Account.
 * @returns The Tabs that apply.
 */
function applicableTabs(
  tabs: CustomTrackingTabNode[],
  attributes: CustomTrackingCharacterAttributes | null,
): CustomTrackingTabNode[] {
  return tabs
    .filter(node => conditionsMet(node.tab.conditions, attributes))
    .flatMap(node => {
      const fields = node.fields.filter(({ field }) =>
        conditionsMet(field.conditions, attributes),
      );

      return wasEmptied(node.fields, fields) ? [] : [{ ...node, fields }];
    });
}

/**
 * Determines whether conditions took everything out of a group.
 *
 * @param before - What it held.
 * @param after - What is left.
 * @returns True when it held something and now holds nothing.
 */
function wasEmptied(before: unknown[], after: unknown[]): boolean {
  return before.length > 0 && after.length === 0;
}

/**
 * Tests one condition.
 *
 * @param condition - The condition.
 * @param attributes - The Character's attributes.
 * @returns True when the Character meets it.
 */
function conditionMet(
  condition: CustomTrackingCondition,
  attributes: CustomTrackingCharacterAttributes,
): boolean {
  if (condition.attribute === CustomTrackingConditionAttribute.LEVEL) {
    return levelMet(condition, attributes.level);
  }

  const held = attributes[ATTRIBUTE_COLUMNS[condition.attribute]];

  return !!held && condition.valueIds.includes(held);
}

/**
 * Tests a condition on level.
 *
 * @param condition - The condition.
 * @param level - The Character's level, or null where none is recorded.
 * @returns True when the level is within it.
 */
function levelMet(
  condition: CustomTrackingLevelCondition,
  level: number | null,
): boolean {
  return (
    level !== null &&
    level >= (condition.minimum ?? -Infinity) &&
    level <= (condition.maximum ?? Infinity)
  );
}
