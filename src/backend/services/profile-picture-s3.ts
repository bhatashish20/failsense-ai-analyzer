import { randomUUID } from 'node:crypto';
import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { fromSSO } from '@aws-sdk/credential-provider-sso';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { LogCategory, logError } from '../../utils/log-util.js';

const AWS_REGION = process.env.AWS_REGION;
const AWS_ACCESS_KEY_ID = process.env.AWS_ACCESS_KEY_ID;
const AWS_SECRET_ACCESS_KEY = process.env.AWS_SECRET_ACCESS_KEY;
const AWS_SESSION_TOKEN = process.env.AWS_SESSION_TOKEN;

const BUCKET = process.env.S3_PROFILE_PICTURES_BUCKET;
const PREFIX = (
  process.env.S3_PROFILE_PICTURES_PREFIX || 'profile-avatars/'
).replace(/\/?$/, '/');

const PRESIGN_TTL_SECONDS = 3600;

const credentials =
  AWS_ACCESS_KEY_ID && AWS_SECRET_ACCESS_KEY
    ? {
        accessKeyId: AWS_ACCESS_KEY_ID,
        secretAccessKey: AWS_SECRET_ACCESS_KEY,
        sessionToken: AWS_SESSION_TOKEN,
      }
    : fromSSO();

function getS3Client(): S3Client | null {
  if (!AWS_REGION) {
    return null;
  }
  return new S3Client({ region: AWS_REGION, credentials });
}

export function isProfilePictureS3Configured(): boolean {
  return Boolean(BUCKET && AWS_REGION);
}

export function profilePictureKeyPrefixForUser(cognitoSub: string): string {
  return `${PREFIX}${cognitoSub}/`;
}

export function isValidProfilePictureKeyForUser(
  cognitoSub: string,
  key: string,
): boolean {
  const expected = profilePictureKeyPrefixForUser(cognitoSub);
  if (!key.startsWith(expected) || key.includes('..')) {
    return false;
  }
  if (key.length > 512) {
    return false;
  }
  return true;
}

const EXT_BY_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export function extensionForContentType(contentType: string): string | null {
  return EXT_BY_TYPE[contentType] ?? null;
}

export function publicUrlForProfilePictureKey(key: string): string | null {
  if (!BUCKET || !AWS_REGION) {
    return null;
  }
  const encoded = key
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `https://${BUCKET}.s3.${AWS_REGION}.amazonaws.com/${encoded}`;
}

export type PresignProfileUploadResult =
  | { ok: true; uploadUrl: string; key: string; expiresIn: number }
  | { ok: false; error: string };

export async function presignProfilePictureUpload(params: {
  cognitoSub: string;
  contentType: string;
  contentLength: number;
}): Promise<PresignProfileUploadResult> {
  if (!BUCKET) {
    return { ok: false, error: 'Profile picture uploads are not configured' };
  }
  if (!AWS_REGION) {
    return { ok: false, error: 'AWS_REGION is not set' };
  }
  const ext = extensionForContentType(params.contentType);
  if (!ext) {
    return {
      ok: false,
      error:
        'contentType must be image/jpeg, image/png, image/webp, or image/gif',
    };
  }
  const maxBytes = Number(
    process.env.S3_PROFILE_PICTURE_MAX_BYTES || 2_097_152,
  );
  if (
    !Number.isFinite(params.contentLength) ||
    params.contentLength < 1 ||
    params.contentLength > maxBytes
  ) {
    return {
      ok: false,
      error: `contentLength must be between 1 and ${maxBytes} bytes`,
    };
  }

  const key = `${profilePictureKeyPrefixForUser(params.cognitoSub)}${randomUUID()}.${ext}`;
  const client = getS3Client();
  if (!client) {
    return { ok: false, error: 'S3 client could not be initialized' };
  }

  try {
    const command = new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      ContentType: params.contentType,
    });
    const uploadUrl = await getSignedUrl(client, command, {
      expiresIn: PRESIGN_TTL_SECONDS,
    });
    return {
      ok: true,
      uploadUrl,
      key,
      expiresIn: PRESIGN_TTL_SECONDS,
    };
  } catch (error) {
    logError(
      LogCategory.APP,
      `presignProfilePictureUpload failed: ${(error as Error).message}`,
    );
    return { ok: false, error: 'Failed to create upload URL' };
  }
}

export async function deleteProfilePictureObject(key: string): Promise<void> {
  if (!BUCKET) {
    return;
  }
  const client = getS3Client();
  if (!client) {
    return;
  }
  try {
    await client.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
  } catch (error) {
    logError(
      LogCategory.APP,
      `deleteProfilePictureObject failed: ${(error as Error).message}`,
    );
  }
}
