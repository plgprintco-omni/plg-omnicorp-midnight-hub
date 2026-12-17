// ============================================================================
// AUTOMATIC FIREBASE ID TOKEN BEARER INJECTOR (PLAIN OBJECT HEADERS + JWT CHECK)
// Prevents auth/argument-error & satisfies Round-4 omniApi authentication
// ============================================================================
import { getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';

const __rawNativeFetch = typeof window !== 'undefined' && window.fetch
  ? window.fetch.bind(window)
  : fetch;

if (typeof window !== 'undefined') {
  window.__omniRawFetch = __rawNativeFetch;
}

function isValidJwtString(tok) {
  return typeof tok === 'string' && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(tok.trim());
}

async function resolveCurrentFirebaseIdToken(forceRefresh = false) {
  try {
    if (!getApps().length) return null;
    const auth = getAuth();
    if (!auth.currentUser && typeof auth.authStateReady === 'function') {
      await Promise.race([
        auth.authStateReady(),
        new Promise((r) => setTimeout(r, 1200))
      ]);
    }
    if (auth.currentUser) {
      const tok = await auth.currentUser.getIdToken(forceRefresh);
      if (isValidJwtString(tok)) {
        window.__OMNI_LATEST_BEARER__ = tok.trim();
        return tok.trim();
      }
    }
  } catch {}
  return null;
}

function headersToPlainObject(h) {
  const out = {};
  if (!h) return out;
  if (typeof Headers !== 'undefined' && h instanceof Headers) {
    h.forEach((v, k) => { out[k] = v; });
    return out;
  }
  if (Array.isArray(h)) {
    for (const [k, v] of h) { if (k) out[k] = v; }
    return out;
  }
  if (typeof h === 'object') {
    for (const [k, v] of Object.entries(h)) {
      if (v !== undefined && v !== null) out[k] = String(v);
    }
  }
  return out;
}

function isOmniBackendApiUrl(input) {
  try {
    const raw = typeof input === 'string' ? input : (input?.url || String(input || ''));
    if (!raw) return false;
    if (raw.startsWith('/api/') || raw.startsWith('api/')) return true;
    if (/^https?:\/\//i.test(raw)) {
      const u = new URL(raw);
      if (
        (typeof window !== 'undefined' && u.origin === window.location.origin && u.pathname.startsWith('/api/')) ||
        /omniapi-[a-z0-9-]+\.a\.run\.app/i.test(u.hostname) ||
        /cloudfunctions\.net\/omniApi/i.test(raw)
      ) {
        return true;
      }
    }
  } catch {}
  return false;
}

if (typeof window !== 'undefined' && !window.__OMNI_BEARER_SHIM_V2__) {
  window.__OMNI_BEARER_SHIM_V2__ = true;

  window.fetch = async function omniAuthenticatedFetch(input, init = undefined) {
    if (!isOmniBackendApiUrl(input)) {
      return __rawNativeFetch(input, init);
    }

    const baseHeaders = headersToPlainObject(
      init?.headers || (typeof input !== 'string' && input?.headers ? input.headers : undefined)
    );

    // Strip any malformed/empty Authorization header (e.g. "Bearer null" or "Bearer undefined") that causes auth/argument-error!
    const existingAuth = baseHeaders.Authorization || baseHeaders.authorization || '';
    if (existingAuth) {
      const stripped = existingAuth.replace(/^Bearer\s+/i, '').trim();
      if (!isValidJwtString(stripped)) {
        delete baseHeaders.Authorization;
        delete baseHeaders.authorization;
      }
    }

    if (!baseHeaders.Authorization && !baseHeaders.authorization) {
      const token = await resolveCurrentFirebaseIdToken(false);
      if (token) {
        baseHeaders.Authorization = 'Bearer ' + token;
      }
    }

    let res = await __rawNativeFetch(input, { ...(init || {}), headers: baseHeaders });

    if (res.status === 401) {
      const freshToken = await resolveCurrentFirebaseIdToken(true);
      if (freshToken && baseHeaders.Authorization !== 'Bearer ' + freshToken) {
        baseHeaders.Authorization = 'Bearer ' + freshToken;
        res = await __rawNativeFetch(input, { ...(init || {}), headers: baseHeaders });
      }
    }
    return res;
  };
}
