/**
 * APEX PRIME — Audit Logger
 * Maintains immutable in-memory decision, feed, and execution audit trails
 */

import { AuditLogEntry } from "./types.ts";

export class AuditLogger {
  private static entries: AuditLogEntry[] = [];
  private static readonly MAX_ENTRIES = 250;

  public static log(
    type: AuditLogEntry["type"],
    symbol: string,
    message: string,
    details?: Record<string, unknown>
  ): AuditLogEntry {
    const entry: AuditLogEntry = {
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      timestamp: Date.now(),
      type,
      symbol,
      message,
      details,
    };

    AuditLogger.entries.unshift(entry);
    if (AuditLogger.entries.length > AuditLogger.MAX_ENTRIES) {
      AuditLogger.entries.pop();
    }

    return entry;
  }

  public static getEntries(limit = 100, symbol?: string): AuditLogEntry[] {
    let list = AuditLogger.entries;
    if (symbol) {
      list = list.filter((e) => e.symbol === symbol);
    }
    return list.slice(0, limit);
  }

  public static clear(): void {
    AuditLogger.entries = [];
  }
}
