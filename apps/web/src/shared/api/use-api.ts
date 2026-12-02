import { healthSchema, meSchema } from '@wh/contracts';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useAuth } from '@/features/auth/auth-context';
import { createApiClient } from './client';

export const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

export function useApiClient() {
  const { getAccessToken } = useAuth();
  return useMemo(() => createApiClient({ baseUrl: API_BASE, getAccessToken }), [getAccessToken]);
}

/** The signed-in user (`GET /me`). */
export function useMe() {
  const api = useApiClient();
  const { status } = useAuth();
  return useQuery({
    queryKey: ['me'],
    queryFn: ({ signal }) => api.request('/me', { schema: meSchema, signal }),
    enabled: status === 'signed-in',
  });
}

/** Readiness of API, database, queue and storage (`GET /health/ready`, not under /api/v1). */
export function useSystemHealth() {
  const api = useMemo(() => createApiClient({ baseUrl: '', getAccessToken: async () => null }), []);
  return useQuery({
    queryKey: ['health'],
    queryFn: async ({ signal }) => {
      try {
        return await api.request('/health/ready', { schema: healthSchema, signal });
      } catch {
        return { status: 'degraded' as const };
      }
    },
    refetchInterval: 30_000,
  });
}
