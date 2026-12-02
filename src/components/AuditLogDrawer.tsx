/**
 * APEX PRIME — Audit Log Drawer Component
 * Real-time audit trail of APEX engine decisions, feed status events, and paper execution records
 */

import React from "react";
import { X, RefreshCw, Terminal } from "lucide-react";
import { AuditLogEntry } from "../server/analysis/types.ts";

interface AuditLogDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  entries: AuditLogEntry[];
  onRefresh: () => void;
}

export const AuditLogDrawer: React.FC<AuditLogDrawerProps> = ({
  isOpen,
  onClose,
  entries,
  onRefresh,
}) => {
  if (!isOpen) return null;

  const getTypeBadge = (type: AuditLogEntry["type"]) => {
    switch (type) {
      case "ORDER":
        return <span className="text-[#20F58A] bg-[#20F58A]/10 px-1 py-0.2 rounded">ORDER</span>;
      case "POSITION":
        return <span className="text-[#38BDF8] bg-[#38BDF8]/10 px-1 py-0.2 rounded">POSITION</span>;
      case "DECISION":
        return <span className="text-[#EAB308] bg-[#EAB308]/10 px-1 py-0.2 rounded">DECISION</span>;
      case "FEED":
        return <span className="text-[#8AA897] bg-[#193526] px-1 py-0.2 rounded">FEED</span>;
      case "RISK":
        return <span className="text-[#F05252] bg-[#F05252]/10 px-1 py-0.2 rounded">RISK</span>;
      default:
        return <span className="text-gray-400 bg-gray-800 px-1 py-0.2 rounded">{type}</span>;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end sm:justify-center sm:items-center bg-black/75 backdrop-blur-md animate-in fade-in duration-150">
      <div className="w-full sm:max-w-md h-[85vh] sm:h-[80vh] flex flex-col rounded-t-3xl sm:rounded-2xl glass-card shadow-2xl font-mono text-[11px] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-3 border-b border-[#20F58A]/15 bg-[#050A07]/60">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-[#20F58A]" />
            <span className="font-bold text-xs text-[#D9FBE7]">APEX AUDIT TRAIL</span>
            <span className="text-[9px] px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-[#8AA897]">
              {entries.length} events
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={onRefresh}
              className="p-1.5 rounded-xl glass-tile text-[#8AA897] hover:text-[#20F58A] transition-colors"
              title="Refresh Logs"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl glass-tile text-[#8AA897] hover:text-[#D9FBE7] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Log Entries */}
        <div className="flex-1 overflow-y-auto p-2.5 flex flex-col gap-2">
          {entries.length === 0 ? (
            <div className="p-8 text-center text-[#8AA897]">No audit entries recorded yet.</div>
          ) : (
            entries.map((entry) => (
              <div
                key={entry.id}
                className="p-2.5 rounded-2xl glass-tile flex flex-col gap-1 text-[10px]"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    {getTypeBadge(entry.type)}
                    <span className="text-[#D9FBE7] font-semibold">{entry.symbol}</span>
                  </div>
                  <span className="text-[9px] text-[#8AA897]">
                    {new Date(entry.timestamp).toLocaleTimeString()}
                  </span>
                </div>

                <p className="text-[#D9FBE7] leading-relaxed break-words">{entry.message}</p>

                {entry.details && Object.keys(entry.details).length > 0 && (
                  <pre className="text-[8px] text-[#8AA897] bg-black/40 p-2 rounded-xl overflow-x-auto border border-[#20F58A]/10">
                    {JSON.stringify(entry.details, null, 2)}
                  </pre>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
