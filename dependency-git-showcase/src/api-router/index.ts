/**
 * VIEW LAYER + EXPORTS for api-router Service (Public Gateway)
 *
 * PRD REQUIREMENTS:
 * - Hono API endpoints, request/response handling, authentication middleware
 * - Single entry point for all client requests with unified API access
 *
 * MUST IMPLEMENT:
 * 1. Hono router with all API endpoints
 * 2. Authentication middleware for protected routes
 * 3. CORS headers for all responses
 * 4. Rate limiting middleware
 * 5. Request/response logging
 * 6. Health check endpoint
 * 7. Error handling middleware
 *
 * API ENDPOINTS:
 * - POST /auth/login - User authentication
 * - POST /auth/register - User registration
 * - GET /auth/validate - Token validation
 * - GET /products - Product listing
 * - GET /products/:id - Product details
 * - POST /orders - Create order
 * - GET /orders/:id - Order details
 * - POST /payments/process - Process payment
 * - GET /health - Health check
 *
 * INTERFACES TO EXPORT:
 * - handleRequest(path: string, method: string, body: any): Promise<Response>
 * - getHealthStatus(): Promise<HealthStatus>
 *
 * INTEGRATION POINTS:
 * - Routes requests to all backend services
 * - Primary entry point for external clients
 */

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { Service } from '@liquidmetal-ai/raindrop-framework';
import { Env } from './raindrop.gen';

interface HealthStatus {
  status: 'healthy' | 'unhealthy' | 'degraded';
  timestamp: string;
  services: Record<string, string>;
  uptime: number;
}

export default class extends Service<Env> {
  private startTime = Date.now();

  private createApp(): Hono<{ Bindings: Env }> {
    const app = new Hono<{ Bindings: Env }>();

    this.setupMiddleware(app);
    this.setupRoutes(app);

    return app;
  }

  private setupMiddleware(app: Hono<{ Bindings: Env }>) {
    // CORS middleware
    app.use('*', cors({
      origin: ['http://localhost:3000', 'https://*.raindrop.dev'],
      allowHeaders: ['Content-Type', 'Authorization'],
      allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      credentials: true,
    }));

    // Logging middleware
    app.use('*', logger());

    // Rate limiting middleware
    app.use('*', async (c, next) => {
      const clientIP = c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For') || 'unknown';
      const rateLimitKey = `rate_limit:${clientIP}:${Math.floor(Date.now() / 60000)}`;

      try {
        const current = await c.env.RATE_LIMIT_CACHE.get(rateLimitKey);
        const count = current ? parseInt(current) : 0;

        if (count >= 100) { // 100 requests per minute
          c.env.logger.warn('Rate limit exceeded', { clientIP, count });
          return c.json({ error: 'Rate limit exceeded. Try again later.' }, 429);
        }

        await c.env.RATE_LIMIT_CACHE.put(rateLimitKey, (count + 1).toString(), { expirationTtl: 60 });
        await next();
      } catch (error) {
        c.env.logger.error('Rate limiting error', { error: error instanceof Error ? error.message : String(error) });
        await next(); // Continue on cache errors
      }
    });

    // Error handling middleware
    app.onError((err, c) => {
      c.env.logger.error('API Router error', {
        error: err.message,
        stack: err.stack,
        path: c.req.path,
        method: c.req.method
      });

      return c.json({
        error: 'Internal server error',
        timestamp: new Date().toISOString(),
        path: c.req.path
      }, 500);
    });
  }

  private setupRoutes(app: Hono<{ Bindings: Env }>) {
    // Health check endpoint
    app.get('/health', async (c) => {
      try {
        const healthStatus = await this.getHealthStatus(c.env);
        return c.json(healthStatus);
      } catch (error) {
        c.env.logger.error('Health check failed', { error: error instanceof Error ? error.message : String(error) });
        return c.json({
          status: 'unhealthy',
          timestamp: new Date().toISOString(),
          error: 'Health check failed'
        }, 503);
      }
    });

    // Authentication routes
    app.post('/auth/login', async (c) => {
      try {
        const body = await c.req.json();
        c.env.logger.info('Auth login request', { email: body.email });

        const authRequest = new Request('http://internal/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });

        const response = await c.env.AUTH_SERVICE.fetch(authRequest);
        const result = await response.json();

        return c.json(result, response.status as any);
      } catch (error) {
        c.env.logger.error('Auth login error', { error: error instanceof Error ? error.message : String(error) });
        return c.json({ error: 'Authentication failed' }, 500 as any);
      }
    });

    app.post('/auth/register', async (c) => {
      try {
        const body = await c.req.json();
        c.env.logger.info('Auth register request', { email: body.email });

        const authRequest = new Request('http://internal/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });

        const response = await c.env.AUTH_SERVICE.fetch(authRequest);
        const result = await response.json();

        return c.json(result, response.status as any);
      } catch (error) {
        c.env.logger.error('Auth register error', { error: error instanceof Error ? error.message : String(error) });
        return c.json({ error: 'Registration failed' }, 500 as any);
      }
    });

    app.get('/auth/validate', async (c) => {
      try {
        const authHeader = c.req.header('Authorization');
        if (!authHeader) {
          return c.json({ error: 'Authorization header required' }, 401);
        }

        const authRequest = new Request('http://internal/validate', {
          method: 'GET',
          headers: { 'Authorization': authHeader }
        });

        const response = await c.env.AUTH_SERVICE.fetch(authRequest);
        const result = await response.json();

        return c.json(result, response.status as any);
      } catch (error) {
        c.env.logger.error('Auth validate error', { error: error instanceof Error ? error.message : String(error) });
        return c.json({ error: 'Token validation failed' }, 500 as any);
      }
    });

    // Product routes
    app.get('/products', async (c) => {
      try {
        const queryParams = c.req.query();
        const url = new URL('http://internal/products');
        Object.entries(queryParams).forEach(([key, value]) => {
          url.searchParams.set(key, value);
        });

        c.env.logger.info('Products list request', { params: queryParams });

        const productRequest = new Request(url.toString(), {
          method: 'GET',
          headers: c.req.header()
        });

        const response = await c.env.PRODUCT_SERVICE.fetch(productRequest);
        const result = await response.json();

        return c.json(result, response.status as any);
      } catch (error) {
        c.env.logger.error('Products list error', { error: error instanceof Error ? error.message : String(error) });
        return c.json({ error: 'Failed to fetch products' }, 500 as any);
      }
    });

    app.get('/products/:id', async (c) => {
      try {
        const productId = c.req.param('id');
        c.env.logger.info('Product details request', { productId });

        const productRequest = new Request(`http://internal/products/${productId}`, {
          method: 'GET',
          headers: c.req.header()
        });

        const response = await c.env.PRODUCT_SERVICE.fetch(productRequest);
        const result = await response.json();

        return c.json(result, response.status as any);
      } catch (error) {
        c.env.logger.error('Product details error', { error: error instanceof Error ? error.message : String(error) });
        return c.json({ error: 'Failed to fetch product details' }, 500 as any);
      }
    });

    // Order routes
    app.post('/orders', async (c) => {
      try {
        const body = await c.req.json();
        const authHeader = c.req.header('Authorization');

        if (!authHeader) {
          return c.json({ error: 'Authorization required' }, 401);
        }

        c.env.logger.info('Create order request', { userId: body.userId });

        const orderRequest = new Request('http://internal/orders', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': authHeader
          },
          body: JSON.stringify(body)
        });

        const response = await c.env.ORDER_SERVICE.fetch(orderRequest);
        const result = await response.json();

        return c.json(result, response.status as any);
      } catch (error) {
        c.env.logger.error('Create order error', { error: error instanceof Error ? error.message : String(error) });
        return c.json({ error: 'Failed to create order' }, 500 as any);
      }
    });

    app.get('/orders/:id', async (c) => {
      try {
        const orderId = c.req.param('id');
        const authHeader = c.req.header('Authorization');

        if (!authHeader) {
          return c.json({ error: 'Authorization required' }, 401);
        }

        c.env.logger.info('Order details request', { orderId });

        const orderRequest = new Request(`http://internal/orders/${orderId}`, {
          method: 'GET',
          headers: { 'Authorization': authHeader }
        });

        const response = await c.env.ORDER_SERVICE.fetch(orderRequest);
        const result = await response.json();

        return c.json(result, response.status as any);
      } catch (error) {
        c.env.logger.error('Order details error', { error: error instanceof Error ? error.message : String(error) });
        return c.json({ error: 'Failed to fetch order details' }, 500 as any);
      }
    });

    // Payment routes
    app.post('/payments/process', async (c) => {
      try {
        const body = await c.req.json();
        const authHeader = c.req.header('Authorization');

        if (!authHeader) {
          return c.json({ error: 'Authorization required' }, 401);
        }

        c.env.logger.info('Process payment request', {
          orderId: body.orderId,
          amount: body.amount
        });

        const paymentRequest = new Request('http://internal/payments/process', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': authHeader
          },
          body: JSON.stringify(body)
        });

        const response = await c.env.PAYMENT_SERVICE.fetch(paymentRequest);
        const result = await response.json();

        return c.json(result, response.status as any);
      } catch (error) {
        c.env.logger.error('Process payment error', { error: error instanceof Error ? error.message : String(error) });
        return c.json({ error: 'Payment processing failed' }, 500 as any);
      }
    });

    // Catch-all for undefined routes
    app.notFound((c) => {
      c.env.logger.warn('Route not found', {
        path: c.req.path,
        method: c.req.method
      });
      return c.json({
        error: 'Route not found',
        path: c.req.path,
        method: c.req.method
      }, 404);
    });
  }

  async fetch(request: Request, env: Env): Promise<Response> {
    const app = this.createApp();
    return app.fetch(request, env);
  }

  async handleRequest(path: string, method: string, body: any): Promise<Response> {
    const url = new URL(path, 'http://localhost');
    const request = new Request(url.toString(), {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });

    return this.fetch(request, {} as Env);
  }

  async getHealthStatus(env: Env): Promise<HealthStatus> {
    const services: Record<string, string> = {};
    const uptime = Date.now() - this.startTime;

    // Check service health by attempting basic requests
    const serviceChecks = [
      { name: 'auth', service: env.AUTH_SERVICE },
      { name: 'product', service: env.PRODUCT_SERVICE },
      { name: 'order', service: env.ORDER_SERVICE },
      { name: 'payment', service: env.PAYMENT_SERVICE },
      { name: 'user', service: env.USER_SERVICE },
      { name: 'inventory', service: env.INVENTORY_SERVICE },
      { name: 'cache', service: env.CACHE_SERVICE },
      { name: 'email', service: env.EMAIL_SERVICE },
      { name: 'analytics', service: env.ANALYTICS_SERVICE }
    ];

    await Promise.allSettled(serviceChecks.map(async ({ name, service }) => {
      try {
        const healthRequest = new Request('http://internal/health', {
          method: 'GET',
          headers: { 'Accept': 'application/json' }
        });

        const response = await service.fetch(healthRequest);
        services[name] = response.ok ? 'healthy' : 'unhealthy';
      } catch (error) {
        services[name] = 'unhealthy';
      }
    }));

    const healthyCount = Object.values(services).filter(status => status === 'healthy').length;
    const totalCount = Object.keys(services).length;

    let overallStatus: 'healthy' | 'unhealthy' | 'degraded';
    if (healthyCount === totalCount) {
      overallStatus = 'healthy';
    } else if (healthyCount >= totalCount * 0.7) {
      overallStatus = 'degraded';
    } else {
      overallStatus = 'unhealthy';
    }

    return {
      status: overallStatus,
      timestamp: new Date().toISOString(),
      services,
      uptime
    };
  }
}
