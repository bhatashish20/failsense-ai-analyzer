export type E2eRole = 'admin' | 'manager' | 'tech_lead' | 'sdet' | 'guest';

const ROLE_TO_ENV_SUFFIX: Record<E2eRole, string> = {
  admin: 'ADMIN',
  manager: 'MANAGER',
  tech_lead: 'TECH_LEAD',
  sdet: 'SDET',
  guest: 'GUEST',
};

/** Resolves E2E_USER_{SUFFIX}_EMAIL / _PASSWORD from the environment. */
export function getE2eCredentials(role: E2eRole): {
  email: string;
  password: string;
} | null {
  const suffix = ROLE_TO_ENV_SUFFIX[role];
  const email = process.env[`E2E_USER_${suffix}_EMAIL`];
  const password = process.env[`E2E_USER_${suffix}_PASSWORD`];
  if (!email?.trim() || password === undefined || password === '') {
    return null;
  }
  return { email: email.trim(), password };
}
