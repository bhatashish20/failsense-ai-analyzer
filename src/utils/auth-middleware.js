// ===================== Imports =====================
import { createRemoteJWKSet, jwtVerify } from 'jose';
import {
  getPermissionsForRole,
  normalizeRole,
  userHasPermission,
} from '../shared/rbac.js';

// ===================== Setup =====================
const COGNITO_REGION = process.env.COGNITO_REGION || 'us-east-1';
const COGNITO_USER_POOL_ID =
  process.env.COGNITO_USER_POOL_ID || 'us-east-1_CDTyrgtyU';
const COGNITO_APP_CLIENT_ID =
  process.env.COGNITO_APP_CLIENT_ID || '5pev8up2t6r5m4ltje7vhadjih';

const issuer = `https://cognito-idp.${COGNITO_REGION}.amazonaws.com/${COGNITO_USER_POOL_ID}`;
const jwks = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));

async function verifyIdTokenPayload(idToken) {
  const { payload } = await jwtVerify(idToken, jwks, {
    issuer,
    algorithms: ['RS256'],
    audience: COGNITO_APP_CLIENT_ID,
  });
  if (payload.token_use !== 'id') {
    throw new Error('Invalid token');
  }
  return payload;
}

function userProfileFromIdPayload(payload) {
  const role = normalizeRole(payload['custom:role'] || 'guest');
  const permissions = getPermissionsForRole(role);
  return {
    role,
    permissions,
    email: payload.email || '',
    given_name: payload.given_name || '',
    family_name: payload.family_name || '',
  };
}

// ===================== Middleware =====================
export async function authenticate(req, res, next) {
  try {
    const accessToken = req.cookies?.accessToken;
    if (!accessToken) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { payload } = await jwtVerify(accessToken, jwks, {
      issuer,
      algorithms: ['RS256'],
      // access tokens do not always include aud; do not enforce it here
    });

    if (payload.token_use !== 'access') {
      return res.status(401).json({ error: 'Invalid token' });
    }

    req.auth = payload; // contains username, scope, client_id, etc.
    return next();
  } catch (_err) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
}

export function requireRole(...roles) {
  const allowed = new Set(roles);
  return async (req, res, next) => {
    try {
      const idToken = req.cookies?.idToken;
      if (!idToken) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      const payload = await verifyIdTokenPayload(idToken);
      const profile = userProfileFromIdPayload(payload);

      if (!allowed.has(profile.role)) {
        return res.status(403).json({ error: 'Forbidden' });
      }

      req.userProfile = profile;
      return next();
    } catch (_err) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  };
}

/**
 * All listed permissions must be present (AND).
 * @param {...string} permissions
 */
export function requirePermission(...permissions) {
  return async (req, res, next) => {
    try {
      const idToken = req.cookies?.idToken;
      if (!idToken) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      const payload = await verifyIdTokenPayload(idToken);
      const profile = userProfileFromIdPayload(payload);

      const ok = permissions.every((p) =>
        userHasPermission(profile.permissions, p),
      );
      if (!ok) {
        return res.status(403).json({ error: 'Forbidden' });
      }

      req.userProfile = profile;
      return next();
    } catch (_err) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  };
}
