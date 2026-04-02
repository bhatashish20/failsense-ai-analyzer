import { relations } from 'drizzle-orm/relations';
import {
  labels,
  managers,
  uiTestsSchemaFailureGroupings,
  uiTestsSchemaTestBatches,
  uiTestsSchemaTestInfo,
  uiTestsSchemaTestLabels,
  uiTestsSchemaTestResults,
  uiTestsSchemaTestResultsFailureGroupings,
} from './schema.js';

export const testResultsInUiTestsRelations = relations(
  uiTestsSchemaTestResults,
  ({ one, many }) => ({
    testInfoInUiTest: one(uiTestsSchemaTestInfo, {
      fields: [uiTestsSchemaTestResults.testUid],
      references: [uiTestsSchemaTestInfo.uid],
    }),
    manager: one(managers, {
      fields: [uiTestsSchemaTestResults.managerUid],
      references: [managers.uid],
    }),
    testBatchesInUiTest: one(uiTestsSchemaTestBatches, {
      fields: [uiTestsSchemaTestResults.batchUid],
      references: [uiTestsSchemaTestBatches.uid],
    }),
    testResultsFailureGroupingsInUiTests: many(
      uiTestsSchemaTestResultsFailureGroupings,
    ),
  }),
);

export const testInfoInUiTestsRelations = relations(
  uiTestsSchemaTestInfo,
  ({ many }) => ({
    testResultsInUiTests: many(uiTestsSchemaTestResults),
    testLabelsInUiTests: many(uiTestsSchemaTestLabels),
  }),
);

export const managersRelations = relations(managers, ({ many }) => ({
  testResultsInUiTests: many(uiTestsSchemaTestResults),
}));

export const testBatchesInUiTestsRelations = relations(
  uiTestsSchemaTestBatches,
  ({ many }) => ({
    testResultsInUiTests: many(uiTestsSchemaTestResults),
  }),
);

export const testLabelsInUiTestsRelations = relations(
  uiTestsSchemaTestLabels,
  ({ one }) => ({
    testInfoInUiTest: one(uiTestsSchemaTestInfo, {
      fields: [uiTestsSchemaTestLabels.testUid],
      references: [uiTestsSchemaTestInfo.uid],
    }),
    label: one(labels, {
      fields: [uiTestsSchemaTestLabels.labelUid],
      references: [labels.uid],
    }),
  }),
);

export const labelsRelations = relations(labels, ({ many }) => ({
  testLabelsInUiTests: many(uiTestsSchemaTestLabels),
}));

export const testResultsFailureGroupingsInUiTestsRelations = relations(
  uiTestsSchemaTestResultsFailureGroupings,
  ({ one }) => ({
    failureGroupingsInUiTest: one(uiTestsSchemaFailureGroupings, {
      fields: [uiTestsSchemaTestResultsFailureGroupings.failureGroupingUid],
      references: [uiTestsSchemaFailureGroupings.uid],
    }),
    testResultsInUiTest: one(uiTestsSchemaTestResults, {
      fields: [uiTestsSchemaTestResultsFailureGroupings.testResultUid],
      references: [uiTestsSchemaTestResults.uid],
    }),
  }),
);

export const failureGroupingsInUiTestsRelations = relations(
  uiTestsSchemaFailureGroupings,
  ({ many }) => ({
    testResultsFailureGroupingsInUiTests: many(
      uiTestsSchemaTestResultsFailureGroupings,
    ),
  }),
);
