import { SignJWT, jwtVerify, errors as joseErrors } from 'jose';
import { UnauthorizedError } from './errors.js';

/**
 * Port of AuthUtil.java (jjwt 0.12).
 *
 * Java: `Keys.hmacShaKeyFor(secret.getBytes(UTF_8))`, claims `sub`=username, `userId` (STRING), `name`,
 * `iat`, `exp` = now + 100 minutes.
 *
 * jjwt picks the HMAC algorithm from the key size when signing: >=64 bytes -> HS512, >=48 -> HS384,
 * >=32 -> HS256. So Java-issued tokens may be HS256/384/512 depending on the secret length. We therefore
 * ACCEPT all three when verifying, and always SIGN with HS256 (valid for any key >= 32 bytes, which jjwt
 * also accepts when verifying with a longer key).
 */
export const TOKEN_TTL_SECONDS = 100 * 60;

export interface JwtUser {
  userId: number;
  username: string;
  name: string | null;
}

const encoder = new TextEncoder();
const keyOf = (secret: string): Uint8Array => encoder.encode(secret);

export async function signAccessToken(user: JwtUser, secret: string, now = new Date()): Promise<string> {
  const iat = Math.floor(now.getTime() / 1000);
  return new SignJWT({ userId: String(user.userId), name: user.name })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.username)
    .setIssuedAt(iat)
    .setExpirationTime(iat + TOKEN_TTL_SECONDS)
    .sign(keyOf(secret));
}

/** Throws UnauthorizedError("Invalid JWT token") for any problem, like Java's JwtException handler. */
export async function verifyAccessToken(token: string, secret: string): Promise<JwtUser> {
  try {
    const { payload } = await jwtVerify(token, keyOf(secret), {
      algorithms: ['HS256', 'HS384', 'HS512'],
    });
    const userId = Number(payload['userId']);
    if (!Number.isSafeInteger(userId) || typeof payload.sub !== 'string') {
      throw new UnauthorizedError();
    }
    const name = payload['name'];
    return { userId, username: payload.sub, name: typeof name === 'string' ? name : null };
  } catch (err) {
    if (err instanceof UnauthorizedError) throw err;
    if (err instanceof joseErrors.JOSEError) throw new UnauthorizedError();
    throw new UnauthorizedError();
  }
}

/** Gateway variant: signature + expiry only. Returns jose's message so the 401 carries a reason. */
export async function validateToken(token: string, secret: string): Promise<void> {
  try {
    await jwtVerify(token, keyOf(secret), { algorithms: ['HS256', 'HS384', 'HS512'] });
  } catch (err) {
    throw new UnauthorizedError(err instanceof Error ? err.message : 'Invalid JWT token');
  }
}

export function extractBearer(header: string | undefined): string | undefined {
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7);
}
