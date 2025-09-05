// server/database.js (ESM version)

import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import path from "path";
import { fileURLToPath } from "url";

// Fix __dirname for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize database
const db = new Database(path.join(__dirname, "chat.db"));

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    username TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id)
  )
`);

// Prepared statements
const getUser = db.prepare("SELECT * FROM users WHERE username = ?");
const createUser = db.prepare(
  "INSERT INTO users (username, password) VALUES (?, ?)"
);
const getMessages = db.prepare(
  "SELECT * FROM messages ORDER BY created_at ASC LIMIT 50"
);
const createMessage = db.prepare(
  "INSERT INTO messages (user_id, username, content) VALUES (?, ?, ?)"
);
const getUserById = db.prepare("SELECT * FROM users WHERE id = ?");

// Database functions
export const User = {
  async create(username, password) {
    try {
      const hashedPassword = await bcrypt.hash(password, 10);
      const result = createUser.run(username, hashedPassword);
      return { id: result.lastInsertRowid, username };
    } catch (error) {
      if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
        throw new Error("Username already exists");
      }
      throw error;
    }
  },

  async findByUsername(username) {
    return getUser.get(username);
  },

  async findById(id) {
    return getUserById.get(id);
  },

  async validatePassword(user, password) {
    return bcrypt.compare(password, user.password);
  },
};

export const Message = {
  getAll() {
    return getMessages.all();
  },

  create(userId, username, content) {
    const result = createMessage.run(userId, username, content);
    return {
      id: result.lastInsertRowid,
      user_id: userId,
      username,
      content,
      created_at: new Date().toISOString(),
    };
  },
};

export { db };
