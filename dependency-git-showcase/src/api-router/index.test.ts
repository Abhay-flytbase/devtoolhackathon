import { expect, test } from 'vitest';
import ApiRouter from './index.js';

// Mock environment for testing
const mockEnv = {
  AUTH_SERVICE: { fetch: async () => new Response(JSON.stringify({ success: true }), { status: 200 }) },
  PRODUCT_SERVICE: { fetch: async () => new Response(JSON.stringify({ products: [] }), { status: 200 }) },
  ORDER_SERVICE: { fetch: async () => new Response(JSON.stringify({ orders: [] }), { status: 200 }) },
  PAYMENT_SERVICE: { fetch: async () => new Response(JSON.stringify({ success: true }), { status: 200 }) },
  USER_SERVICE: { fetch: async () => new Response(JSON.stringify({ users: [] }), { status: 200 }) },
  INVENTORY_SERVICE: { fetch: async () => new Response(JSON.stringify({ inventory: [] }), { status: 200 }) },
  CACHE_SERVICE: { fetch: async () => new Response(JSON.stringify({ status: 'ok' }), { status: 200 }) },
  EMAIL_SERVICE: { fetch: async () => new Response(JSON.stringify({ status: 'ok' }), { status: 200 }) },
  ANALYTICS_SERVICE: { fetch: async () => new Response(JSON.stringify({ status: 'ok' }), { status: 200 }) },
  RATE_LIMIT_CACHE: {
    get: async () => null,
    put: async () => {}
  },
  logger: {
    info: () => {},
    warn: () => {},
    error: () => {}
  }
} as any;

test('health endpoint returns proper response instead of "Request received"', async () => {
  const router = new ApiRouter(mockEnv, mockEnv);
  const request = new Request('http://localhost/health', { method: 'GET' });

  const response = await router.fetch(request, mockEnv);
  const text = await response.text();

  expect(response.status).toBe(200);
  expect(text).not.toBe('Request received');
  expect(response.headers.get('content-type')).toContain('application/json');

  const data = JSON.parse(text);
  expect(data).toHaveProperty('status');
  expect(data).toHaveProperty('timestamp');
  expect(data).toHaveProperty('services');
  expect(data).toHaveProperty('uptime');
});

test('auth login endpoint routes to auth service', async () => {
  const router = new ApiRouter(mockEnv, mockEnv);
  const request = new Request('http://localhost/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'test@example.com', password: 'password' })
  });

  const response = await router.fetch(request, mockEnv);
  const text = await response.text();

  expect(response.status).toBe(200);
  expect(text).not.toBe('Request received');
  expect(response.headers.get('content-type')).toContain('application/json');

  const data = JSON.parse(text);
  expect(data).toHaveProperty('success');
  expect(data.success).toBe(true);
});

test('products endpoint routes to product service', async () => {
  const router = new ApiRouter(mockEnv, mockEnv);
  const request = new Request('http://localhost/products', { method: 'GET' });

  const response = await router.fetch(request, mockEnv);
  const text = await response.text();

  expect(response.status).toBe(200);
  expect(text).not.toBe('Request received');
  expect(response.headers.get('content-type')).toContain('application/json');

  const data = JSON.parse(text);
  expect(data).toHaveProperty('products');
  expect(Array.isArray(data.products)).toBe(true);
});

test('undefined routes return 404', async () => {
  const router = new ApiRouter(mockEnv, mockEnv);
  const request = new Request('http://localhost/nonexistent', { method: 'GET' });

  const response = await router.fetch(request, mockEnv);
  const text = await response.text();

  expect(response.status).toBe(404);
  expect(text).not.toBe('Request received');
  expect(response.headers.get('content-type')).toContain('application/json');

  const data = JSON.parse(text);
  expect(data).toHaveProperty('error');
  expect(data.error).toBe('Route not found');
});
