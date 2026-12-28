import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  SSO_AUDIENCE,
  SSO_ISSUER,
  SSO_TOKEN_TTL_SECONDS,
  isExactSuperAdminRole,
  resolveConsoleOrigin,
  signConsoleSsoJwt,
  verifyConsoleSsoJwt,
} from '../server/sso';

const TEST_SECRET = crypto.randomBytes(32).toString('hex');

test('signConsoleSsoJwt and verifyConsoleSsoJwt succeed for exact super_admin role', () => {
  const now = 1_700_000_000;
  const { token, payload } = signConsoleSsoJwt(
    {
      sub: 'user-uuid-123',
      email: 'owner@gmsolution.store',
      name: 'Owner GM',
      role: '  SUPER_ADMIN  ',
    },
    TEST_SECRET,
    now
  );

  assert.equal(payload.iss, SSO_ISSUER);
  assert.equal(payload.aud, SSO_AUDIENCE);
  assert.equal(payload.iat, now);
  assert.equal(payload.exp, now + SSO_TOKEN_TTL_SECONDS);
  assert.match(payload.jti, /^[0-9a-f-]{36}$/i);

  const verified = verifyConsoleSsoJwt(token, TEST_SECRET, 'super_admin', now + 10);
  assert.equal(verified.valid, true);
  assert.equal(verified.status, 200);
  assert.equal(verified.role, 'super_admin');
  assert.deepEqual(verified.user, {
    name: 'Owner GM',
    email: 'owner@gmsolution.store',
    role: 'super_admin',
  });
});

test('strict role check rejects admin, adminshp, staff, operator, client when SSO_SUPER_ADMIN_ROLE=super_admin', () => {
  const now = 1_700_000_000;
  for (const deniedRole of ['admin', 'adminshp', 'staff', 'operator', 'client', '']) {
    assert.equal(isExactSuperAdminRole(deniedRole, 'super_admin'), false);
    const { token } = signConsoleSsoJwt(
      { sub: 'u1', email: 'u1@example.com', name: 'User', role: deniedRole || 'guest' },
      TEST_SECRET,
      now
    );
    const result = verifyConsoleSsoJwt(token, TEST_SECRET, 'super_admin', now + 5);
    assert.equal(result.valid, false);
    assert.equal(result.status, 403);
    assert.equal(result.error, 'Akses khusus Super Admin');
  }
});

test('supports explicit SSO_SUPER_ADMIN_ROLE=admin override', () => {
  const now = 1_700_000_000;
  const { token } = signConsoleSsoJwt(
    { sub: 'u-admin', email: 'admin@gmsolution.store', name: 'Super Admin', role: 'admin' },
    TEST_SECRET,
    now
  );
  assert.equal(verifyConsoleSsoJwt(token, TEST_SECRET, 'admin', now + 5).valid, true);
  assert.equal(verifyConsoleSsoJwt(token, TEST_SECRET, 'super_admin', now + 5).valid, false);
});

test('rejects expired, tampered, wrong-alg, wrong-iss, wrong-aud, and malformed JWTs', () => {
  const now = 1_700_000_000;
  const { token } = signConsoleSsoJwt(
    { sub: 'u1', email: 'owner@gmsolution.store', name: 'Owner', role: 'super_admin' },
    TEST_SECRET,
    now
  );

  // Expired
  assert.equal(verifyConsoleSsoJwt(token, TEST_SECRET, 'super_admin', now + 601).status, 401);

  // Wrong secret
  assert.equal(verifyConsoleSsoJwt(token, 'other-secret-key', 'super_admin', now + 5).status, 401);

  // Tampered payload
  const [h, , s] = token.split('.');
  const fakePayload = Buffer.from(
    JSON.stringify({ sub: 'x', email: 'x@y.z', name: 'Hacker', role: 'super_admin', iss: SSO_ISSUER, aud: SSO_AUDIENCE, iat: now, exp: now + 600, jti: '1' })
  ).toString('base64url');
  assert.equal(verifyConsoleSsoJwt(`${h}.${fakePayload}.${s}`, TEST_SECRET, 'super_admin', now + 5).status, 401);

  // alg: none
  const noneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  assert.equal(verifyConsoleSsoJwt(`${noneHeader}.${fakePayload}.`, TEST_SECRET, 'super_admin', now + 5).status, 401);

  // Wrong iss / aud
  const badIssPayload = Buffer.from(
    JSON.stringify({ sub: 'x', email: 'x@y.z', name: 'Owner', role: 'super_admin', iss: 'evil.example', aud: SSO_AUDIENCE, iat: now, exp: now + 600, jti: '1' })
  ).toString('base64url');
  const badIssSig = crypto.createHmac('sha256', TEST_SECRET).update(`${h}.${badIssPayload}`).digest('base64url');
  assert.equal(verifyConsoleSsoJwt(`${h}.${badIssPayload}.${badIssSig}`, TEST_SECRET, 'super_admin', now + 5).status, 401);

  const badAudPayload = Buffer.from(
    JSON.stringify({ sub: 'x', email: 'x@y.z', name: 'Owner', role: 'super_admin', iss: SSO_ISSUER, aud: 'evil.example', iat: now, exp: now + 600, jti: '1' })
  ).toString('base64url');
  const badAudSig = crypto.createHmac('sha256', TEST_SECRET).update(`${h}.${badAudPayload}`).digest('base64url');
  assert.equal(verifyConsoleSsoJwt(`${h}.${badAudPayload}.${badAudSig}`, TEST_SECRET, 'super_admin', now + 5).status, 401);

  // Malformed
  assert.equal(verifyConsoleSsoJwt('not.a.valid.jwt', TEST_SECRET, 'super_admin', now + 5).status, 401);
  assert.equal(verifyConsoleSsoJwt('', TEST_SECRET, 'super_admin', now + 5).status, 401);
});

test('resolveConsoleOrigin validates allowed origins strictly', () => {
  assert.equal(resolveConsoleOrigin('https://console.gmsolution.store/'), 'https://console.gmsolution.store');
  assert.equal(resolveConsoleOrigin('http://localhost:47831'), 'http://localhost:47831');
  assert.equal(resolveConsoleOrigin('http://console.gmsolution.store'), null);
  assert.equal(resolveConsoleOrigin('javascript:alert(1)'), null);
});
