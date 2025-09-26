// Product Database Schema - SmartSQL resource for product catalog management
export const createTables = async () => {
  const statements = [
    `CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      price DECIMAL(10,2) NOT NULL CHECK (price >= 0),
      category TEXT NOT NULL,
      image_url TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS product_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
      comment TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
      UNIQUE (product_id, user_id)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_products_sku ON products (sku)`,
    `CREATE INDEX IF NOT EXISTS idx_products_category ON products (category)`,
    `CREATE INDEX IF NOT EXISTS idx_products_price ON products (price)`,
    `CREATE INDEX IF NOT EXISTS idx_product_reviews_product_id ON product_reviews (product_id)`,
    `CREATE INDEX IF NOT EXISTS idx_product_reviews_user_id ON product_reviews (user_id)`,
    `CREATE INDEX IF NOT EXISTS idx_product_reviews_rating ON product_reviews (rating)`
  ];
  return statements;
};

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

export interface ProductReview {
  id: number;
  product_id: number;
  user_id: number;
  rating: number;
  comment?: string;
  created_at: Date;
}

// Helper types for product operations
export interface CreateProductData {
  sku: string;
  name: string;
  description?: string;
  price: number;
  category: string;
  image_url?: string;
}

export interface UpdateProductData {
  sku?: string;
  name?: string;
  description?: string;
  price?: number;
  category?: string;
  image_url?: string;
}

export interface CreateReviewData {
  product_id: number;
  user_id: number;
  rating: number;
  comment?: string;
}

export interface ProductWithStats extends Product {
  average_rating?: number;
  review_count?: number;
}