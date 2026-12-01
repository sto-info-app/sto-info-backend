import process from 'node:process';

import base from './stryker.config.mjs';

/**
 * Files mutated against only their own specs, in a pass of their own after a
 * shard's chunks (scripts/mutation-shards.mjs), mapped to those specs.
 *
 * Stryker gives a chunk's dry run every spec that imports a mutated file,
 * however indirectly. These files reach most of the suite through DTO
 * validators: on 1 December 2026 calendar-date.utility.ts was related to 374
 * of 667 specs and is-calendar-date.constraint.ts to 361. A chunk holding
 * either ran ~7,400 tests in one Jest process, which crashed the 6GB test
 * runner every week, so the chunk never finished.
 *
 * Add a file here when its chunk's dry run crashes, and give it specs that
 * test it directly: its mutants are then killed or not by those alone.
 * `npx jest --listTests --findRelatedTests <file>` shows how many specs a
 * file reaches.
 */
export const ownSpecFiles = {
  'src/shared/utilities/calendar-date.utility.ts': [
    'src/shared/utilities/calendar-date.utility.spec.ts',
  ],
  'src/shared/utilities/is-calendar-date.constraint.ts': [
    'src/shared/utilities/is-calendar-date.constraint.spec.ts',
  ],
};

/**
 * Set by the shard script for the own-specs pass: a Jest testRegex matching
 * only the specs listed above for the files being mutated.
 */
const onlySpecs = process.env.STRYKER_TEST_REGEX;

/**
 * Config for one shard of the weekly full mutation run
 * (scripts/mutation-shards.mjs). It is stryker.config.mjs with these changes:
 *
 * - No break threshold: a shard holds only part of the mutate set, so the
 *   merge job applies the threshold to the combined score instead.
 * - A 6GB test runner heap instead of 8GB. The 8GB in the base config is for
 *   a dry run over the whole mutate set. On a 16GB runner the parent and the
 *   TypeScript checker take up to 3GB each (NODE_OPTIONS in the workflow),
 *   and a process uses more memory than its heap: at 8GB here four shards
 *   lost their runner on 27 November 2026, and none has at 6GB since.
 * - In the own-specs pass, Jest runs only the listed specs, and Stryker does
 *   not add the specs related to the mutated files.
 */
export default {
  ...base,
  testRunnerNodeArgs: [
    ...base.testRunnerNodeArgs.filter(
      arg => !arg.startsWith('--max-old-space-size='),
    ),
    '--max-old-space-size=6144',
  ],
  ...(onlySpecs
    ? {
        jest: {
          ...base.jest,
          enableFindRelatedTests: false,
          config: { testRegex: onlySpecs },
        },
      }
    : {}),
  thresholds: { ...base.thresholds, break: null },
};
