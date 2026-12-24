/**
 * What a condition can test about a Character.
 *
 * Stored in the condition itself, so a name here must never be reused for
 * something else.
 */
export enum CustomTrackingConditionAttribute {
  CLASS = 'CLASS',
  LEVEL = 'LEVEL',
  FACTION = 'FACTION',
  /** The general faction: Federation, Klingon or Undecided. */
  ALLEGIANCE = 'ALLEGIANCE',
  SPECIES = 'SPECIES',
  SEX = 'SEX',
  RECRUIT_TYPE = 'RECRUIT_TYPE',
}
