import { MigrationInterface, QueryRunner } from 'typeorm';

/** The three levels of a Custom Tracking hierarchy. */
const DEFINITION_TABLES = [
  '"sto_info_app"."custom_tracking_section"',
  '"sto_info_app"."custom_tracking_tab"',
  '"sto_info_app"."custom_tracking_field"',
] as const;

/**
 * Lets a Section, Tab or Field say which characters it appears on (sc-1562).
 *
 * One nullable column on each, with no default to fill in. Null means the item
 * always shows, so everything already built behaves as it did, and code that
 * has never heard of the column is unaffected by it.
 */
export class AddCustomTrackingConditions1799300000000 implements MigrationInterface {
  name = 'AddCustomTrackingConditions1799300000000';

  /**
   * Adds the column to each table.
   *
   * @param queryRunner - The TypeORM query runner.
   */
  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of DEFINITION_TABLES) {
      await queryRunner.query(`ALTER TABLE ${table} ADD "conditions" jsonb`);
    }
  }

  /**
   * Takes the column away again.
   *
   * Everything a condition was hiding shows again, because no recorded value
   * was ever removed. That includes publicly, for items marked public.
   *
   * @param queryRunner - The TypeORM query runner.
   */
  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of DEFINITION_TABLES) {
      await queryRunner.query(`ALTER TABLE ${table} DROP COLUMN "conditions"`);
    }
  }
}
