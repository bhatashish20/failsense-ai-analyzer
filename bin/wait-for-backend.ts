import '../src/utils/load-dotenv-defaults.js';

import waitOn from 'wait-on';

const port = process.env.BACKEND_PORT ?? '8080';

await waitOn({
  resources: [`http://127.0.0.1:${port}/health`],
  timeout: 120_000,
  interval: 500,
});
