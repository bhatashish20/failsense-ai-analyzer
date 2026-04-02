import { test } from '@playwright/test';
import { type E2eRole, getE2eCredentials } from './env';

const SKIP_MESSAGE: Record<E2eRole, string> = {
  admin: 'Set E2E_USER_ADMIN_EMAIL and E2E_USER_ADMIN_PASSWORD in .env',
  guest: 'Set E2E_USER_GUEST_EMAIL and E2E_USER_GUEST_PASSWORD in .env',
  manager: 'Set E2E_USER_MANAGER_EMAIL and E2E_USER_MANAGER_PASSWORD in .env',
  sdet: 'Set E2E_USER_SDET_EMAIL and E2E_USER_SDET_PASSWORD in .env',
  tech_lead:
    'Set E2E_USER_TECH_LEAD_EMAIL and E2E_USER_TECH_LEAD_PASSWORD in .env',
};

export function requireE2eRole(role: E2eRole) {
  const creds = getE2eCredentials(role);
  test.skip(!creds, SKIP_MESSAGE[role]);
  return creds!;
}
