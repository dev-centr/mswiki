/**
 * Re-exported multi-backend database adapters from `@dev-centr/graphwiki/db-adapter`.
 * Enables MSWiki to run on Cloudflare D1, Turso / libSQL, or local Node 24 `node:sqlite`.
 */
export {
  createD1Adapter,
  createLibSqlAdapter,
  createNodeSqliteAdapter,
  type D1DatabaseLike,
  type DbAdapter,
  type DbRunResult,
  type DbStatement,
  type LibSqlClientLike,
} from "@dev-centr/graphwiki/db-adapter";
