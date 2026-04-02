import {
  LogCategory,
  logError,
  logInfo,
  logSuccess,
} from '../../utils/log-util.js';

const GITHUB_TOKEN = process.env.TESTIFY_GITHUB_TOKEN;
const GITHUB_API_BASE = 'https://api.github.com';

const LEGACY_UI_GITHUB_REPO = process.env.LEGACY_UI_GITHUB_REPO!;
const LEGACY_UI_WORKFLOW_FILE = process.env.LEGACY_UI_WORKFLOW_FILE!;
const API_TESTS_GITHUB_REPO = process.env.API_TESTS_GITHUB_REPO!;
const API_TESTS_WORKFLOW_FILE = process.env.API_TESTS_WORKFLOW_FILE!;

export interface LegacyUiWorkflowInputs {
  entrypoint: string;
  mvnCommand: string;
  postToSlack: boolean;
  branch: string;
}

export interface ApiTestsWorkflowInputs {
  environment: string;
  track: string;
  typeOfRun: string;
  branch: string;
}

async function triggerWorkflowDispatch(
  repo: string,
  workflowFile: string,
  ref: string,
  inputs: Record<string, string | boolean>,
): Promise<void> {
  if (!GITHUB_TOKEN) {
    throw new Error('GITHUB_TOKEN environment variable is not set');
  }

  const url = `${GITHUB_API_BASE}/repos/${repo}/actions/workflows/${workflowFile}/dispatches`;

  logInfo(
    LogCategory.APP,
    `Triggering workflow ${workflowFile} on ${repo} (ref: ${ref})`,
  );

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ref, inputs }),
  });

  if (!response.ok) {
    const body = await response.text();
    logError(
      LogCategory.APP,
      `GitHub workflow_dispatch failed (${response.status}): ${body}`,
    );
    throw new Error(`GitHub API returned ${response.status}: ${body}`);
  }

  logSuccess(
    LogCategory.APP,
    `Triggered workflow ${workflowFile} on ${repo} (ref: ${ref})`,
  );
}

export async function triggerLegacyUiWorkflow(
  inputs: LegacyUiWorkflowInputs,
): Promise<void> {
  if (!LEGACY_UI_GITHUB_REPO || !LEGACY_UI_WORKFLOW_FILE) {
    throw new Error(
      'LEGACY_UI_GITHUB_REPO and LEGACY_UI_WORKFLOW_FILE environment variables must be set',
    );
  }

  await triggerWorkflowDispatch(
    LEGACY_UI_GITHUB_REPO,
    LEGACY_UI_WORKFLOW_FILE,
    inputs.branch,
    {
      'post-to-slack': inputs.postToSlack,
      entrypoint: inputs.entrypoint,
      'mvn-command': inputs.mvnCommand,
    },
  );
}

export async function triggerApiTestsWorkflow(
  inputs: ApiTestsWorkflowInputs,
): Promise<void> {
  if (!API_TESTS_GITHUB_REPO || !API_TESTS_WORKFLOW_FILE) {
    throw new Error(
      'API_TESTS_GITHUB_REPO and API_TESTS_WORKFLOW_FILE environment variables must be set',
    );
  }

  await triggerWorkflowDispatch(
    API_TESTS_GITHUB_REPO,
    API_TESTS_WORKFLOW_FILE,
    inputs.branch,
    {
      environment: inputs.environment,
      track: inputs.track,
      'type-of-run': inputs.typeOfRun,
    },
  );
}
