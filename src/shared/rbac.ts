/**
 * Role and permission catalog. Cognito `custom:role` must match {@link ROLES}.
 * Permissions are enforced on the API; the client uses the same strings for UX.
 */

export const ROLES = [
  'admin',
  'manager',
  'tech_lead',
  'sdet',
  'guest',
] as const;

export type Role = (typeof ROLES)[number];

/** Shown in assignment dropdowns (test owner / assignee). */
export const ROLES_ASSIGNABLE_FOR_TESTS = [
  'admin',
  'manager',
  'tech_lead',
  'sdet',
] as const;

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin',
  manager: 'Manager',
  tech_lead: 'Tech lead',
  sdet: 'SDET',
  guest: 'Guest',
};

export const ROLE_SET = new Set<string>(ROLES);

export const Permission = {
  USERS_VIEW: 'users:view',
  USERS_CREATE: 'users:create',
  USERS_UPDATE: 'users:update',
  USERS_DELETE: 'users:delete',
  /** List Cognito users for assignment dropdowns (test ownership, etc.) */
  USERS_LIST_ASSIGNABLE: 'users:list-assignable',

  SCHEDULED_RUNS_VIEW: 'scheduled-runs:view',
  SCHEDULED_RUNS_CREATE: 'scheduled-runs:create',
  SCHEDULED_RUNS_UPDATE: 'scheduled-runs:update',
  SCHEDULED_RUNS_DELETE: 'scheduled-runs:delete',
  SCHEDULED_RUNS_PAUSE: 'scheduled-runs:pause',
  SCHEDULED_RUNS_RUN: 'scheduled-runs:run',

  TEST_RUNS_VIEW: 'test-runs:view',
  TEST_RUNS_EDIT_DETAILS: 'test-runs:edit-details',
  TEST_RUNS_RERUN: 'test-runs:rerun',
  TEST_RUNS_OPEN_MOMENTIC: 'test-runs:open-momentic',

  /** Settings → Product Assignment (read list / managers for page) */
  PRODUCT_ASSIGNMENT_VIEW: 'product-assignment:view',
  PRODUCT_ASSIGNMENT_CREATE: 'product-assignment:create',
  PRODUCT_ASSIGNMENT_UPDATE: 'product-assignment:update',
  PRODUCT_ASSIGNMENT_DELETE: 'product-assignment:delete',
} as const;

export type PermissionId =
  | (typeof Permission)[keyof typeof Permission]
  | `users:role-assign:${Role}`;

export function roleAssignPermission(
  targetRole: Role,
): `users:role-assign:${Role}` {
  return `users:role-assign:${targetRole}`;
}

/** Every permission string (including dynamic role-assign keys). */
export function getAllPermissionIds(): PermissionId[] {
  const base = Object.values(Permission) as PermissionId[];
  const assign = ROLES.map((r) => roleAssignPermission(r));
  return [...base, ...assign];
}

export function normalizeRole(role: string | undefined | null): Role {
  if (role && ROLE_SET.has(role)) return role as Role;
  return 'guest';
}

/**
 * Guest: read-only tests + scheduled runs; no Users tab.
 * SDET: write tests; read-only scheduled runs; read-only Users tab.
 * Tech lead: write tests; scheduled runs pause/run only (no definition CRUD); read-only Users tab; product assignment CRUD.
 * Manager: write tests; scheduled runs pause/run only; Users tab create/update (create SDET etc.), no delete; assign guest, SDET, or tech lead; product assignment CRUD.
 * SDET: product assignment read-only (view).
 * Admin: full access.
 */
export function getPermissionsForRole(
  role: string | undefined | null,
): PermissionId[] {
  const r = normalizeRole(role);
  const p = Permission;

  if (r === 'admin') {
    return getAllPermissionIds();
  }

  if (r === 'guest') {
    return [p.TEST_RUNS_VIEW, p.SCHEDULED_RUNS_VIEW];
  }

  if (r === 'sdet') {
    return [
      p.USERS_VIEW,
      p.USERS_LIST_ASSIGNABLE,
      p.PRODUCT_ASSIGNMENT_VIEW,
      p.SCHEDULED_RUNS_VIEW,
      p.TEST_RUNS_VIEW,
      p.TEST_RUNS_EDIT_DETAILS,
      p.TEST_RUNS_RERUN,
      p.TEST_RUNS_OPEN_MOMENTIC,
    ];
  }

  if (r === 'tech_lead') {
    return [
      p.USERS_VIEW,
      p.USERS_LIST_ASSIGNABLE,
      p.PRODUCT_ASSIGNMENT_VIEW,
      p.PRODUCT_ASSIGNMENT_CREATE,
      p.PRODUCT_ASSIGNMENT_UPDATE,
      p.PRODUCT_ASSIGNMENT_DELETE,
      p.SCHEDULED_RUNS_VIEW,
      p.SCHEDULED_RUNS_PAUSE,
      p.SCHEDULED_RUNS_RUN,
      p.TEST_RUNS_VIEW,
      p.TEST_RUNS_EDIT_DETAILS,
      p.TEST_RUNS_RERUN,
      p.TEST_RUNS_OPEN_MOMENTIC,
    ];
  }

  if (r === 'manager') {
    const managerAssignableRoles: Role[] = ['guest', 'sdet', 'tech_lead'];
    const canAssign: PermissionId[] = managerAssignableRoles.map((x) =>
      roleAssignPermission(x),
    );
    return [
      p.USERS_VIEW,
      p.USERS_CREATE,
      p.USERS_UPDATE,
      p.USERS_LIST_ASSIGNABLE,
      ...canAssign,
      p.PRODUCT_ASSIGNMENT_VIEW,
      p.PRODUCT_ASSIGNMENT_CREATE,
      p.PRODUCT_ASSIGNMENT_UPDATE,
      p.PRODUCT_ASSIGNMENT_DELETE,
      p.SCHEDULED_RUNS_VIEW,
      p.SCHEDULED_RUNS_PAUSE,
      p.SCHEDULED_RUNS_RUN,
      p.TEST_RUNS_VIEW,
      p.TEST_RUNS_EDIT_DETAILS,
      p.TEST_RUNS_RERUN,
      p.TEST_RUNS_OPEN_MOMENTIC,
    ];
  }

  return getPermissionsForRole('guest');
}

export function userHasPermission(
  permissions: readonly string[],
  permission: string,
): boolean {
  return permissions.includes(permission);
}

export function canAssignRole(
  permissions: readonly string[],
  targetRole: string,
): boolean {
  if (!ROLE_SET.has(targetRole)) return false;
  return userHasPermission(
    permissions,
    roleAssignPermission(targetRole as Role),
  );
}
