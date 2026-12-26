import { fetchRates } from './api';
import type { RatesResponse } from '../shared/types';

/** Cache singkat di sisi klien; Worker tetap menyimpan cache utama di D1. */
const CACHE_TTL = 15 * 60 * 1000;
const cache = new Map<string, { data: RatesResponse; expiresAt: number }>();
const inflight = new Map<string, Promise<RatesResponse>>();

export function loadRates(base: string): Promise<RatesResponse> {
  const cached = cache.get(base);
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.data);

  const pending = inflight.get(base);
  if (pending) return pending;

  const request = fetchRates(base)
    .then((data) => {
      cache.set(base, { data, expiresAt: Date.now() + CACHE_TTL });
      return data;
    })
    .finally(() => {
      if (inflight.get(base) === request) inflight.delete(base);
    });

  inflight.set(base, request);
  return request;
}
