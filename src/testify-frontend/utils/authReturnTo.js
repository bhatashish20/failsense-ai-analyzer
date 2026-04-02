export const DEFAULT_POST_LOGIN_PATH = '/test-runs';

export const buildReturnToUrl = (path, search = '', hash = '') => {
  const returnTo = encodeURIComponent(`${path}${search}${hash}`);
  return `/?returnTo=${returnTo}`;
};

export const getReturnToPath = (search) => {
  const searchParams = new URLSearchParams(search);
  const rawReturnTo = searchParams.get('returnTo');
  if (!rawReturnTo) return DEFAULT_POST_LOGIN_PATH;

  let decoded;
  try {
    decoded = decodeURIComponent(rawReturnTo);
  } catch (_err) {
    return DEFAULT_POST_LOGIN_PATH;
  }

  if (!decoded.startsWith('/') || decoded.startsWith('//')) {
    return DEFAULT_POST_LOGIN_PATH;
  }

  return decoded;
};
