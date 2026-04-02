import StartTimeInfoTooltip from '../../components/shared/StartTimeInfoTooltip';
import config from '../../endpoints';
import PathsList from './PathsList';
import StatusBadge from './StatusBadge';
import { formatCron, formatDate } from './scheduled-runs-utils';

const isPaused = (run) =>
  run.pausedUntil && new Date(run.pausedUntil) > new Date();

function ScheduleColumn({ run, displayTimeZone }) {
  const { text, tooltipUtc } = formatCron(run.cronExpression, displayTimeZone);
  return (
    <td className='sr-col-schedule'>
      <div className='sr-cron-human-row'>
        <span className='sr-cron-human'>{text}</span>
        {tooltipUtc ? (
          <span className='start-time-value-with-tooltip'>
            <StartTimeInfoTooltip
              utcTimestamp={tooltipUtc}
              className='start-time-inline-tooltip'
            />
          </span>
        ) : null}
      </div>
      <code className='sr-cron-raw'>{run.cronExpression}</code>
    </td>
  );
}

function LastRunColumn({ run, displayTimeZone }) {
  return (
    <td className='sr-cell-date sr-col-last-run'>
      {formatDate(run.lastRunAt, displayTimeZone)}
    </td>
  );
}

function NextRunColumn({ run, displayTimeZone }) {
  return (
    <td className='sr-cell-date sr-col-next-run'>
      {isPaused(run) ? (
        <span className='sr-status-badge sr-status-paused'>Paused</span>
      ) : (
        formatDate(run.nextRunAt, displayTimeZone)
      )}
    </td>
  );
}

const createSharedColumns = (displayTimeZone) => [
  {
    key: 'name',
    header: 'Name',
    columnClassName: 'sr-col-name',
    render: (run) => <td className='sr-cell-name sr-col-name'>{run.name}</td>,
  },
  {
    key: 'status',
    header: 'Status',
    columnClassName: 'sr-col-status',
    render: (run) => (
      <td className='sr-col-status'>
        <StatusBadge enabled={run.enabled} pausedUntil={run.pausedUntil} />
      </td>
    ),
  },
  {
    key: 'schedule',
    header: 'Schedule',
    columnClassName: 'sr-col-schedule',
    render: (run) => (
      <ScheduleColumn run={run} displayTimeZone={displayTimeZone} />
    ),
  },
];

const branchColumn = {
  key: 'branch',
  header: 'Branch',
  render: (run) => (
    <td>
      <span className='sr-branch'>{run.branch}</span>
    </td>
  ),
};

const createLastRunColumn = (displayTimeZone) => ({
  key: 'lastRunAt',
  header: 'Last Run',
  columnClassName: 'sr-col-last-run',
  render: (run) => (
    <LastRunColumn run={run} displayTimeZone={displayTimeZone} />
  ),
});

const createNextRunColumn = (displayTimeZone) => ({
  key: 'nextRunAt',
  header: 'Next Run',
  columnClassName: 'sr-col-next-run',
  render: (run) => (
    <NextRunColumn run={run} displayTimeZone={displayTimeZone} />
  ),
});

const sharedModalFields = [
  {
    key: 'name',
    label: 'Name',
    type: 'text',
    placeholder: 'e.g. My Test Run',
    required: true,
  },
  {
    key: 'cronExpression',
    label: 'Cron Expression (UTC)',
    type: 'text',
    placeholder: 'e.g. 0 6 * * 1-5',
    required: true,
  },
];

const branchField = {
  key: 'branch',
  label: 'Branch',
  type: 'text',
  placeholder: 'e.g. main',
  defaultValue: 'main',
  required: true,
};
const enabledField = {
  key: 'enabled',
  label: 'Enabled',
  type: 'toggle',
  defaultValue: true,
};

export const createUI2Config = (displayTimeZone) => ({
  title: 'UI 2.0',
  type: 'ui2',
  endpoint: config.endpoints.scheduledRuns,
  columns: [
    ...createSharedColumns(displayTimeZone),
    createLastRunColumn(displayTimeZone),
    createNextRunColumn(displayTimeZone),
    {
      key: 'environment',
      header: 'Environment',
      render: (run) => (
        <td>
          <span className='sr-env-badge'>{run.environment}</span>
        </td>
      ),
    },
    {
      key: 'typeOfRun',
      header: 'Type',
      render: (run) => (
        <td>
          <span className='sr-type-badge'>{run.typeOfRun}</span>
        </td>
      ),
    },
    branchColumn,
    {
      key: 'includePaths',
      header: 'Include Paths',
      render: (run) => (
        <td>
          <PathsList paths={run.includePaths} label='Include' />
        </td>
      ),
    },
    {
      key: 'excludePaths',
      header: 'Exclude Paths',
      render: (run) => (
        <td>
          <PathsList paths={run.excludePaths} label='Exclude' />
        </td>
      ),
    },
  ],
  modalTitle: 'Scheduled Run',
  modalFields: [
    ...sharedModalFields,
    {
      key: 'environment',
      label: 'Environment',
      type: 'text',
      placeholder: 'e.g. integration-rapid',
      required: true,
    },
    {
      key: 'typeOfRun',
      label: 'Type of Run',
      type: 'text',
      placeholder: 'e.g. entrata',
      required: true,
    },
    branchField,
    {
      key: 'includePaths',
      label: 'Include Paths',
      type: 'text',
      placeholder: 'e.g. tests/login, tests/checkout',
      hint: '(comma-separated)',
      serialize: 'csv',
    },
    {
      key: 'excludePaths',
      label: 'Exclude Paths',
      type: 'text',
      placeholder: 'e.g. tests/wip',
      hint: '(comma-separated)',
      serialize: 'csv',
    },
    enabledField,
  ],
});

export const createLegacyConfig = (displayTimeZone) => ({
  title: 'UI',
  type: 'legacy',
  endpoint: config.endpoints.scheduledRuns,
  columns: [
    ...createSharedColumns(displayTimeZone),
    createLastRunColumn(displayTimeZone),
    createNextRunColumn(displayTimeZone),
    {
      key: 'entrypoint',
      header: 'Entrypoint',
      render: (run) => (
        <td>
          <span className='sr-env-badge'>{run.entrypoint}</span>
        </td>
      ),
    },
    {
      key: 'mvnCommand',
      header: 'Maven Command',
      render: (run) => (
        <td>
          <code className='sr-cron-raw'>{run.mvnCommand}</code>
        </td>
      ),
    },
    branchColumn,
    {
      key: 'postToSlack',
      header: 'Slack',
      render: (run) => (
        <td>
          <span
            className={`sr-status-badge ${run.postToSlack ? 'sr-status-enabled' : 'sr-status-disabled'}`}
          >
            {run.postToSlack ? 'Yes' : 'No'}
          </span>
        </td>
      ),
    },
  ],
  modalTitle: 'UI Run',
  modalFields: [
    ...sharedModalFields,
    {
      key: 'entrypoint',
      label: 'Entrypoint',
      type: 'select',
      required: true,
      defaultValue: 'entrypoint.sh',
      options: [
        { value: 'entrypoint.sh', label: 'entrypoint.sh (Default)' },
        { value: 'payments_entrypoint.sh', label: 'payments_entrypoint.sh' },
        {
          value: 'marketing_and_leasing_entrypoint.sh',
          label: 'marketing_and_leasing_entrypoint.sh',
        },
      ],
    },
    {
      key: 'mvnCommand',
      label: 'Maven Command',
      type: 'text',
      placeholder: 'e.g. clean verify -Pdaily-run',
      defaultValue: 'clean verify -Pdaily-run',
      required: true,
    },
    branchField,
    {
      key: 'postToSlack',
      label: 'Post to Slack',
      type: 'toggle',
      defaultValue: true,
    },
    enabledField,
  ],
});

export const createApiConfig = (displayTimeZone) => ({
  title: 'API',
  type: 'api',
  endpoint: config.endpoints.scheduledRuns,
  columns: [
    ...createSharedColumns(displayTimeZone),
    createLastRunColumn(displayTimeZone),
    createNextRunColumn(displayTimeZone),
    {
      key: 'environment',
      header: 'Environment',
      render: (run) => (
        <td>
          <span className='sr-env-badge'>{run.environment}</span>
        </td>
      ),
    },
    {
      key: 'track',
      header: 'Track',
      render: (run) => (
        <td>
          <span className='sr-type-badge'>{run.track}</span>
        </td>
      ),
    },
    {
      key: 'typeOfRun',
      header: 'Type of Run',
      render: (run) => (
        <td>
          <span className='sr-type-badge'>{run.typeOfRun}</span>
        </td>
      ),
    },
    branchColumn,
  ],
  modalTitle: 'API Test Run',
  modalFields: [
    ...sharedModalFields,
    {
      key: 'environment',
      label: 'Environment',
      type: 'select',
      required: true,
      defaultValue: 'integration',
      options: [
        { value: 'integration', label: 'Integration' },
        { value: 'production', label: 'Production' },
      ],
    },
    {
      key: 'track',
      label: 'Track',
      type: 'select',
      required: true,
      defaultValue: 'rapid',
      options: [
        { value: 'rapid', label: 'Rapid' },
        { value: 'standard', label: 'Standard' },
      ],
    },
    {
      key: 'typeOfRun',
      label: 'Type of Run',
      type: 'select',
      required: true,
      defaultValue: 'daily-int2-run',
      options: [
        { value: 'daily-int2-run', label: 'daily-int2-run' },
        { value: 'production-official-run', label: 'production-official-run' },
        { value: 'local', label: 'local' },
      ],
    },
    branchField,
    enabledField,
  ],
});
