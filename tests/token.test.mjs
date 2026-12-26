import test from 'node:test';
import assert from 'node:assert/strict';
import { SignJWT, generateKeyPair } from 'jose';
import { createVerifier } from '../api/_lib/token.js';

test('acepta solo sesiones vigentes, firmadas y de este proyecto', async () => {
  const good = await generateKeyPair('RS256'), evil = await generateKeyPair('RS256'), verify = createVerifier('demo', good.publicKey), now = Math.floor(Date.now() / 1000);
  const sign = ({ key = good.privateKey, aud = 'demo', iss = 'https://securetoken.google.com/demo', exp = now + 60, sub = 'u1' } = {}) =>
    new SignJWT({ email: 'a@x.com', email_verified: true, auth_time: now - 5 }).setProtectedHeader({ alg: 'RS256' }).setAudience(aud).setIssuer(iss).setSubject(sub).setIssuedAt(now).setExpirationTime(exp).sign(key);
  assert.equal((await verify(await sign())).email, 'a@x.com');
  for (const bad of [{ key: evil.privateKey }, { aud: 'otro' }, { iss: 'https://securetoken.google.com/otro' }, { exp: now - 60 }, { sub: '' }]) await assert.rejects(verify(await sign(bad)), JSON.stringify(Object.keys(bad)));
  const [h, p] = (await sign()).split('.'); await assert.rejects(verify(`${h}.${p}.`)); await assert.rejects(verify(''));
  await assert.rejects(verify(`${Buffer.from('{"alg":"none"}').toString('base64url')}.${p}.`));
});
