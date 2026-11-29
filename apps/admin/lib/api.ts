const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

const TOKEN_KEY = 'ordio_token';
const REFRESH_KEY = 'ordio_refresh';

export function getToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function saveSession(tokens: { accessToken: string; refreshToken?: string }) {
  localStorage.setItem(TOKEN_KEY, tokens.accessToken);
  if (tokens.refreshToken) localStorage.setItem(REFRESH_KEY, tokens.refreshToken);
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

/** Manda al login. `expired` muestra el aviso de sesión vencida. */
export function goToLogin(expired = false) {
  clearSession();
  if (typeof window !== 'undefined') window.location.href = expired ? '/login?expired=1' : '/login';
}

let refreshing: Promise<boolean> | null = null;

/** Pide un token nuevo con el refresh token. Varias peticiones a la vez comparten un solo intento. */
function refreshSession(): Promise<boolean> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const refreshToken = localStorage.getItem(REFRESH_KEY);
    if (!refreshToken) return false;
    try {
      const res = await fetch(`${API}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) return false;
      const data = await res.json();
      if (!data?.accessToken) return false;
      saveSession(data);
      return true;
    } catch {
      return false;
    }
  })();
  return refreshing.finally(() => {
    refreshing = null;
  });
}

function send(path: string, init: RequestInit) {
  const token = getToken();
  return fetch(`${API}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });
}

async function errorMessage(res: Response) {
  const text = await res.text();
  try {
    const json = JSON.parse(text);
    const msg = Array.isArray(json.message) ? json.message.join(', ') : json.message;
    return msg || text || res.statusText;
  } catch {
    return text || res.statusText;
  }
}

/** Hace la petición, renueva la sesión una vez si venció y lanza un Error legible si falla. */
async function request(path: string, init: RequestInit = {}) {
  const isLogin = path.startsWith('/auth/');
  let res: Response;
  try {
    res = await send(path, init);
    if (res.status === 401 && !isLogin && (await refreshSession())) {
      res = await send(path, init);
    }
  } catch {
    throw new Error('No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.');
  }
  if (res.status === 401 && !isLogin) {
    goToLogin(true);
    throw new Error('Tu sesión venció. Vuelve a entrar.');
  }
  if (!res.ok) throw new Error(await errorMessage(res));
  return res;
}

export async function api(path: string, init: RequestInit = {}) {
  return (await request(path, init)).json();
}

/** Descarga un archivo del API (con la sesión) y lo guarda en el equipo. */
export async function apiDownload(path: string, fallbackName = 'reporte.csv') {
  const res = await request(path);
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const name = /filename="?([^";]+)"?/i.exec(disposition)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { name, truncated: res.headers.get('X-Report-Truncated') === '1' };
}
