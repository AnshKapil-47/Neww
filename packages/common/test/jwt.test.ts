import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { signAccessToken, validateToken, verifyAccessToken } from '../src/jwt.js';

const SECRET_32 = 'a'.repeat(32);
const SECRET_64 = 'b'.repeat(64);
const enc = (s: string) => new TextEncoder().encode(s);

/** Builds a token exactly as AuthUtil.generateAccessToken does (jjwt: alg chosen from key size). */
async function javaToken(secret: string, alg: 'HS256' | 'HS384' | 'HS512', expOffset = 6000) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ userId: '42', name: 'Ada' })
    .setProtectedHeader({ alg })
    .setSubject('ada@example.com')
    .setIssuedAt(now)
    .setExpirationTime(now + expOffset)
    .sign(enc(secret));
}

describe('JWT compatibility with the Java AuthUtil', () => {
  it('verifies a Java-style HS256 token (32-byte secret)', async () => {
    const user = await verifyAccessToken(await javaToken(SECRET_32, 'HS256'), SECRET_32);
    expect(user).toEqual({ userId: 42, username: 'ada@example.com', name: 'Ada' });
  });

  it('verifies a Java-style HS512 token (jjwt picks HS512 for >=64-byte secrets)', async () => {
    const user = await verifyAccessToken(await javaToken(SECRET_64, 'HS512'), SECRET_64);
    expect(user.userId).toBe(42);
  });

  it('issues tokens with the Java claim layout: sub, userId as string, name, 100 min expiry', async () => {
    const token = await signAccessToken({ userId: 7, username: 'u@x.io', name: 'U' }, SECRET_32);
    const payload = JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString());
    expect(payload.sub).toBe('u@x.io');
    expect(payload.userId).toBe('7');
    expect(payload.name).toBe('U');
    expect(payload.exp - payload.iat).toBe(100 * 60);
    expect(await verifyAccessToken(token, SECRET_32)).toEqual({ userId: 7, username: 'u@x.io', name: 'U' });
  });

  it('rejects expired, tampered and wrong-secret tokens with 401', async () => {
    await expect(verifyAccessToken(await javaToken(SECRET_32, 'HS256', -60), SECRET_32)).rejects.toMatchObject({
      statusCode: 401,
    });
    await expect(verifyAccessToken(await javaToken(SECRET_32, 'HS256'), 'c'.repeat(32))).rejects.toMatchObject({
      statusCode: 401,
    });
    await expect(verifyAccessToken('not.a.jwt', SECRET_32)).rejects.toMatchObject({ statusCode: 401 });
  });

  it('gateway validateToken accepts only validly signed tokens', async () => {
    await expect(validateToken(await javaToken(SECRET_32, 'HS256'), SECRET_32)).resolves.toBeUndefined();
    await expect(validateToken('garbage', SECRET_32)).rejects.toMatchObject({ statusCode: 401 });
  });
});
