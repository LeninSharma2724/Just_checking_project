import { useAuth } from '../stores/auth';

const BASE_URL = '/api';

const etagCache = new Map<string, { etag: string; data: any }>();

export interface PaginatedResponse<T> {
  success: boolean;
  data: T;
  pagination?: {
    total: number;
    page: number;
    perPage: number;
    totalPages: number;
  };
}

async function request<T>(
  method: string,
  endpoint: string,
  data?: any,
  extraHeaders?: Record<string, string>
): Promise<T> {
  const { getToken } = useAuth();
  const headers: Record<string, string> = {};

  const token = getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  if (data) {
    headers['Content-Type'] = 'application/json';
  }

  if (extraHeaders) {
    Object.assign(headers, extraHeaders);
  }

  const cacheKey = `${method}:${endpoint}`;
  if (method === 'GET') {
    const cached = etagCache.get(cacheKey);
    if (cached) {
      headers['If-None-Match'] = cached.etag;
    }
  }

  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers,
    body: data ? JSON.stringify(data) : undefined,
  });

  if (res.status === 304) {
    const cached = etagCache.get(cacheKey);
    if (cached) return cached.data;
  }

  const json = await res.json();

  if (!res.ok) {
    throw new Error(json.message || `Request failed: ${res.status}`);
  }

  const responseEtag = res.headers.get('etag');
  if (method === 'GET' && responseEtag) {
    etagCache.set(cacheKey, { etag: responseEtag, data: json });
  }

  const totalCount = res.headers.get('x-total-count');
  if (totalCount) {
    json.pagination = {
      total: parseInt(totalCount),
      page: parseInt(res.headers.get('x-page') || '1'),
      perPage: parseInt(res.headers.get('x-per-page') || '25'),
      totalPages: parseInt(res.headers.get('x-total-pages') || '1'),
    };
  }

  return json;
}

export function clearEtagCache() {
  etagCache.clear();
}

export const api = {
  login: (data: { username: string; password: string }) =>
    request<any>('POST', '/auth/login', data),
  register: (data: { username: string; password: string }) =>
    request<any>('POST', '/auth/register', data),
  getMe: () => request<any>('GET', '/auth/me'),

  getCurrencies: (page = 1, limit = 100) =>
    request<any>('GET', `/currencies?page=${page}&limit=${limit}`),
  getCurrency: (id: number) => request<any>('GET', `/currencies/${id}`),
  createCurrency: (data: { code: string; name: string; symbol: string }) =>
    request<any>('POST', '/currencies', data),
  updateCurrency: (
    id: number,
    data: { code: string; name: string; symbol: string }
  ) => request<any>('PUT', `/currencies/${id}`, data),
  deleteCurrency: (id: number) =>
    request<any>('DELETE', `/currencies/${id}`, undefined, {
      'X-Confirm-Delete': 'true',
    }),

  getRates: (page = 1, limit = 100) =>
    request<any>('GET', `/rates?page=${page}&limit=${limit}`),
  getRate: (base: string, target: string) =>
    request<any>('GET', `/rates/${base}/${target}`),
  createRate: (data: {
    base_currency_code: string;
    target_currency_code: string;
    rate: number;
  }) => request<any>('POST', '/rates', data),
  updateRate: (id: number, data: { rate: number }) =>
    request<any>('PUT', `/rates/${id}`, data),
  deleteRate: (id: number) =>
    request<any>('DELETE', `/rates/${id}`, undefined, {
      'X-Confirm-Delete': 'true',
    }),

  convert: (data: { from: string; to: string; amount: number }) =>
    request<any>('POST', '/convert', data),
  getConversions: (page = 1, limit = 100) =>
    request<any>('GET', `/conversions?page=${page}&limit=${limit}`),
};
