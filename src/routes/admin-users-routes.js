// ===================== Imports =====================

import {
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminGetUserCommand,
  AdminUpdateUserAttributesCommand,
  CognitoIdentityProviderClient,
  ListUsersCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { fromSSO } from '@aws-sdk/credential-provider-sso';
import express from 'express';
import { getUserAvatarPreferencesBySubs } from '../backend/db/queries/user-preferences.js';
import {
  canAssignRole,
  normalizeRole,
  Permission,
  ROLE_SET,
  ROLES_ASSIGNABLE_FOR_TESTS,
} from '../shared/rbac.js';
import { requirePermission } from '../utils/auth-middleware.js';
import { LogCategory, logError, logInfo } from '../utils/log-util.js';

// ===================== Setup =====================
const router = express.Router();

const COGNITO_REGION = process.env.COGNITO_REGION || 'us-east-1';
const COGNITO_USER_POOL_ID =
  process.env.COGNITO_USER_POOL_ID || 'us-east-1_CDTyrgtyU';
const AWS_ACCESS_KEY_ID = process.env.AWS_ACCESS_KEY_ID;
const AWS_SECRET_ACCESS_KEY = process.env.AWS_SECRET_ACCESS_KEY;
const AWS_SESSION_TOKEN = process.env.AWS_SESSION_TOKEN;

// Use explicit credentials if env vars are set (production)
// Otherwise, use SSO credentials (local development)
const cognito = new CognitoIdentityProviderClient({
  region: COGNITO_REGION,
  credentials:
    AWS_ACCESS_KEY_ID && AWS_SECRET_ACCESS_KEY
      ? {
          accessKeyId: AWS_ACCESS_KEY_ID,
          secretAccessKey: AWS_SECRET_ACCESS_KEY,
          sessionToken: AWS_SESSION_TOKEN,
        }
      : fromSSO(),
});

// Log credential source at startup
if (AWS_ACCESS_KEY_ID && AWS_SECRET_ACCESS_KEY) {
  logInfo(
    LogCategory.COGNITO,
    'Cognito admin credentials configured via environment variables',
  );
} else {
  logInfo(LogCategory.COGNITO, 'Cognito admin credentials configured via SSO');
}

const ASSIGNABLE_TEST_OWNER_SET = new Set(ROLES_ASSIGNABLE_FOR_TESTS);

// ===================== Routes =====================
// POST /admin/users
router.post(
  '/users',
  requirePermission(Permission.USERS_CREATE),
  async (req, res) => {
    try {
      const { firstName, lastName, email, role } = req.body || {};
      if (!firstName || !lastName || !email || !role) {
        return res
          .status(400)
          .json({ error: 'firstName, lastName, email, role are required' });
      }
      if (!ROLE_SET.has(role)) {
        return res.status(400).json({
          error: `Invalid role. Must be one of: ${[...ROLE_SET].join(', ')}`,
        });
      }
      if (!canAssignRole(req.userProfile.permissions, role)) {
        return res
          .status(403)
          .json({ error: 'Forbidden: cannot assign this role' });
      }

      const cmd = new AdminCreateUserCommand({
        UserPoolId: COGNITO_USER_POOL_ID,
        Username: email,
        UserAttributes: [
          { Name: 'email', Value: email },
          { Name: 'email_verified', Value: 'true' },
          { Name: 'given_name', Value: firstName },
          { Name: 'family_name', Value: lastName },
          { Name: 'custom:role', Value: role },
        ],
        DesiredDeliveryMediums: ['EMAIL'],
      });

      const resp = await cognito.send(cmd);
      return res.status(201).json({ username: resp?.User?.Username || email });
    } catch (err) {
      const message = err?.message || 'Failed to create user';
      return res.status(400).json({ error: message });
    }
  },
);

// ===================== Export =====================
export default router;

// ===================== List Users =====================
// GET /admin/users
router.get(
  '/users',
  requirePermission(Permission.USERS_VIEW),
  async (req, res) => {
    try {
      const pageLimit = 60;
      const allUsers = [];
      let paginationToken = null;

      do {
        const cmd = new ListUsersCommand({
          UserPoolId: COGNITO_USER_POOL_ID,
          Limit: pageLimit,
          ...(paginationToken ? { PaginationToken: paginationToken } : {}),
        });

        const resp = await cognito.send(cmd);
        const users = (resp.Users || []).map((u) => {
          const attrs = Object.fromEntries(
            (u.Attributes || []).map((a) => [a.Name, a.Value]),
          );
          return {
            username: u.Username,
            firstName: attrs.given_name || '',
            lastName: attrs.family_name || '',
            email: attrs.email || '',
            role: attrs['custom:role'] || '',
            enabled: u.Enabled,
            status: u.UserStatus,
            sub: attrs.sub || '',
          };
        });

        allUsers.push(...users);
        paginationToken = resp.PaginationToken || null;
      } while (paginationToken);

      let avatarBySub = new Map();
      try {
        const subs = allUsers.map((u) => u.sub).filter(Boolean);
        avatarBySub = await getUserAvatarPreferencesBySubs(subs);
      } catch (err) {
        logError(
          LogCategory.PSQL,
          `admin list users enrich avatars failed: ${err?.message || err}`,
        );
      }

      const enrichedUsers = allUsers.map((u) => {
        if (!u.sub) {
          return u;
        }
        const a = avatarBySub.get(u.sub);
        if (!a) {
          return u;
        }
        return {
          ...u,
          profilePictureUrl: a.profilePictureUrl,
          profileAvatarMode: a.profileAvatarMode,
          profileAvatarGeneratedStyle: a.profileAvatarGeneratedStyle,
          profileAvatarDicebearSeed: a.profileAvatarDicebearSeed,
          profileAvatarGeneratedBaseColor: a.profileAvatarGeneratedBaseColor,
          profileAvatarGeneratedBackgroundColor:
            a.profileAvatarGeneratedBackgroundColor,
          profileAvatarGeneratedMouth: a.profileAvatarGeneratedMouth,
          profileAvatarGeneratedMouthColor: a.profileAvatarGeneratedMouthColor,
          profileAvatarGeneratedEyes: a.profileAvatarGeneratedEyes,
          profileAvatarGeneratedEyesColor: a.profileAvatarGeneratedEyesColor,
          profileAvatarGeneratedEyebrows: a.profileAvatarGeneratedEyebrows,
          profileAvatarGeneratedEyebrowsColor:
            a.profileAvatarGeneratedEyebrowsColor,
          profileAvatarGeneratedHair: a.profileAvatarGeneratedHair,
          profileAvatarGeneratedHairColor: a.profileAvatarGeneratedHairColor,
          profileAvatarGeneratedShirt: a.profileAvatarGeneratedShirt,
          profileAvatarGeneratedShirtColor: a.profileAvatarGeneratedShirtColor,
          profileAvatarGeneratedFacialHair: a.profileAvatarGeneratedFacialHair,
          profileAvatarGeneratedFacialHairColor:
            a.profileAvatarGeneratedFacialHairColor,
          profileAvatarGeneratedGlasses: a.profileAvatarGeneratedGlasses,
          profileAvatarGeneratedGlassesColor:
            a.profileAvatarGeneratedGlassesColor,
          profileAvatarGeneratedEarrings: a.profileAvatarGeneratedEarrings,
          profileAvatarGeneratedEarringColor:
            a.profileAvatarGeneratedEarringColor,
          profileAvatarInitialsColor: a.profileAvatarInitialsColor,
        };
      });

      return res.status(200).json({ users: enrichedUsers, nextToken: null });
    } catch (err) {
      const message = err?.message || 'Failed to list users';
      return res.status(400).json({ error: message });
    }
  },
);

// ===================== Delete User =====================
// DELETE /admin/users/:username
router.delete(
  '/users/:username',
  requirePermission(Permission.USERS_DELETE),
  async (req, res) => {
    try {
      const { username } = req.params;
      if (!username) {
        return res.status(400).json({ error: 'Username is required' });
      }

      const cmd = new AdminDeleteUserCommand({
        UserPoolId: COGNITO_USER_POOL_ID,
        Username: username,
      });

      await cognito.send(cmd);
      return res.status(200).json({ message: 'User deleted successfully' });
    } catch (err) {
      const message = err?.message || 'Failed to delete user';
      return res.status(400).json({ error: message });
    }
  },
);

// ===================== Update User =====================
// PATCH /admin/users/:username
router.patch(
  '/users/:username',
  requirePermission(Permission.USERS_UPDATE),
  async (req, res) => {
    try {
      const { username } = req.params;
      const { firstName, lastName, email, role } = req.body || {};

      if (!username) {
        return res.status(400).json({ error: 'Username is required' });
      }
      if (!firstName || !lastName || !email || !role) {
        return res
          .status(400)
          .json({ error: 'firstName, lastName, email, role are required' });
      }
      if (!ROLE_SET.has(role)) {
        return res.status(400).json({
          error: `Invalid role. Must be one of: ${[...ROLE_SET].join(', ')}`,
        });
      }

      const existingUser = await cognito.send(
        new AdminGetUserCommand({
          UserPoolId: COGNITO_USER_POOL_ID,
          Username: username,
        }),
      );
      const existingAttrs = Object.fromEntries(
        (existingUser.UserAttributes || []).map((a) => [a.Name, a.Value]),
      );
      const previousRole = normalizeRole(
        existingAttrs['custom:role'] || 'guest',
      );
      const nextRole = normalizeRole(role);
      if (
        nextRole !== previousRole &&
        !canAssignRole(req.userProfile.permissions, role)
      ) {
        return res
          .status(403)
          .json({ error: 'Forbidden: cannot assign this role' });
      }

      const cmd = new AdminUpdateUserAttributesCommand({
        UserPoolId: COGNITO_USER_POOL_ID,
        Username: username,
        UserAttributes: [
          { Name: 'given_name', Value: firstName },
          { Name: 'family_name', Value: lastName },
          { Name: 'email', Value: email },
          { Name: 'email_verified', Value: 'true' },
          { Name: 'custom:role', Value: role },
        ],
      });

      await cognito.send(cmd);
      return res.status(200).json({
        message: 'User updated successfully',
        user: { username, firstName, lastName, email, role },
      });
    } catch (err) {
      const message = err?.message || 'Failed to update user';
      return res.status(400).json({ error: message });
    }
  },
);

// ===================== Get Assignable Users Handler =====================
// Handler function that can be used directly or as a route
export async function getAssignableUsersHandler(req, res) {
  try {
    // Fetch all users (we'll need to paginate through all)
    const allUsers = [];
    let paginationToken = null;

    do {
      const cmd = new ListUsersCommand({
        UserPoolId: COGNITO_USER_POOL_ID,
        Limit: 60,
        ...(paginationToken ? { PaginationToken: paginationToken } : {}),
      });

      const resp = await cognito.send(cmd);
      const users = (resp.Users || []).map((u) => {
        const attrs = Object.fromEntries(
          (u.Attributes || []).map((a) => [a.Name, a.Value]),
        );
        return {
          username: u.Username,
          firstName: attrs.given_name || '',
          lastName: attrs.family_name || '',
          email: attrs.email || '',
          role: attrs['custom:role'] || '',
          enabled: u.Enabled,
          sub: attrs.sub || '',
        };
      });

      allUsers.push(...users);
      paginationToken = resp.PaginationToken || null;
    } while (paginationToken);

    const assignableBase = allUsers.filter(
      (u) => ASSIGNABLE_TEST_OWNER_SET.has(normalizeRole(u.role)) && u.enabled,
    );

    let avatarBySub = new Map();
    try {
      const subs = assignableBase.map((u) => u.sub).filter(Boolean);
      avatarBySub = await getUserAvatarPreferencesBySubs(subs);
    } catch (err) {
      logError(
        LogCategory.PSQL,
        `assignable users enrich avatars failed: ${err?.message || err}`,
      );
    }

    const assignableUsers = assignableBase.map((u) => {
      const row = {
        id: u.username,
        name: `${u.firstName} ${u.lastName}`.trim() || u.username,
        sub: u.sub,
        email: u.email,
        firstName: u.firstName,
        lastName: u.lastName,
      };
      if (!u.sub) {
        return row;
      }
      const a = avatarBySub.get(u.sub);
      if (!a) {
        return row;
      }
      return {
        ...row,
        profilePictureUrl: a.profilePictureUrl,
        profileAvatarMode: a.profileAvatarMode,
        profileAvatarGeneratedStyle: a.profileAvatarGeneratedStyle,
        profileAvatarDicebearSeed: a.profileAvatarDicebearSeed,
        profileAvatarGeneratedBaseColor: a.profileAvatarGeneratedBaseColor,
        profileAvatarGeneratedBackgroundColor:
          a.profileAvatarGeneratedBackgroundColor,
        profileAvatarGeneratedMouth: a.profileAvatarGeneratedMouth,
        profileAvatarGeneratedMouthColor: a.profileAvatarGeneratedMouthColor,
        profileAvatarGeneratedEyes: a.profileAvatarGeneratedEyes,
        profileAvatarGeneratedEyesColor: a.profileAvatarGeneratedEyesColor,
        profileAvatarGeneratedEyebrows: a.profileAvatarGeneratedEyebrows,
        profileAvatarGeneratedEyebrowsColor:
          a.profileAvatarGeneratedEyebrowsColor,
        profileAvatarGeneratedHair: a.profileAvatarGeneratedHair,
        profileAvatarGeneratedHairColor: a.profileAvatarGeneratedHairColor,
        profileAvatarGeneratedShirt: a.profileAvatarGeneratedShirt,
        profileAvatarGeneratedShirtColor: a.profileAvatarGeneratedShirtColor,
        profileAvatarGeneratedFacialHair: a.profileAvatarGeneratedFacialHair,
        profileAvatarGeneratedFacialHairColor:
          a.profileAvatarGeneratedFacialHairColor,
        profileAvatarGeneratedGlasses: a.profileAvatarGeneratedGlasses,
        profileAvatarGeneratedGlassesColor:
          a.profileAvatarGeneratedGlassesColor,
        profileAvatarGeneratedEarrings: a.profileAvatarGeneratedEarrings,
        profileAvatarGeneratedEarringColor:
          a.profileAvatarGeneratedEarringColor,
        profileAvatarInitialsColor: a.profileAvatarInitialsColor,
      };
    });

    return res.status(200).json(assignableUsers);
  } catch (err) {
    const message = err?.message || 'Failed to fetch assignable users';
    return res.status(400).json({ error: message });
  }
}

// ===================== Get Assignable Users Route =====================
// GET /admin/users/assignable
// Returns only admin and sdet users for assignment dropdowns
router.get(
  '/users/assignable',
  requirePermission(Permission.USERS_LIST_ASSIGNABLE),
  getAssignableUsersHandler,
);
