import { CustomTrackingSectionNode } from '../definitions/custom-tracking-definition-tree.service';
import { CustomTrackingConditionAttribute } from '../enums/custom-tracking-condition-attribute.enum';
import { CustomTrackingConditionMatch } from '../enums/custom-tracking-condition-match.enum';
import { someAttributes } from '../testing/custom-tracking-test.doubles';
import {
  CustomTrackingCondition,
  CustomTrackingConditionSet,
} from './custom-tracking-condition.interface';
import {
  applicableSections,
  characterAttributes,
  conditionsMet,
} from './custom-tracking-condition.utility';

describe('custom tracking conditions', () => {
  const set = (
    conditions: CustomTrackingCondition[],
    match = CustomTrackingConditionMatch.ALL,
  ): CustomTrackingConditionSet => ({ match, conditions });
  const level = (
    minimum: number | null,
    maximum: number | null,
  ): CustomTrackingCondition => ({
    attribute: CustomTrackingConditionAttribute.LEVEL,
    minimum,
    maximum,
  });
  const sex = (...valueIds: string[]): CustomTrackingCondition => ({
    attribute: CustomTrackingConditionAttribute.SEX,
    valueIds,
  });

  it('takes only what is tested from a character', () => {
    expect(
      characterAttributes({ ...someAttributes(), name: 'Kira' } as never),
    ).toEqual(someAttributes());
  });

  describe('conditionsMet', () => {
    it.each([null, undefined])('shows anything with none (%p)', none => {
      expect(conditionsMet(none, someAttributes())).toBe(true);
      expect(conditionsMet(none, null)).toBe(true);
    });

    it('hides anything with conditions from an account', () => {
      expect(conditionsMet(set([level(0, null)]), null)).toBe(false);
    });

    it.each([
      ['at least, below', 49, 50, null, false],
      ['at least, on it', 50, 50, null, true],
      ['at least, above', 65, 50, null, true],
      ['at most, below', 0, null, 10, true],
      ['at most, on it', 10, null, 10, true],
      ['at most, above', 11, null, 10, false],
      ['between, below', 9, 10, 20, false],
      ['between, on the lower end', 10, 10, 20, true],
      ['between, on the upper end', 20, 10, 20, true],
      ['between, above', 21, 10, 20, false],
      ['no level recorded', null, 0, null, false],
    ])('tests level: %s', (_name, held, minimum, maximum, expected) => {
      expect(
        conditionsMet(
          set([level(minimum, maximum)]),
          someAttributes({ level: held }),
        ),
      ).toBe(expected);
    });

    it.each([
      [CustomTrackingConditionAttribute.CLASS, 'tactical'],
      [CustomTrackingConditionAttribute.FACTION, 'starfleet'],
      [CustomTrackingConditionAttribute.ALLEGIANCE, 'federation'],
      [CustomTrackingConditionAttribute.SPECIES, 'human'],
      [CustomTrackingConditionAttribute.SEX, 'female'],
      [CustomTrackingConditionAttribute.RECRUIT_TYPE, 'delta'],
    ] as const)('tests %s against any of several values', (attribute, held) => {
      const met = (...valueIds: string[]): boolean =>
        conditionsMet(set([{ attribute, valueIds }]), someAttributes());

      expect(met('other', held)).toBe(true);
      expect(met('other')).toBe(false);
    });

    it('is not met by a character with no recruit type', () => {
      const recruit: CustomTrackingCondition = {
        attribute: CustomTrackingConditionAttribute.RECRUIT_TYPE,
        valueIds: ['delta'],
      };

      expect(
        conditionsMet(set([recruit]), someAttributes({ recruitTypeId: null })),
      ).toBe(false);
    });

    it.each([
      [CustomTrackingConditionMatch.ALL, true, true, true],
      [CustomTrackingConditionMatch.ALL, true, false, false],
      [CustomTrackingConditionMatch.ANY, true, false, true],
      [CustomTrackingConditionMatch.ANY, false, false, false],
    ])('matches %s of %p and %p as %p', (match, first, second, expected) => {
      const conditions = [
        level(first ? 1 : 66, null),
        sex(second ? 'female' : 'male'),
      ];

      expect(conditionsMet(set(conditions, match), someAttributes())).toBe(
        expected,
      );
    });
  });

  describe('applicableSections', () => {
    const hidden = set([sex('male')]);
    const node = (
      id: string,
      conditions: CustomTrackingConditionSet | null,
      tabs: CustomTrackingSectionNode['tabs'],
    ): CustomTrackingSectionNode =>
      ({ section: { id, conditions }, tabs }) as CustomTrackingSectionNode;
    const tab = (
      id: string,
      conditions: CustomTrackingConditionSet | null,
      fields: [string, CustomTrackingConditionSet | null][],
    ): CustomTrackingSectionNode['tabs'][number] =>
      ({
        tab: { id, conditions },
        fields: fields.map(([fieldId, own]) => ({
          field: { id: fieldId, conditions: own },
          options: [],
        })),
      }) as unknown as CustomTrackingSectionNode['tabs'][number];
    const outline = (sections: CustomTrackingSectionNode[]): unknown =>
      applicableSections(sections, someAttributes()).map(one => [
        one.section.id,
        one.tabs.map(two => [two.tab.id, two.fields.map(f => f.field.id)]),
      ]);

    it('hides everything inside a hidden section, tab or field', () => {
      expect(
        outline([
          node('s1', hidden, [tab('t1', null, [['f1', null]])]),
          node('s2', null, [
            tab('t2', hidden, [['f2', null]]),
            tab('t3', null, [
              ['f3', hidden],
              ['f4', null],
            ]),
          ]),
        ]),
      ).toEqual([['s2', [['t3', ['f4']]]]]);
    });

    it('drops a tab or section its contents’ conditions emptied', () => {
      expect(
        outline([
          node('s1', null, [tab('t1', null, [['f1', hidden]])]),
          node('s2', null, [tab('t2', hidden, [['f2', null]])]),
        ]),
      ).toEqual([]);
    });

    it('keeps a tab or section nothing was ever put in', () => {
      expect(
        outline([
          node('s1', null, []),
          node('s2', null, [tab('t1', null, [])]),
        ]),
      ).toEqual([
        ['s1', []],
        ['s2', [['t1', []]]],
      ]);
    });
  });
});
