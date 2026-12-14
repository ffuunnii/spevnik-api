import type { VercelRequest } from '@vercel/node';
import { createRemoteJWKSet, jwtVerify, SignJWT } from 'jose';
import { HttpError } from './http.js';

export interface AuthUser {
  id: number;
  email: string;
  name: string;
}

const SESSION_TTL = '30d';

function sessionSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) throw new Error('JWT_SECRET must be set (at least 32 characters)');
  return new TextEncoder().encode(secret);
}

export function signSession(user: AuthUser): Promise<string> {
  return new SignJWT({ email: user.email, name: user.name })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime(SESSION_TTL)
    .sign(sessionSecret());
}

/** Returns the signed-in user or throws 401. Call at the top of every write endpoint. */
export async function requireUser(req: VercelRequest): Promise<AuthUser> {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw new HttpError(401, 'Not signed in');
  try {
    const { payload } = await jwtVerify(header.slice('Bearer '.length), sessionSecret(), {
      algorithms: ['HS256'],
    });
    return { id: Number(payload.sub), email: String(payload.email), name: String(payload.name) };
  } catch {
    throw new HttpError(401, 'Session expired, sign in again');
  }
}

const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

export interface GoogleIdentity {
  email: string;
  name?: string;
  picture?: string;
}

/** Verifies an ID token produced by "Sign in with Google" for our client id. */
export async function verifyGoogleCredential(credential: string): Promise<GoogleIdentity> {
  const audience = process.env.GOOGLE_CLIENT_ID;
  if (!audience) throw new Error('GOOGLE_CLIENT_ID must be set');
  try {
    const { payload } = await jwtVerify(credential, googleKeys, {
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience,
    });
    if (typeof payload.email !== 'string' || payload.email_verified !== true) {
      throw new HttpError(401, 'Google account email is not verified');
    }
    return {
      email: payload.email,
      name: typeof payload.name === 'string' ? payload.name : undefined,
      picture: typeof payload.picture === 'string' ? payload.picture : undefined,
    };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(401, 'Invalid Google credential');
  }
}
