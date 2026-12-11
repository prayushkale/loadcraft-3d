// Thin network helpers for the optional Cloudflare Worker backend.
// The studio must keep working (Free mode + #plan= sharing) when no Worker is deployed.

export function apiBase(): string {
  const raw: unknown = import.meta.env.VITE_API_BASE_URL;
  return typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : '';
}

/** Test-only Pro unlock is compiled in only when the build sets VITE_ENABLE_TEST_UNLOCK=true. */
export function isTestUnlockEnabled(): boolean {
  return import.meta.env.VITE_ENABLE_TEST_UNLOCK === 'true';
}

export interface JsonResponse {
  /** HTTP status, or 0 when the request never reached a server (offline / DNS / CORS). */
  status: number;
  ok: boolean;
  body: unknown;
}

export async function postJson(path: string, payload: unknown, signal?: AbortSignal): Promise<JsonResponse> {
  try {
    const response = await fetch(`${apiBase()}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(payload),
      ...(signal ? { signal } : {}),
    });
    const type = response.headers.get('content-type') ?? '';
    let body: unknown = null;
    if (type.includes('application/json')) {
      try {
        body = await response.json();
      } catch {
        body = null;
      }
    }
    // A static host without the Worker answers HTML/404 — treat as "not configured".
    if (!type.includes('application/json') && (response.status === 404 || response.status === 405)) {
      return { status: 503, ok: false, body: null };
    }
    return { status: response.status, ok: response.ok && body !== null, body };
  } catch {
    return { status: 0, ok: false, body: null };
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to legacy path
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
