/**
 * What the two pages behind the account e-mails do, kept apart from the DOM so the contract
 * tests can run it. The one-time token is used only when the person presses the button.
 */

async function call({ url, anonKey }, method, path, body, token, fetchImpl) {
  let response;
  try {
    response = await fetchImpl(`${url}${path}`, {
      method,
      headers: {
        apikey: anonKey,
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('offline');
  }
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  if (!response.ok) throw new Error(data.error_code || 'failed');
  return data;
}

/** Ends the short session a link opens, so nothing stays signed in on a borrowed browser. */
const signOut = (config, token, fetchImpl) =>
  call(config, 'POST', '/auth/v1/logout?scope=local', null, token, fetchImpl).catch(() => undefined);

export async function confirmEmail(config, tokenHash, fetchImpl = fetch) {
  const session = await call(config, 'POST', '/auth/v1/verify', { type: 'email', token_hash: tokenHash }, null, fetchImpl);
  await signOut(config, session.access_token, fetchImpl);
}

/**
 * The link works once, so the session it gives is kept in `state`: a refused password can be
 * corrected and sent again.
 */
export async function resetPassword(config, tokenHash, password, state, fetchImpl = fetch) {
  if (!state.token) {
    const body = { type: 'recovery', token_hash: tokenHash };
    state.token = (await call(config, 'POST', '/auth/v1/verify', body, null, fetchImpl)).access_token;
  }
  await call(config, 'PUT', '/auth/v1/user', { password }, state.token, fetchImpl);
  // A new password ends every session, this one included.
  await call(config, 'POST', '/auth/v1/logout?scope=global', null, state.token, fetchImpl).catch(() => undefined);
  state.token = null;
}

export const tokenFromHash = (hash) => new URLSearchParams(hash.replace(/^#/, '')).get('token_hash');

export const MESSAGES = {
  offline: 'Sunucuya ulaşılamadı. Bağlantını kontrol edip yeniden dene.',
  otp_expired: 'Bu bağlantının süresi dolmuş ya da daha önce kullanılmış. Uygulamadan yenisini iste.',
  weak_password: 'Şifre en az 8 karakter olmalı.',
  same_password: 'Yeni şifre eskisinden farklı olmalı.',
  failed: 'Şu an yapılamadı, biraz sonra yeniden dene.',
};
