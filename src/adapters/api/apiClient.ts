export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (!(init?.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const resp = await fetch(path, { ...init, headers });
  if (!resp.ok) {
    let message = `Request failed (${resp.status})`;
    try {
      const errBody = await resp.json();
      if (errBody?.detail) message = String(errBody.detail);
    } catch {
      // ignore non-JSON error
    }
    throw new Error(message);
  }
  return (await resp.json()) as T;
}

export async function checkBackendOnline(): Promise<boolean> {
  try {
    const resp = await fetch('/api/health', { cache: 'no-store' });
    return resp.ok;
  } catch {
    return false;
  }
}
