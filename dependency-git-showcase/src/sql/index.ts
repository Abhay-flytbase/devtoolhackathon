// SmartSQL Schema Index - Centralized exports for all database schemas

// Export specific create functions with unique names
export { createTables as createUserTables } from './user-database';
export { createTables as createProductTables } from './product-database';
export { createTables as createOrderTables } from './order-database';
export { createTables as createInventoryTables } from './inventory-database';

// Export all interfaces with explicit names
export type {
  User,
  UserSession,
  CreateUserData,
  UpdateUserData
} from './user-database';

export type {
  Product,
  ProductReview,
  CreateProductData,
  UpdateProductData,
  CreateReviewData,
  ProductWithStats
} from './product-database';

export type {
  Order,
  OrderItem,
  CreateOrderData,
  CreateOrderItemData,
  UpdateOrderData,
  OrderWithItems,
  OrderSummary
} from './order-database';

export type {
  Inventory,
  InventoryReservation,
  CreateInventoryData,
  UpdateInventoryData,
  CreateReservationData,
  InventoryStatus,
  StockMovement
} from './inventory-database';

// Database initialization helper
export const initializeAllDatabases = async () => {
  const { createTables: createUserTables } = await import('./user-database');
  const { createTables: createProductTables } = await import('./product-database');
  const { createTables: createOrderTables } = await import('./order-database');
  const { createTables: createInventoryTables } = await import('./inventory-database');

  return {
    userStatements: await createUserTables(),
    productStatements: await createProductTables(),
    orderStatements: await createOrderTables(),
    inventoryStatements: await createInventoryTables(),
  };
};