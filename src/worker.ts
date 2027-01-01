import { DurableObject } from "cloudflare:workers";
import { handleRequest } from "../dist/server/server.js";
import { setMsWikiDb } from "./server/api.ts";
import { MSWIKI_SCHEMA_SQL } from "./server/schema.ts";
import { seedMsWikiDatabase } from "./server/seed-ms.ts";
import type { DatabaseSync } from "node:sqlite";

interface SqlCursor {
  toArray(): Record<string, unknown>[];
  rowsWritten?: number;
}

interface SqlStorageLike {
  exec(query: string, ...bindings: unknown[]): SqlCursor;
}

interface Env {
  MSWIKI_DO: DurableObjectNamespace<MsWikiDO>;
  ASSETS: Fetcher;
  MSWIKI_PUBLIC_URL?: string;
  MSWIKI_SITE_NAME?: string;
  CONFIG_SIGNING_SECRET?: string;
  MSWIKI_API_TOKEN?: string;
  SESSION_SECRET?: string;
}

function normalizeParam(value: unknown): unknown {
  if (value === undefined) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  return value;
}

function splitSqlStatements(sqlText: string): string[] {
  const statements: string[] = [];
  let buf = "";
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < sqlText.length; i++) {
    const ch = sqlText[i];
    const next = sqlText[i + 1];
    if (ch === "'" && !inDouble) {
      buf += ch;
      if (inSingle && next === "'") {
        buf += next;
        i++;
      } else {
        inSingle = !inSingle;
      }
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      buf += ch;
      continue;
    }
    if (!inSingle && !inDouble && ch === "-" && next === "-") {
      while (i < sqlText.length && sqlText[i] !== "\n") i++;
      continue;
    }
    if (!inSingle && !inDouble && ch === ";") {
      const trimmed = buf.trim();
      if (trimmed) statements.push(trimmed);
      buf = "";
      continue;
    }
    buf += ch;
  }
  const tail = buf.trim();
  if (tail) statements.push(tail);
  return statements;
}

function isIgnoredDoStatement(stmt: string): boolean {
  const s = stmt.trim().replace(/;+\s*$/, "");
  if (!s) return true;
  if (/^PRAGMA\s+(journal_mode|foreign_keys)\b/i.test(s)) return true;
  if (/^(BEGIN(\s+(IMMEDIATE|DEFERRED|EXCLUSIVE))?|COMMIT|END|ROLLBACK)$/i.test(s)) return true;
  return false;
}

function createDoSqliteShim(sql: SqlStorageLike) {
  return {
    exec(sqlText: string): void {
      const filtered = splitSqlStatements(sqlText).filter((s) => !isIgnoredDoStatement(s));
      if (!filtered.length) return;
      try {
        sql.exec(filtered.join(";\n") + ";");
      } catch {
        for (const stmt of filtered) {
          sql.exec(stmt);
        }
      }
    },
    prepare(query: string) {
      const pragmaMatch = query.trim().match(/^PRAGMA\s+table_info\s*\(\s*([A-Za-z0-9_]+)\s*\)\s*;?$/i);
      return {
        all(...rawParams: unknown[]): Record<string, unknown>[] {
          const params = rawParams.map(normalizeParam);
          if (pragmaMatch) {
            try {
              return sql.exec(query, ...params).toArray();
            } catch {
              return sql.exec("SELECT name FROM pragma_table_info(?)", pragmaMatch[1]).toArray();
            }
          }
          return sql.exec(query, ...params).toArray();
        },
        get(...rawParams: unknown[]): Record<string, unknown> | undefined {
          const params = rawParams.map(normalizeParam);
          if (pragmaMatch) {
            try {
              const rows = sql.exec(query, ...params).toArray();
              return rows.length ? rows[0] : undefined;
            } catch {
              const rows = sql.exec("SELECT name FROM pragma_table_info(?)", pragmaMatch[1]).toArray();
              return rows.length ? rows[0] : undefined;
            }
          }
          const rows = sql.exec(query, ...params).toArray();
          return rows.length ? rows[0] : undefined;
        },
        run(...rawParams: unknown[]): { changes: number; lastInsertRowid: number } {
          const params = rawParams.map(normalizeParam);
          const cursor = sql.exec(query, ...params);
          const changes = Number(cursor.rowsWritten ?? 0);
          let lastInsertRowid = 0;
          if (/^\s*INSERT\b/i.test(query)) {
            const rows = sql.exec("SELECT last_insert_rowid() AS id").toArray();
            lastInsertRowid = Number(rows[0]?.id ?? 0);
          }
          return { changes, lastInsertRowid };
        },
      };
    },
  };
}

function applyWorkerEnv(env: Env): void {
  if (typeof process === "undefined" || !process.env) return;
  process.env.MSWIKI_PUBLIC_URL = env.MSWIKI_PUBLIC_URL || "https://mswiki.link";
  process.env.MSWIKI_SITE_NAME = env.MSWIKI_SITE_NAME || "MSWiki";
  if (env.CONFIG_SIGNING_SECRET) process.env.CONFIG_SIGNING_SECRET = env.CONFIG_SIGNING_SECRET;
  if (env.MSWIKI_API_TOKEN) process.env.MSWIKI_API_TOKEN = env.MSWIKI_API_TOKEN;
  if (env.SESSION_SECRET) process.env.SESSION_SECRET = env.SESSION_SECRET;
}

export class MsWikiDO extends DurableObject<Env> {
  private readonly db: ReturnType<typeof createDoSqliteShim>;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.db = createDoSqliteShim(ctx.storage.sql as unknown as SqlStorageLike);

    ctx.blockConcurrencyWhile(async () => {
      this.db.exec(MSWIKI_SCHEMA_SQL);
      const pageCols = new Set(
        (this.db.prepare("PRAGMA table_info(pages)").all() as Array<{ name: string }>).map((c) => c.name)
      );
      if (!pageCols.has("is_disambiguation")) {
        this.db.exec("ALTER TABLE pages ADD COLUMN is_disambiguation INTEGER NOT NULL DEFAULT 0;");
      }
      seedMsWikiDatabase(this.db as unknown as DatabaseSync);
    });
  }

  async fetch(request: Request): Promise<Response> {
    applyWorkerEnv(this.env);
    setMsWikiDb(this.db as unknown as DatabaseSync);
    return await handleRequest(request);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const stub = env.MSWIKI_DO.getByName("mswiki-prod-v1");
    return await stub.fetch(request);
  },
} satisfies ExportedHandler<Env>;
