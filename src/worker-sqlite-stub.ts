export class DatabaseSync {
  constructor() {
    throw new Error("node:sqlite is unavailable in Cloudflare Workers; use the Durable Object SqlStorage shim.");
  }
}
