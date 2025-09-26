// Inventory Database Schema - SmartSQL resource for inventory management
export const createTables = async () => {
  const statements = [
    `CREATE TABLE IF NOT EXISTS inventory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT UNIQUE NOT NULL,
      available_stock INTEGER NOT NULL DEFAULT 0 CHECK (available_stock >= 0),
      reserved_stock INTEGER NOT NULL DEFAULT 0 CHECK (reserved_stock >= 0),
      warehouse_location TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (sku) REFERENCES products (sku) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS inventory_reservations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      user_id INTEGER NOT NULL,
      reservation_id TEXT UNIQUE NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (sku) REFERENCES inventory (sku) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    )`,
    `CREATE INDEX IF NOT EXISTS idx_inventory_sku ON inventory (sku)`,
    `CREATE INDEX IF NOT EXISTS idx_inventory_available_stock ON inventory (available_stock)`,
    `CREATE INDEX IF NOT EXISTS idx_inventory_warehouse_location ON inventory (warehouse_location)`,
    `CREATE INDEX IF NOT EXISTS idx_inventory_reservations_sku ON inventory_reservations (sku)`,
    `CREATE INDEX IF NOT EXISTS idx_inventory_reservations_user_id ON inventory_reservations (user_id)`,
    `CREATE INDEX IF NOT EXISTS idx_inventory_reservations_reservation_id ON inventory_reservations (reservation_id)`,
    `CREATE INDEX IF NOT EXISTS idx_inventory_reservations_expires_at ON inventory_reservations (expires_at)`
  ];
  return statements;
};

export interface Inventory {
  id: number;
  sku: string;
  available_stock: number;
  reserved_stock: number;
  warehouse_location?: string;
  updated_at: Date;
}

export interface InventoryReservation {
  id: number;
  sku: string;
  quantity: number;
  user_id: number;
  reservation_id: string;
  expires_at: Date;
  created_at: Date;
}

// Helper types for inventory operations
export interface CreateInventoryData {
  sku: string;
  available_stock: number;
  reserved_stock?: number;
  warehouse_location?: string;
}

export interface UpdateInventoryData {
  available_stock?: number;
  reserved_stock?: number;
  warehouse_location?: string;
}

export interface CreateReservationData {
  sku: string;
  quantity: number;
  user_id: number;
  reservation_id: string;
  expires_at: Date;
}

export interface InventoryStatus {
  sku: string;
  total_stock: number;
  available_stock: number;
  reserved_stock: number;
  is_in_stock: boolean;
  low_stock_threshold?: number;
  is_low_stock?: boolean;
}

export interface StockMovement {
  sku: string;
  movement_type: 'increase' | 'decrease' | 'reserve' | 'release';
  quantity: number;
  reason?: string;
  reference_id?: string;
}