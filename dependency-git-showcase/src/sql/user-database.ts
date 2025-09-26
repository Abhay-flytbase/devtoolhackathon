// User Database Schema - SmartSQL resource for user management
export const createTables = async () => {
  const statements = [
    `CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT DEFAULT 'customer' CHECK (role IN ('customer', 'admin', 'staff')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS user_sessions (
      session_id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    )`,
    `CREATE INDEX IF NOT EXISTS idx_users_email ON users (email)`,
    `CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions (user_id)`,
    `CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at ON user_sessions (expires_at)`
  ];
  return statements;
};

export interface User {
  id: number;
  email: string;
  password_hash: string;
  name: string;
  role: 'customer' | 'admin' | 'staff';
  created_at: Date;
  updated_at: Date;
}

export interface UserSession {
  session_id: string;
  user_id: number;
  expires_at: Date;
  created_at: Date;
}

// Helper types for user operations
export interface CreateUserData {
  email: string;
  password_hash: string;
  name: string;
  role?: 'customer' | 'admin' | 'staff';
}

export interface UpdateUserData {
  email?: string;
  password_hash?: string;
  name?: string;
  role?: 'customer' | 'admin' | 'staff';
}