// Comprueba la sesión de Google emitida por Firebase, según
// https://firebase.google.com/docs/auth/admin/verify-id-tokens
import { createRemoteJWKSet, jwtVerify } from 'jose';

const KEYS = new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');

export const createVerifier = (projectId, keys = createRemoteJWKSet(KEYS)) => async token => {
  const { payload } = await jwtVerify(token, keys, {
    algorithms: ['RS256'], audience: projectId, issuer: `https://securetoken.google.com/${projectId}`, requiredClaims: ['sub', 'iat', 'exp', 'auth_time'],
  });
  if (!payload.sub || payload.auth_time > Date.now() / 1000 + 5) throw new Error('Sesión no válida');
  return payload;
};
