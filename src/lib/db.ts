import Database from "better-sqlite3";

let db: Database.Database | null = null;

/**
 * Returns the singleton in-memory demo database, seeding it on first access.
 * Data resets on every process restart by design.
 */
export function getDb(): Database.Database {
  if (db) {
    return db;
  }

  db = new Database(":memory:");
  db.pragma("journal_mode = WAL");
  seed(db);
  return db;
}

function seed(database: Database.Database): void {
  database.exec(`
    CREATE TABLE users (
      id    INTEGER PRIMARY KEY,
      name  TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      role  TEXT NOT NULL DEFAULT 'user'
    );

    CREATE TABLE products (
      id    INTEGER PRIMARY KEY,
      name  TEXT NOT NULL,
      price REAL NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0
    );
  `);

  const insertUser = database.prepare(
    "INSERT INTO users (id, name, email, role) VALUES (?, ?, ?, ?)",
  );
  const users: ReadonlyArray<[number, string, string, string]> = [
    [1, "Ada Lovelace", "ada@example.com", "admin"],
    [2, "Alan Turing", "alan@example.com", "user"],
    [3, "Grace Hopper", "grace@example.com", "user"],
  ];
  for (const u of users) {
    insertUser.run(...u);
  }

  const insertProduct = database.prepare(
    "INSERT INTO products (id, name, price, stock) VALUES (?, ?, ?, ?)",
  );
  const products: ReadonlyArray<[number, string, number, number]> = [
    [1, "Mechanical Keyboard", 89.99, 42],
    [2, "USB-C Hub", 34.5, 120],
    [3, "Noise-cancelling Headphones", 199.0, 17],
  ];
  for (const p of products) {
    insertProduct.run(...p);
  }
}

/** Close the singleton connection (used during graceful shutdown). */
export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}
