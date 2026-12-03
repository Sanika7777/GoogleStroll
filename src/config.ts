interface RuntimeConfig {
  apiBaseUrl?: string;
}

declare global {
  interface Window {
    __PAULWAAT_CONFIG__?: RuntimeConfig;
  }
}

function resolveApiBaseUrl(): string {
  const runtimeUrl =
    typeof window !== 'undefined' ? window.__PAULWAAT_CONFIG__?.apiBaseUrl : undefined;
  const envUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;
  const raw = (runtimeUrl ?? envUrl ?? '').trim();
  return raw.replace(/\/+$/, '');
}

export const appConfig = {
  appName: 'Paulwaat',
  city: 'Pune',
  apiBaseUrl: resolveApiBaseUrl(),
} as const;

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${appConfig.apiBaseUrl}${normalizedPath}`;
}
