// Shared Types for E-commerce DependencyGit Demo Application
// Critical interfaces used across components for inter-service communication

// ===== AUTHENTICATION & USERS =====
export interface User {
  id: number;
  email: string;
  name: string;
  role: 'customer' | 'admin' | 'staff';
  total_spent: number;
  created_at: Date;
  updated_at: Date;
}

export interface UserContext {
  id: number;
  email: string;
  name: string;
  role: 'customer' | 'admin' | 'staff';
  sessionId: string;
}

export interface AuthResult {
  success: boolean;
  token?: string;
  user?: UserContext;
  error?: string;
}

export interface TokenResult {
  success: boolean;
  token?: string;
  error?: string;
}

// ===== PRODUCTS & INVENTORY =====
export interface Product {
  id: number;
  sku: string;
  name: string;
  description?: string;
  price: number;
  category: string;
  image_url?: string;
  created_at: Date;
}

export interface ProductWithInventory extends Product {
  stock: number;
  warehouse?: string;
  reservedBy?: string;
}

export interface ProductQuery {
  category?: string;
  limit?: number;
  offset?: number;
  search?: string;
}

export interface ProductList {
  products: ProductWithInventory[];
  total: number;
  hasMore: boolean;
}

export interface InventoryStatus {
  available: number;
  warehouse: string;
  reservedBy?: string;
  shippingEta?: Date;
}

export interface StockLevel {
  sku: string;
  available: number;
  reserved: number;
  total: number;
}

export interface ReservationRequest {
  sku: string;
  quantity: number;
  userId: string;
}

export interface ReservationResult {
  success: boolean;
  reservationId?: string;
  expiresAt?: Date;
  error?: string;
}

// ===== ORDERS & PAYMENTS =====
export interface Order {
  id: number;
  user_id: number;
  total: number;
  status: 'pending' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'refunded';
  payment_intent_id?: string;
  created_at: Date;
  updated_at: Date;
}

export interface OrderItem {
  id: number;
  order_id: number;
  product_id: number;
  quantity: number;
  price: number;
  total: number;
}

export interface OrderRequest {
  items: {
    productId: string;
    quantity: number;
    reservationId: string;
  }[];
  shippingAddress: {
    street: string;
    city: string;
    state: string;
    zipCode: string;
    phone: string;
  };
  paymentMethodId: string;
}

export interface OrderResult {
  success: boolean;
  orderId?: number;
  total?: number;
  estimatedDelivery?: Date;
  error?: string;
}

export interface PaymentRequest {
  amount: number;
  currency: string;
  paymentMethodId: string;
  customerId: string;
  metadata?: Record<string, any>;
}

export interface PaymentResult {
  success: boolean;
  paymentIntentId?: string;
  error?: string;
}

export interface RefundResult {
  success: boolean;
  refundId?: string;
  error?: string;
}

export interface PaymentStatus {
  id: string;
  status: 'pending' | 'succeeded' | 'failed' | 'cancelled';
  amount: number;
  currency: string;
}

// ===== ANALYTICS & EVENTS =====
export interface AnalyticsEvent {
  event: string;
  userId?: string;
  properties: Record<string, any>;
  timestamp?: Date;
}

export interface Metrics {
  totalUsers: number;
  totalOrders: number;
  totalRevenue: number;
  conversionRate: number;
  averageOrderValue: number;
}

// ===== CACHE & SESSIONS =====
export interface CacheOptions {
  ttl?: number;
  tags?: string[];
}

// ===== API RESPONSES =====
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: Date;
  uptime: number;
  services: Record<string, 'healthy' | 'unhealthy'>;
}

// ===== ERROR TYPES =====
export class ValidationError extends Error {
  constructor(message: string, public field?: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class NotFoundError extends Error {
  constructor(message: string, public resource?: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

export class AuthenticationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthenticationError';
  }
}

export class AuthorizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthorizationError';
  }
}

export class ConflictError extends Error {
  constructor(message: string, public resource?: string) {
    super(message);
    this.name = 'ConflictError';
  }
}

// ===== UTILITY TYPES =====
export type OrderStatus = Order['status'];
export type UserRole = User['role'];
export type PaymentStatusType = PaymentStatus['status'];

// Type guards for runtime type checking
export function isUser(obj: any): obj is User {
  return obj && typeof obj.id === 'number' && typeof obj.email === 'string';
}

export function isOrder(obj: any): obj is Order {
  return obj && typeof obj.id === 'number' && typeof obj.user_id === 'number';
}

export function isProduct(obj: any): obj is Product {
  return obj && typeof obj.id === 'number' && typeof obj.sku === 'string';
}