import { readdirSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DRIZZLE_DIR = resolve(__dirname, '../../drizzle');

function normalizeParam(value: unknown): string | number | null | Uint8Array {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'string' || typeof value === 'number') return value;
  if (value instanceof Uint8Array) return value;
  return String(value);
}

interface SqliteStatementWithArrays {
  all: (...params: unknown[]) => unknown[];
  get: (...params: unknown[]) => unknown;
  run: (...params: unknown[]) => { changes: number | bigint; lastInsertRowid: number | bigint };
  setReturnArrays?: (enabled: boolean) => void;
}

class InMemoryD1PreparedStatement {
  private boundParams: Array<string | number | null | Uint8Array> = [];

  constructor(
    private readonly sqlite: DatabaseSync,
    private readonly query: string,
  ) {}

  bind(...values: unknown[]): this {
    this.boundParams = values.map(normalizeParam);
    return this;
  }

  async all<T = Record<string, unknown>>(): Promise<{
    results: T[];
    success: true;
    meta: Record<string, unknown>;
  }> {
    const stmt = this.sqlite.prepare(this.query) as unknown as SqliteStatementWithArrays;
    const rows = stmt.all(...this.boundParams) as T[];
    return { results: rows, success: true, meta: {} };
  }

  async raw<T = unknown[]>(options?: { columnNames?: boolean }): Promise<T[]> {
    const stmt = this.sqlite.prepare(this.query) as unknown as SqliteStatementWithArrays;
    if (typeof stmt.setReturnArrays === 'function') {
      stmt.setReturnArrays(true);
      const rows = stmt.all(...this.boundParams) as T[];
      if (options?.columnNames) {
        return rows;
      }
      return rows;
    }
    const rows = stmt.all(...this.boundParams) as Record<string, unknown>[];
    return rows.map((row) => Object.values(row)) as T[];
  }

  async first<T = unknown>(colName?: string): Promise<T | null> {
    const stmt = this.sqlite.prepare(this.query) as unknown as SqliteStatementWithArrays;
    const row = stmt.get(...this.boundParams) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (colName) {
      return (row[colName] as T) ?? null;
    }
    return row as T;
  }

  async run(): Promise<{
    results: never[];
    success: true;
    meta: { changes: number; last_row_id: number };
  }> {
    const stmt = this.sqlite.prepare(this.query) as unknown as SqliteStatementWithArrays;
    const info = stmt.run(...this.boundParams);
    return {
      results: [],
      success: true,
      meta: {
        changes: Number(info.changes),
        last_row_id: Number(info.lastInsertRowid),
      },
    };
  }
}

export function createInMemoryD1(): D1Database {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');
  const migrationFiles = readdirSync(DRIZZLE_DIR)
    .filter((file) => file.endsWith('.sql'))
    .sort();
  for (const file of migrationFiles) {
    const sql = readFileSync(resolve(DRIZZLE_DIR, file), 'utf-8');
    sqlite.exec(sql);
  }

  const db = {
    prepare(query: string) {
      return new InMemoryD1PreparedStatement(sqlite, query);
    },
    async batch(statements: InMemoryD1PreparedStatement[]) {
      const results = [];
      for (const stmt of statements) {
        results.push(await stmt.all());
      }
      return results;
    },
    async exec(query: string) {
      sqlite.exec(query);
      return { count: 1, duration: 0 };
    },
    withSession() {
      return db;
    },
    async dump() {
      return new ArrayBuffer(0);
    },
  };

  return db as unknown as D1Database;
}
