import type { DatabaseSync } from "node:sqlite";

export interface AdminNotificationRow {
  id: number;
  kind: string;
  title: string;
  body: string;
  action_url: string;
  delivery_channel: string;
  delivery_status: string;
  read_at: string | null;
  created_at: string;
}

export class AdminNotifier {
  private readonly db: DatabaseSync;
  private readonly fetchImpl: typeof fetch;

  constructor(db: DatabaseSync, fetchImpl: typeof fetch = fetch) {
    this.db = db;
    this.fetchImpl = fetchImpl;
  }

  configuredTiers() {
    return {
      tier0Inbox: true,
      tier0Webhook: Boolean(process.env.ADMIN_WEBHOOK_URL),
      tier1Relay: Boolean(process.env.FEDERATION_NOTIFY_RELAY_URL && process.env.ADMIN_NOTIFY_EMAIL),
      tier1Smtp: Boolean(process.env.SMTP_URL),
      tier2DomainMail: Boolean(process.env.MAIL_API_KEY && process.env.MAIL_FROM && process.env.ADMIN_NOTIFY_EMAIL),
    };
  }

  async notify(input: { kind: string; title: string; body: string; actionUrl?: string }) {
    let channel = "inbox";
    let status = "stored";
    let detail: string | undefined;

    if (process.env.ADMIN_WEBHOOK_URL) {
      channel = "webhook";
      try {
        const res = await this.fetchImpl(process.env.ADMIN_WEBHOOK_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: input.kind,
            title: input.title,
            body: input.body,
            actionUrl: input.actionUrl ?? "",
            sentAt: new Date().toISOString(),
          }),
        });
        status = res.ok ? "delivered" : "failed";
        detail = `HTTP ${res.status}`;
      } catch (err) {
        status = "failed";
        detail = err instanceof Error ? err.message : String(err);
      }
    } else if (process.env.FEDERATION_NOTIFY_RELAY_URL && process.env.ADMIN_NOTIFY_EMAIL) {
      channel = "relay_email";
      try {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (process.env.FEDERATION_NOTIFY_RELAY_TOKEN) {
          headers.Authorization = `Bearer ${process.env.FEDERATION_NOTIFY_RELAY_TOKEN}`;
        }
        const res = await this.fetchImpl(process.env.FEDERATION_NOTIFY_RELAY_URL, {
          method: "POST",
          headers,
          body: JSON.stringify({
            to: process.env.ADMIN_NOTIFY_EMAIL,
            subject: input.title,
            text: `${input.body}${input.actionUrl ? `\n\nReview (admin sign-in required): ${input.actionUrl}` : ""}`,
          }),
        });
        status = res.ok ? "delivered" : "failed";
        detail = `HTTP ${res.status}`;
      } catch (err) {
        status = "failed";
        detail = err instanceof Error ? err.message : String(err);
      }
    } else if (process.env.MAIL_API_KEY && process.env.MAIL_FROM && process.env.ADMIN_NOTIFY_EMAIL) {
      channel = "domain_email";
      try {
        const res = await this.fetchImpl("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.MAIL_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: process.env.MAIL_FROM,
            to: [process.env.ADMIN_NOTIFY_EMAIL],
            subject: input.title,
            text: `${input.body}${input.actionUrl ? `\n\nReview (admin sign-in required): ${input.actionUrl}` : ""}`,
          }),
        });
        status = res.ok ? "delivered" : "failed";
        detail = `HTTP ${res.status}`;
      } catch (err) {
        status = "failed";
        detail = err instanceof Error ? err.message : String(err);
      }
    }

    const info = this.db
      .prepare(
        `INSERT INTO admin_notifications (kind, title, body, action_url, delivery_channel, delivery_status)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(input.kind, input.title, input.body, input.actionUrl ?? "", channel, status);
    const notification = this.db
      .prepare("SELECT * FROM admin_notifications WHERE id = ?")
      .get(Number(info.lastInsertRowid)) as unknown as AdminNotificationRow;
    return { notification, channel, status, detail };
  }

  list(limit = 50): AdminNotificationRow[] {
    return this.db
      .prepare("SELECT * FROM admin_notifications ORDER BY id DESC LIMIT ?")
      .all(Math.min(Math.max(limit, 1), 200)) as unknown as AdminNotificationRow[];
  }

  countUnread(): number {
    const row = this.db
      .prepare("SELECT COUNT(*) AS c FROM admin_notifications WHERE read_at IS NULL")
      .get() as { c: number };
    return Number(row?.c ?? 0);
  }

  markRead(id: number): void {
    this.db
      .prepare("UPDATE admin_notifications SET read_at = COALESCE(read_at, ?) WHERE id = ?")
      .run(new Date().toISOString(), id);
  }
}
