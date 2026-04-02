// ===================== Imports =====================

import {
  AdminUpdateUserAttributesCommand,
  CognitoIdentityProviderClient,
  ConfirmForgotPasswordCommand,
  ConfirmSignUpCommand,
  ForgotPasswordCommand,
  GetUserCommand,
  InitiateAuthCommand,
  ResendConfirmationCodeCommand,
  RespondToAuthChallengeCommand,
  SignUpCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { fromSSO } from '@aws-sdk/credential-provider-sso';
import express from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { getPermissionsForRole, normalizeRole } from '../shared/rbac.js';
import { LogCategory, logInfo } from '../utils/log-util.js';

// ===================== Setup =====================
const router = express.Router();

const COGNITO_REGION = 'us-east-1';
const COGNITO_USER_POOL_ID = 'us-east-1_CDTyrgtyU';
const COGNITO_APP_CLIENT_ID = '5pev8up2t6r5m4ltje7vhadjih';
const AWS_ACCESS_KEY_ID = process.env.AWS_ACCESS_KEY_ID;
const AWS_SECRET_ACCESS_KEY = process.env.AWS_SECRET_ACCESS_KEY;
const AWS_SESSION_TOKEN = process.env.AWS_SESSION_TOKEN;

const issuer = `https://cognito-idp.${COGNITO_REGION}.amazonaws.com/${COGNITO_USER_POOL_ID}`;
const jwks = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));

// Use explicit credentials if env vars are set (production)
// Otherwise, use SSO credentials (local development)
const credentials =
  AWS_ACCESS_KEY_ID && AWS_SECRET_ACCESS_KEY
    ? {
        accessKeyId: AWS_ACCESS_KEY_ID,
        secretAccessKey: AWS_SECRET_ACCESS_KEY,
        sessionToken: AWS_SESSION_TOKEN,
      }
    : fromSSO();

// Client for user-facing operations (SignUp, Login, etc.)
const cognito = new CognitoIdentityProviderClient({
  region: COGNITO_REGION,
  credentials,
});

// Log credential source at startup
if (AWS_ACCESS_KEY_ID && AWS_SECRET_ACCESS_KEY) {
  logInfo(
    LogCategory.COGNITO,
    'Cognito credentials configured via environment variables',
  );
} else {
  logInfo(LogCategory.COGNITO, 'Cognito credentials configured via SSO');
}

function isProductionEnv() {
  return process.env.NODE_ENV === 'production';
}

function setAuthCookies(res, { accessToken, refreshToken, idToken }) {
  const common = {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProductionEnv(),
    // domain can be set in prod if needed: process.env.COOKIE_DOMAIN
  };

  if (accessToken) {
    res.cookie('accessToken', accessToken, {
      ...common,
      // access tokens are short-lived
      maxAge: 60 * 60 * 1000, // 1 hour
      path: '/',
    });
  }
  if (refreshToken) {
    res.cookie('refreshToken', refreshToken, {
      ...common,
      // refresh token lifetime depends on pool configuration
      maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
      path: '/',
    });
  }
  if (idToken) {
    res.cookie('idToken', idToken, {
      ...common,
      // ID tokens typically have same lifetime as access tokens
      maxAge: 60 * 60 * 1000, // 1 hour
      path: '/',
    });
  }
}

function clearAuthCookies(res) {
  const common = {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProductionEnv(),
    path: '/',
  };
  res.clearCookie('accessToken', common);
  res.clearCookie('refreshToken', common);
  res.clearCookie('idToken', common);
}

// ===================== Routes =====================

// POST /auth/signup
router.post('/signup', async (req, res) => {
  try {
    const { firstName, lastName, email, password } = req.body || {};
    if (!firstName || !lastName || !email || !password) {
      return res.status(400).json({
        error: 'firstName, lastName, email, and password are required',
      });
    }

    // Sign up the user
    const signUpCmd = new SignUpCommand({
      ClientId: COGNITO_APP_CLIENT_ID,
      Username: email,
      Password: password,
      UserAttributes: [
        { Name: 'email', Value: email },
        { Name: 'given_name', Value: firstName },
        { Name: 'family_name', Value: lastName },
        { Name: 'custom:role', Value: 'guest' },
      ],
    });

    const signUpResp = await cognito.send(signUpCmd);

    return res.status(201).json({
      message:
        'Account created successfully. Please check your email to verify your account.',
      userSub: signUpResp.UserSub,
      codeDeliveryDetails: signUpResp.CodeDeliveryDetails,
    });
  } catch (err) {
    console.error('Signup error:', {
      name: err?.name,
      message: err?.message,
      code: err?.code,
      stack: err?.stack,
    });
    const message =
      err?.name === 'UsernameExistsException'
        ? 'An account with this email already exists'
        : err?.message || 'Failed to create account';
    return res.status(400).json({ error: message });
  }
});

// POST /auth/confirm-signup
router.post('/confirm-signup', async (req, res) => {
  try {
    const { email, confirmationCode } = req.body || {};
    if (!email || !confirmationCode) {
      return res
        .status(400)
        .json({ error: 'Email and confirmation code are required' });
    }

    const cmd = new ConfirmSignUpCommand({
      ClientId: COGNITO_APP_CLIENT_ID,
      Username: email,
      ConfirmationCode: confirmationCode,
    });

    await cognito.send(cmd);
    return res
      .status(200)
      .json({ message: 'Email verified successfully. You can now log in.' });
  } catch (err) {
    let message = 'Failed to verify email';
    if (err?.name === 'CodeMismatchException') {
      message = 'Invalid verification code. Please check and try again.';
    } else if (err?.name === 'ExpiredCodeException') {
      message = 'Verification code has expired. Please request a new code.';
    } else if (err?.name === 'NotAuthorizedException') {
      message = 'This account has already been verified or does not exist.';
    } else if (err?.message) {
      message = err.message;
    }
    return res.status(400).json({ error: message });
  }
});

// POST /auth/resend-confirmation-code
router.post('/resend-confirmation-code', async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const cmd = new ResendConfirmationCodeCommand({
      ClientId: COGNITO_APP_CLIENT_ID,
      Username: email,
    });

    const resp = await cognito.send(cmd);
    return res.status(200).json({
      message: 'Verification code has been resent to your email.',
      codeDeliveryDetails: resp.CodeDeliveryDetails,
    });
  } catch (err) {
    let message = 'Failed to resend verification code';
    if (err?.name === 'UserNotFoundException') {
      message = 'No account found with this email address.';
    } else if (err?.name === 'InvalidParameterException') {
      message = 'Invalid email address.';
    } else if (err?.name === 'NotAuthorizedException') {
      message = 'This account has already been verified.';
    } else if (err?.message) {
      message = err.message;
    }
    return res.status(400).json({ error: message });
  }
});

// POST /auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const cmd = new InitiateAuthCommand({
      AuthFlow: 'USER_PASSWORD_AUTH',
      ClientId: COGNITO_APP_CLIENT_ID,
      AuthParameters: {
        USERNAME: email,
        PASSWORD: password,
      },
    });
    const resp = await cognito.send(cmd);

    if (resp.ChallengeName) {
      // Handle NEW_PASSWORD_REQUIRED challenge for forced password change
      if (resp.ChallengeName === 'NEW_PASSWORD_REQUIRED') {
        return res.status(200).json({
          challenge: 'NEW_PASSWORD_REQUIRED',
          session: resp.Session,
        });
      }
      // For other challenges, return error
      return res
        .status(400)
        .json({ error: `Challenge required: ${resp.ChallengeName}` });
    }

    const result = resp.AuthenticationResult || {};
    const accessToken = result.AccessToken;
    const refreshToken = result.RefreshToken;
    const idToken = result.IdToken;

    if (!accessToken || !refreshToken || !idToken) {
      return res.status(401).json({ error: 'Authentication failed' });
    }

    setAuthCookies(res, { accessToken, refreshToken, idToken });
    return res.sendStatus(200);
  } catch (err) {
    console.error('Login error:', {
      name: err?.name,
      message: err?.message,
      code: err?.code,
      stack: err?.stack,
    });
    const message =
      err?.name === 'NotAuthorizedException'
        ? 'Invalid credentials'
        : 'Login failed';
    return res.status(401).json({ error: message });
  }
});

// POST /auth/respond-to-challenge
router.post('/respond-to-challenge', async (req, res) => {
  try {
    const { session, newPassword } = req.body || {};
    if (!session || !newPassword) {
      return res
        .status(400)
        .json({ error: 'Session and newPassword are required' });
    }

    if (newPassword.length < 8) {
      return res
        .status(400)
        .json({ error: 'Password must be at least 8 characters long' });
    }

    const cmd = new RespondToAuthChallengeCommand({
      ClientId: COGNITO_APP_CLIENT_ID,
      ChallengeName: 'NEW_PASSWORD_REQUIRED',
      Session: session,
      ChallengeResponses: {
        NEW_PASSWORD: newPassword,
        USERNAME: req.body.email || '', // Email should be passed from frontend
      },
    });

    const resp = await cognito.send(cmd);

    if (resp.ChallengeName) {
      // If there's still a challenge, return it
      return res.status(200).json({
        challenge: resp.ChallengeName,
        session: resp.Session,
      });
    }

    const result = resp.AuthenticationResult || {};
    const accessToken = result.AccessToken;
    const refreshToken = result.RefreshToken;
    const idToken = result.IdToken;

    if (!accessToken || !refreshToken || !idToken) {
      return res.status(401).json({ error: 'Authentication failed' });
    }

    setAuthCookies(res, { accessToken, refreshToken, idToken });
    return res.sendStatus(200);
  } catch (err) {
    let message = 'Failed to change password';
    if (err?.name === 'InvalidPasswordException') {
      message = err.message || 'Password does not meet requirements';
    } else if (err?.name === 'NotAuthorizedException') {
      message = 'Session expired. Please log in again.';
    } else if (err?.message) {
      message = err.message;
    }
    return res.status(400).json({ error: message });
  }
});

// POST /auth/refresh
router.post('/refresh', async (req, res) => {
  try {
    const refreshToken = req.cookies?.refreshToken;
    if (!refreshToken) {
      return res.status(401).json({ error: 'No refresh token' });
    }
    const cmd = new InitiateAuthCommand({
      AuthFlow: 'REFRESH_TOKEN_AUTH',
      ClientId: COGNITO_APP_CLIENT_ID,
      AuthParameters: {
        REFRESH_TOKEN: refreshToken,
      },
    });
    const resp = await cognito.send(cmd);
    const result = resp.AuthenticationResult || {};
    const accessToken = result.AccessToken;
    const idToken = result.IdToken; // Refresh also returns ID token

    if (!accessToken || !idToken) {
      return res.status(401).json({ error: 'Failed to refresh' });
    }
    setAuthCookies(res, { accessToken, idToken });
    return res.sendStatus(200);
  } catch (_err) {
    return res.status(401).json({ error: 'Failed to refresh' });
  }
});

// POST /auth/logout
router.post('/logout', (req, res) => {
  clearAuthCookies(res);
  return res.sendStatus(200);
});

// GET /auth/me
router.get('/me', async (req, res) => {
  try {
    const idToken = req.cookies?.idToken;
    if (!idToken) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Verify ID token locally (no network call)
    const { payload } = await jwtVerify(idToken, jwks, {
      issuer,
      algorithms: ['RS256'],
      audience: COGNITO_APP_CLIENT_ID,
    });

    if (payload.token_use !== 'id') {
      return res.status(401).json({ error: 'Invalid token' });
    }

    const role = normalizeRole(payload['custom:role'] || 'guest');
    const permissions = getPermissionsForRole(role);

    const response = {
      sub: payload.sub || '',
      email: payload.email || '',
      given_name: payload.given_name || '',
      family_name: payload.family_name || '',
      role,
      permissions,
      username:
        payload['cognito:username'] || payload.sub || payload.email || '',
    };
    return res.status(200).json(response);
  } catch (_err) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
});

// POST /auth/forgot-password
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const cmd = new ForgotPasswordCommand({
      ClientId: COGNITO_APP_CLIENT_ID,
      Username: email,
    });

    const resp = await cognito.send(cmd);
    return res.status(200).json({
      message: 'Password reset code has been sent to your email.',
      codeDeliveryDetails: resp.CodeDeliveryDetails,
    });
  } catch (err) {
    let message = 'Failed to send password reset code';
    if (err?.name === 'UserNotFoundException') {
      message = 'No account found with this email address.';
    } else if (err?.name === 'InvalidParameterException') {
      message = 'Invalid email address.';
    } else if (err?.name === 'LimitExceededException') {
      message = 'Too many attempts. Please try again later.';
    } else if (err?.message) {
      message = err.message;
    }
    return res.status(400).json({ error: message });
  }
});

// POST /auth/confirm-forgot-password
router.post('/confirm-forgot-password', async (req, res) => {
  try {
    const { email, confirmationCode, newPassword } = req.body || {};
    if (!email || !confirmationCode || !newPassword) {
      return res.status(400).json({
        error: 'Email, confirmation code, and new password are required',
      });
    }

    if (newPassword.length < 8) {
      return res
        .status(400)
        .json({ error: 'Password must be at least 8 characters long' });
    }

    const cmd = new ConfirmForgotPasswordCommand({
      ClientId: COGNITO_APP_CLIENT_ID,
      Username: email,
      ConfirmationCode: confirmationCode,
      Password: newPassword,
    });

    await cognito.send(cmd);
    return res.status(200).json({
      message:
        'Password has been reset successfully. You can now log in with your new password.',
    });
  } catch (err) {
    let message = 'Failed to reset password';
    if (err?.name === 'CodeMismatchException') {
      message = 'Invalid verification code. Please check and try again.';
    } else if (err?.name === 'ExpiredCodeException') {
      message = 'Verification code has expired. Please request a new code.';
    } else if (err?.name === 'InvalidPasswordException') {
      message = err.message || 'Password does not meet requirements';
    } else if (err?.name === 'UserNotFoundException') {
      message = 'No account found with this email address.';
    } else if (err?.message) {
      message = err.message;
    }
    return res.status(400).json({ error: message });
  }
});

// ===================== Export =====================
export default router;
