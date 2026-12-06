"use client";

import { useId, useState, type ReactNode } from "react";

export type TabItem = { id: string; label: string; content: ReactNode; disabled?: boolean };

/** Accessible tab list. Uncontrolled by default; pass activeId + onChange to control. */
export function Tabs({
  items,
  activeId,
  onChange,
  defaultActiveId,
  ariaLabel = "Tabs",
}: {
  items: TabItem[];
  activeId?: string;
  onChange?: (id: string) => void;
  defaultActiveId?: string;
  ariaLabel?: string;
}) {
  const baseId = useId();
  const [internal, setInternal] = useState(defaultActiveId ?? items[0]?.id ?? "");
  const current = activeId ?? internal;

  function select(id: string) {
    if (activeId === undefined) setInternal(id);
    onChange?.(id);
  }

  const active = items.find((item) => item.id === current) ?? items[0];

  return (
    <div>
      <div className="row wrap" role="tablist" aria-label={ariaLabel} style={{ gap: 4, borderBottom: "1px solid var(--border)", paddingBottom: 0 }}>
        {items.map((item) => {
          const selected = active?.id === item.id;
          return (
            <button
              key={item.id}
              id={`${baseId}-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${item.id}`}
              disabled={item.disabled}
              onClick={() => select(item.id)}
              style={{
                padding: "8px 12px",
                border: 0,
                borderBottom: `2px solid ${selected ? "var(--primary)" : "transparent"}`,
                background: "transparent",
                color: selected ? "var(--text)" : "var(--muted)",
                fontWeight: selected ? 600 : 500,
                fontSize: 13,
                cursor: item.disabled ? "not-allowed" : "pointer",
                marginBottom: -1,
              }}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      <div
        id={`${baseId}-panel-${active?.id ?? ""}`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${active?.id ?? ""}`}
        tabIndex={0}
        style={{ paddingTop: 16 }}
      >
        {active?.content}
      </div>
    </div>
  );
}
