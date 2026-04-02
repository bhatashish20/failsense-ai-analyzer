import { sql } from 'drizzle-orm';
import {
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgSchema,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import type { DicebearStyleId } from '../../shared/dicebearStyles.js';
import type { ProfileAvatarMode } from '../../shared/profileAvatar.js';
import type { ThemeId } from '../../shared/theme.js';

export const uiTests = pgSchema('ui_tests');
export const uiTestsLegacy = pgSchema('ui_tests_legacy');
export const apiTestsSchema = pgSchema('api_tests');

export const labels = pgTable(
  'labels',
  {
    name: varchar({ length: 100 }).notNull(),
    uid: uuid().default(sql`uuid_generate_v4()`).primaryKey().notNull(),
  },
  (table) => [unique('labels_name_key').on(table.name)],
);

export const uiTestResults = pgTable(
  'ui_test_results',
  {
    id: serial().primaryKey().notNull(),
    timeOfTestRun: timestamp('time_of_test_run', { mode: 'string' }),
    environment: varchar({ length: 30 }),
    typeOfRun: varchar('type_of_run', { length: 30 }),
    testSuite: varchar('test_suite', { length: 240 }),
    testSubSuite: varchar('test_sub_suite', { length: 240 }),
    testProduct: varchar('test_product', { length: 240 }),
    testClass: varchar('test_class', { length: 240 }),
    testName: varchar('test_name', { length: 300 }),
    testLevel: varchar('test_level', { length: 30 }),
    dataInteraction: varchar('data_interaction', { length: 30 }),
    hasDataOrEnvironmentTestBlocker: boolean(
      'has_data_or_environment_test_blocker',
    ),
    testBlockerTicketCreationDate: timestamp(
      'test_blocker_ticket_creation_date',
      { mode: 'string' },
    ),
    testBlockerTicketUrl: varchar('test_blocker_ticket_url', { length: 1000 }),
    duration: numeric(),
    passed: boolean(),
    finalAttempt: boolean('final_attempt'),
    failedMethodClass: varchar('failed_method_class', { length: 300 }),
    failedMethod: varchar('failed_method', { length: 300 }),
    failureMessage: varchar('failure_message', { length: 600 }),
    failureScreenshot: varchar('failure_screenshot', { length: 1000 }),
    expectedScreenshot: varchar('expected_screenshot', { length: 1000 }),
    testLog: varchar('test_log', { length: 1000 }),
    urlAtTimeOfFailure: varchar('url_at_time_of_failure', { length: 1000 }),
    threadCountMethods: integer('thread_count_methods'),
    forkCount: integer('fork_count'),
    batchTime: timestamp('batch_time', { mode: 'string' }),
    htmlSnapshot: varchar('html_snapshot', { length: 1000 }),
    assignedTo: varchar('assigned_to'),
    rootCause: varchar('root_cause'),
    markAsReviewed: boolean('mark_as_reviewed').default(false),
    sdetTask: varchar('sdet_task'),
    rAndDTask: varchar('r_and_d_task'),
    notes: text(),
    manager: varchar(),
    sdetTaskStatus: varchar('sdet_task_status'),
    rAndDTaskStatus: varchar('r_and_d_task_status'),
    customException: varchar('custom_exception', { length: 300 }),
    loggedInUser: varchar('logged_in_user'),
  },
  (table) => [
    index().using(
      'btree',
      table.batchTime.asc().nullsLast().op('timestamp_ops'),
    ),
    index().using('btree', table.finalAttempt.asc().nullsLast().op('bool_ops')),
    index().using('btree', table.passed.asc().nullsLast().op('bool_ops')),
    index().using(
      'btree',
      table.testName.asc().nullsLast().op('text_ops'),
      table.timeOfTestRun.asc().nullsLast().op('timestamp_ops'),
    ),
    index().using('btree', table.typeOfRun.asc().nullsLast().op('text_ops')),
  ],
);

export const managers = pgTable('managers', {
  name: varchar({ length: 100 }).notNull(),
  uid: uuid().default(sql`uuid_generate_v4()`).primaryKey().notNull(),
  /** Slack member ID (e.g. U01ABC…) for <@…> mentions in FIOE / alerts */
  slackMemberId: varchar('slack_member_id', { length: 32 }),
});

/** Stored in `user_preferences.preferences` (jsonb). Keys are optional; validate on write. */
export type UserPreferencesJson = {
  theme?: ThemeId;
  showHolidays?: boolean;
  displayTimeZone?: string | null;
  /** S3 object key under the configured profile-avatars prefix. */
  profilePictureKey?: string | null;
  profileAvatarMode?: ProfileAvatarMode;
  /** Used when `profileAvatarMode` is `generated`. */
  profileAvatarGeneratedStyle?: DicebearStyleId;
  /**
   * Overrides the default seed (user id / email) for DiceBear. Null = account default.
   */
  profileAvatarDicebearSeed?: string | null;
  /**
   * Raw SVG markup pasted from DiceBear (etc.). When set with `generated` mode, shown instead of library render.
   */
  profileAvatarCustomSvg?: string | null;
  /** Face tone (`baseColor`), hex without `#` (DiceBear generated style). */
  profileAvatarGeneratedBaseColor?: string | null;
  /** DiceBear core canvas background: 6-digit hex without `#`. */
  profileAvatarGeneratedBackgroundColor?: string | null;
  /** `mouth` shape id. */
  profileAvatarGeneratedMouth?: string | null;
  /** `mouthColor` preset hex without `#`. */
  profileAvatarGeneratedMouthColor?: string | null;
  /** `eyes` style id. */
  profileAvatarGeneratedEyes?: string | null;
  /** `eyesColor` preset hex without `#`. */
  profileAvatarGeneratedEyesColor?: string | null;
  /** `eyebrows` style id. */
  profileAvatarGeneratedEyebrows?: string | null;
  /** `eyebrowsColor` preset hex without `#`. */
  profileAvatarGeneratedEyebrowsColor?: string | null;
  /** `hair` style id (e.g. `full`, `pixie`). */
  profileAvatarGeneratedHair?: string | null;
  /** `hairColor` preset hex without `#`. */
  profileAvatarGeneratedHairColor?: string | null;
  profileAvatarGeneratedShirt?: string | null;
  profileAvatarGeneratedShirtColor?: string | null;
  profileAvatarGeneratedFacialHair?: string | null;
  profileAvatarGeneratedFacialHairColor?: string | null;
  profileAvatarGeneratedGlasses?: string | null;
  profileAvatarGeneratedGlassesColor?: string | null;
  profileAvatarGeneratedEarrings?: string | null;
  profileAvatarGeneratedEarringColor?: string | null;
  /** Solid `#rrggbb` background for initials mode; `null` = default green gradient. */
  profileAvatarInitialsColor?: string | null;
};

export const userPreferences = pgTable('user_preferences', {
  cognitoSub: varchar('cognito_sub', { length: 128 }).primaryKey().notNull(),
  preferences: jsonb('preferences')
    .$type<UserPreferencesJson>()
    .notNull()
    .default(sql`'{}'::jsonb`),
  createdAt: timestamp('created_at', { mode: 'string', withTimezone: true })
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string', withTimezone: true })
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
});

export const products = pgTable(
  'products',
  {
    name: varchar({ length: 100 }).notNull(),
    slug1: varchar('slug_1', { length: 100 }),
    slug2: varchar('slug_2', { length: 100 }),
    managerUid: uuid('manager_uid'),
    uid: uuid().default(sql`uuid_generate_v4()`).primaryKey().notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.managerUid],
      foreignColumns: [managers.uid],
      name: 'products_manager_uid_fkey',
    }).onDelete('set null'),
  ],
);

export const pgmigrations = pgTable('pgmigrations', {
  id: serial().primaryKey().notNull(),
  name: varchar({ length: 255 }).notNull(),
  runOn: timestamp('run_on', { mode: 'string' }).notNull(),
});

export const coursesOfAction = pgTable('courses_of_action', {
  name: varchar({ length: 200 }).notNull(),
  uid: uuid().default(sql`uuid_generate_v4()`).primaryKey().notNull(),
});

export const uiTestInfo = pgTable(
  'ui_test_info',
  {
    id: serial().primaryKey().notNull(),
    client: varchar({ length: 60 }),
    testSuite: varchar('test_suite', { length: 240 }),
    testSubSuite: varchar('test_sub_suite', { length: 240 }),
    testProduct: varchar('test_product', { length: 240 }),
    testClass: varchar('test_class', { length: 240 }),
    testName: varchar('test_name', { length: 300 }),
    isIgnored: boolean('is_ignored'),
    testDescription: varchar('test_description', { length: 600 }),
    manualTestIds: varchar('manual_test_ids', { length: 120 }),
    testLevel: varchar('test_level', { length: 30 }),
    dataInteraction: varchar('data_interaction', { length: 30 }),
    isWhitelisted: boolean('is_whitelisted'),
    runsInProduction: boolean('runs_in_production'),
    hasDataOrEnvironmentTestBlocker: boolean(
      'has_data_or_environment_test_blocker',
    ),
    testBlockerTicketCreationDate: timestamp(
      'test_blocker_ticket_creation_date',
      { mode: 'string' },
    ),
    testBlockerTicketUrl: varchar('test_blocker_ticket_url', { length: 1000 }),
    executiveFocusDescription: varchar('executive_focus_description', {
      length: 120,
    }),
    executiveFocusInitialRelease: varchar('executive_focus_initial_release', {
      length: 60,
    }),
    executiveFocusLatestRelease: varchar('executive_focus_latest_release', {
      length: 60,
    }),
    createdAt: timestamp('created_at', { mode: 'string' }),
    whitelistedAt: timestamp('whitelisted_at', { mode: 'string' }),
    verticals: varchar({ length: 300 }),
    managerName: varchar('manager_name'),
  },
  (table) => [
    index().using(
      'btree',
      table.isWhitelisted.asc().nullsLast().op('bool_ops'),
    ),
    index().using('btree', table.testName.asc().nullsLast().op('text_ops')),
    index().using('btree', table.testProduct.asc().nullsLast().op('text_ops')),
    index().using('btree', table.testSubSuite.asc().nullsLast().op('text_ops')),
    index().using('btree', table.testSuite.asc().nullsLast().op('text_ops')),
    unique('ui_test_info_test_name_key').on(table.testName),
  ],
);

export const apiTestInfo = pgTable(
  'api_test_info',
  {
    id: serial().primaryKey().notNull(),
    client: varchar({ length: 60 }),
    testFileName: varchar('test_file_name', { length: 60 }),
    testName: varchar('test_name', { length: 300 }),
    isIgnored: boolean('is_ignored'),
    dataInteraction: varchar('data_interaction', { length: 30 }),
    runsInProduction: boolean('runs_in_production'),
    createdAt: timestamp('created_at', { mode: 'string' }),
    testDescription: varchar('test_description', { length: 600 }),
    testLevel: varchar('test_level', { length: 30 }),
    suite: varchar({ length: 100 }),
    component: varchar({ length: 100 }),
    product: varchar({ length: 100 }),
  },
  (table) => [
    index().using('btree', table.testName.asc().nullsLast().op('text_ops')),
    unique('api_test_info_test_name_key').on(table.testName),
  ],
);

export const apiTestResults = pgTable(
  'api_test_results',
  {
    id: serial().primaryKey().notNull(),
    batchTime: timestamp('batch_time', { mode: 'string' }),
    environment: varchar({ length: 30 }),
    typeOfRun: varchar('type_of_run', { length: 30 }),
    testFileName: varchar('test_file_name', { length: 120 }),
    testName: varchar('test_name', { length: 300 }),
    timeOfTestRun: timestamp('time_of_test_run', { mode: 'string' }),
    timeOfTestRunEpoch: numeric('time_of_test_run_epoch'),
    duration: numeric(),
    passed: boolean(),
    failureMessage: varchar('failure_message', { length: 300 }),
    endpoint: varchar({ length: 300 }),
    requestPayload: varchar('request_payload', { length: 1200 }),
    responseStatusCode: integer('response_status_code'),
    responseBody: varchar('response_body', { length: 6000 }),
    finalAttempt: boolean('final_attempt'),
    assignedTo: varchar('assigned_to'),
    rootCause: varchar('root_cause'),
    markAsReviewed: boolean('mark_as_reviewed').default(false),
    sdetTask: varchar('sdet_task'),
    rAndDTask: varchar('r_and_d_task'),
    notes: text(),
    manager: varchar(),
    sdetTaskStatus: varchar('sdet_task_status'),
    rAndDTaskStatus: varchar('r_and_d_task_status'),
  },
  (table) => [
    index().using(
      'btree',
      table.batchTime.asc().nullsLast().op('timestamp_ops'),
    ),
    index().using('btree', table.passed.asc().nullsLast().op('bool_ops')),
    index().using(
      'btree',
      table.testName.asc().nullsLast().op('text_ops'),
      table.timeOfTestRun.asc().nullsLast().op('timestamp_ops'),
    ),
    index().using('btree', table.typeOfRun.asc().nullsLast().op('text_ops')),
  ],
);

// ui_tests schema tables

export const uiTestsSchemaFailureGroupings = uiTests.table(
  'failure_groupings',
  {
    description: varchar({ length: 500 }).notNull(),
    uid: uuid().default(sql`uuid_generate_v4()`).primaryKey().notNull(),
  },
);

export const uiTestsSchemaTestBatches = uiTests.table(
  'test_batches',
  {
    startTime: timestamp('start_time', {
      mode: 'string',
      withTimezone: true,
    }).notNull(),
    environment: varchar({ length: 50 }),
    typeOfRun: varchar('type_of_run', { length: 50 }),
    uid: uuid().default(sql`uuid_generate_v4()`).primaryKey().notNull(),
    testCount: integer('test_count').default(0),
    branch: varchar({ length: 200 }),
    visibleInReporting: boolean('visible_in_reporting').default(true).notNull(),
    concurrencyLimit: integer('concurrency_limit'),
  },
  (table) => [
    index().using('btree', table.branch.asc().nullsLast().op('text_ops')),
    index().using('btree', table.environment.asc().nullsLast().op('text_ops')),
    index().using(
      'btree',
      table.startTime.asc().nullsLast().op('timestamptz_ops'),
    ),
    index().using('btree', table.testCount.asc().nullsLast().op('int4_ops')),
  ],
);

export const uiTestsSchemaTestInfo = uiTests.table(
  'test_info',
  {
    uid: uuid().default(sql`uuid_generate_v4()`).primaryKey().notNull(),
    momenticUid: varchar('momentic_uid', { length: 100 }).notNull(),
    testName: varchar('test_name', { length: 300 }).notNull(),
    description: varchar({ length: 1000 }),
    suite: varchar({ length: 100 }),
    component: varchar({ length: 100 }),
    product: varchar({ length: 100 }),
    path: varchar({ length: 500 }),
    branch: varchar({ length: 5000 }).notNull(),
    createdAt: timestamp('created_at', { mode: 'string' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: timestamp('updated_at', { mode: 'string' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    active: boolean().default(true).notNull(),
    totalSteps: integer('total_steps'),
  },
  (table) => [
    index().using('btree', table.momenticUid.asc().nullsLast().op('text_ops')),
    index().using('btree', table.branch.asc().nullsLast().op('text_ops')),
    index().using('btree', table.active.asc().nullsLast().op('bool_ops')),
    index().using('btree', table.product.asc().nullsLast().op('text_ops')),
    index().using('btree', table.suite.asc().nullsLast().op('text_ops')),
    index().using('btree', table.testName.asc().nullsLast().op('text_ops')),
  ],
);

export const uiTestsSchemaTestLabels = uiTests.table(
  'test_labels',
  {
    testUid: uuid('test_uid').notNull(),
    labelUid: uuid('label_uid').notNull(),
  },
  (table) => [
    index().using('btree', table.testUid.asc().nullsLast().op('text_ops')),
    foreignKey({
      columns: [table.testUid],
      foreignColumns: [uiTestsSchemaTestInfo.uid],
      name: 'test_labels_test_uid_fkey',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.labelUid],
      foreignColumns: [labels.uid],
      name: 'test_labels_label_uid_fkey',
    }).onDelete('cascade'),
    primaryKey({
      columns: [table.testUid, table.labelUid],
      name: 'test_labels_pkey',
    }),
  ],
);

export const uiTestsSchemaTestResults = uiTests.table(
  'test_results',
  {
    testUid: uuid('test_uid').notNull(),
    startTime: timestamp('start_time', { mode: 'string', withTimezone: true }),
    endTime: timestamp('end_time', { mode: 'string', withTimezone: true }),
    queuedTime: timestamp('queued_time', {
      mode: 'string',
      withTimezone: true,
    }),
    dispatchedAt: timestamp('dispatched_at', {
      mode: 'string',
      withTimezone: true,
    }),
    passed: boolean(),
    failureSummary: varchar('failure_summary', { length: 5000 }),
    failureRootCause: varchar('failure_root_cause', { length: 5000 }),
    momenticUrl: varchar('momentic_url', { length: 500 }),
    traceUrl: varchar('trace_url', { length: 500 }),
    videoUrl: varchar('video_url', { length: 500 }),
    sdetTask: varchar('sdet_task', { length: 100 }),
    sdetTaskStatus: varchar('sdet_task_status', { length: 100 }),
    rAndDTask: varchar('r_and_d_task', { length: 100 }),
    rAndDTaskStatus: varchar('r_and_d_task_status', { length: 100 }),
    notes: text(),
    managerUid: uuid('manager_uid'),
    batchUid: uuid('batch_uid'),
    uid: uuid().default(sql`uuid_generate_v4()`).primaryKey().notNull(),
    assignedTo: varchar('assigned_to', { length: 100 }),
    markAsReviewed: boolean('mark_as_reviewed').default(false),
    rootCause: varchar('root_cause', { length: 100 }),
    stepCompleted: integer('step_completed'),
    totalSteps: integer('total_steps'),
  },
  (table) => [
    index().using('btree', table.passed.asc().nullsLast().op('bool_ops')),
    index().using(
      'btree',
      table.queuedTime.asc().nullsLast().op('timestamptz_ops'),
    ),
    index().using(
      'btree',
      table.startTime.asc().nullsLast().op('timestamptz_ops'),
    ),
    index().using(
      'btree',
      table.dispatchedAt.asc().nullsLast().op('timestamptz_ops'),
    ),
    index().using(
      'btree',
      table.endTime.asc().nullsLast().op('timestamptz_ops'),
    ),
    index().using('btree', table.testUid.asc().nullsLast().op('text_ops')),
    foreignKey({
      columns: [table.testUid],
      foreignColumns: [uiTestsSchemaTestInfo.uid],
      name: 'test_results_test_uid_fkey',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.managerUid],
      foreignColumns: [managers.uid],
      name: 'test_results_manager_uid_fkey',
    }).onDelete('set null'),
    foreignKey({
      columns: [table.batchUid],
      foreignColumns: [uiTestsSchemaTestBatches.uid],
      name: 'test_results_batch_uid_fkey',
    }).onDelete('set null'),
  ],
);

export const uiTestsSchemaTestResultsFailureGroupings = uiTests.table(
  'test_results_failure_groupings',
  {
    failureGroupingUid: uuid('failure_grouping_uid').notNull(),
    testResultUid: uuid('test_result_uid').notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.failureGroupingUid],
      foreignColumns: [uiTestsSchemaFailureGroupings.uid],
      name: 'test_results_failure_groupings_failure_grouping_uid_fkey',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.testResultUid],
      foreignColumns: [uiTestsSchemaTestResults.uid],
      name: 'test_results_failure_groupings_test_result_uid_fkey',
    }).onDelete('cascade'),
    primaryKey({
      columns: [table.failureGroupingUid, table.testResultUid],
      name: 'test_results_failure_groupings_pkey',
    }),
  ],
);

export const uiTestsSchemaScheduledRuns = uiTests.table(
  'scheduled_runs',
  {
    uid: uuid().default(sql`uuid_generate_v4()`).primaryKey().notNull(),
    name: varchar({ length: 200 }).notNull(),
    cronExpression: varchar('cron_expression', { length: 100 }).notNull(),
    environment: varchar({ length: 50 }).notNull(),
    typeOfRun: varchar('type_of_run', { length: 50 }).notNull(),
    branch: varchar({ length: 200 }).notNull(),
    includePaths: jsonb('include_paths').$type<string[]>(),
    excludePaths: jsonb('exclude_paths').$type<string[]>(),
    enabled: boolean().default(true).notNull(),
    lockedBy: varchar('locked_by', { length: 200 }),
    lockedAt: timestamp('locked_at', { mode: 'string', withTimezone: true }),
    lastRunAt: timestamp('last_run_at', { mode: 'string', withTimezone: true }),
    nextRunAt: timestamp('next_run_at', { mode: 'string', withTimezone: true }),
    pausedUntil: timestamp('paused_until', {
      mode: 'string',
      withTimezone: true,
    }),
    createdAt: timestamp('created_at', { mode: 'string', withTimezone: true })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: timestamp('updated_at', { mode: 'string', withTimezone: true })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    index('scheduled_runs_enabled_idx').using(
      'btree',
      table.enabled.asc().nullsLast().op('bool_ops'),
    ),
    index('scheduled_runs_next_run_at_idx').using(
      'btree',
      table.nextRunAt.asc().nullsLast().op('timestamptz_ops'),
    ),
    unique('scheduled_runs_name_key').on(table.name),
  ],
);

// ui_tests_legacy schema tables

export const legacyScheduledRuns = uiTestsLegacy.table(
  'scheduled_runs',
  {
    uid: uuid().default(sql`uuid_generate_v4()`).primaryKey().notNull(),
    name: varchar({ length: 200 }).notNull(),
    cronExpression: varchar('cron_expression', { length: 100 }).notNull(),
    postToSlack: boolean('post_to_slack').default(true).notNull(),
    entrypoint: varchar({ length: 200 }).notNull(),
    mvnCommand: varchar('mvn_command', { length: 500 }).notNull(),
    branch: varchar({ length: 200 }).default('main').notNull(),
    enabled: boolean().default(true).notNull(),
    lockedBy: varchar('locked_by', { length: 200 }),
    lockedAt: timestamp('locked_at', { mode: 'string', withTimezone: true }),
    lastRunAt: timestamp('last_run_at', { mode: 'string', withTimezone: true }),
    nextRunAt: timestamp('next_run_at', { mode: 'string', withTimezone: true }),
    pausedUntil: timestamp('paused_until', {
      mode: 'string',
      withTimezone: true,
    }),
    createdAt: timestamp('created_at', { mode: 'string', withTimezone: true })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: timestamp('updated_at', { mode: 'string', withTimezone: true })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    index('legacy_scheduled_runs_enabled_idx').using(
      'btree',
      table.enabled.asc().nullsLast().op('bool_ops'),
    ),
    index('legacy_scheduled_runs_next_run_at_idx').using(
      'btree',
      table.nextRunAt.asc().nullsLast().op('timestamptz_ops'),
    ),
    unique('legacy_scheduled_runs_name_key').on(table.name),
  ],
);

// api_tests schema tables

export const apiScheduledRuns = apiTestsSchema.table(
  'scheduled_runs',
  {
    uid: uuid().default(sql`uuid_generate_v4()`).primaryKey().notNull(),
    name: varchar({ length: 200 }).notNull(),
    cronExpression: varchar('cron_expression', { length: 100 }).notNull(),
    environment: varchar({ length: 50 }).notNull(),
    track: varchar({ length: 50 }).notNull(),
    typeOfRun: varchar('type_of_run', { length: 50 }).notNull(),
    branch: varchar({ length: 200 }).default('main').notNull(),
    enabled: boolean().default(true).notNull(),
    lockedBy: varchar('locked_by', { length: 200 }),
    lockedAt: timestamp('locked_at', { mode: 'string', withTimezone: true }),
    lastRunAt: timestamp('last_run_at', { mode: 'string', withTimezone: true }),
    nextRunAt: timestamp('next_run_at', { mode: 'string', withTimezone: true }),
    pausedUntil: timestamp('paused_until', {
      mode: 'string',
      withTimezone: true,
    }),
    createdAt: timestamp('created_at', { mode: 'string', withTimezone: true })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: timestamp('updated_at', { mode: 'string', withTimezone: true })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    index('api_scheduled_runs_enabled_idx').using(
      'btree',
      table.enabled.asc().nullsLast().op('bool_ops'),
    ),
    index('api_scheduled_runs_next_run_at_idx').using(
      'btree',
      table.nextRunAt.asc().nullsLast().op('timestamptz_ops'),
    ),
    unique('api_scheduled_runs_name_key').on(table.name),
  ],
);
