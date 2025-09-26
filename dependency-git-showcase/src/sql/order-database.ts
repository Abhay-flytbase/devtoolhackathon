// Order Database Schema - SmartSQL resource for order management
export const createTables = async () => {
  const statements = [
    `CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      total DECIMAL(10,2) NOT NULL CHECK (total >= 0),
      status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded')),
      payment_intent_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      price DECIMAL(10,2) NOT NULL CHECK (price >= 0),
      total DECIMAL(10,2) NOT NULL CHECK (total >= 0),
      FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE RESTRICT
    )`,
    `CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders (user_id)`,
    `CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status)`,
    `CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders (created_at)`,
    `CREATE INDEX IF NOT EXISTS idx_orders_payment_intent_id ON orders (payment_intent_id)`,
    `CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items (order_id)`,
    `CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON order_items (product_id)`
  ];
  return statements;
};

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

// Helper types for order operations
export interface CreateOrderData {
  user_id: number;
  total: number;
  payment_intent_id?: string;
  items: CreateOrderItemData[];
}

export interface CreateOrderItemData {
  product_id: number;
  quantity: number;
  price: number;
  total: number;
}

export interface UpdateOrderData {
  status?: 'pending' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'refunded';
  payment_intent_id?: string;
}

export interface OrderWithItems extends Order {
  items: OrderItem[];
}

export interface OrderSummary {
  order_count: number;
  total_revenue: number;
  average_order_value: number;
}