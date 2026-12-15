"use client";

import { type ReactNode, useRef, useState } from "react";

interface Props {
  before: ReactNode;
  after: ReactNode;
}

const TABS = [
  { id: "before", label: "Before", folder: "examples/broken-shop" },
  { id: "after", label: "After", folder: "examples/fixed-shop" },
] as const;

/** The same shop before and after its fixes, as printed by the command line tool. */
export function Report({ before, after }: Props) {
  const [active, setActive] = useState<"before" | "after">("before");
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});

  const select = (id: "before" | "after") => {
    setActive(id);
    buttons.current[id]?.focus();
  };

  return (
    <div className="border border-line bg-surface">
      <div role="tablist" aria-label="Output of next-seo-lint" className="flex border-b border-line">
        {TABS.map(({ id, label, folder }) => (
          <button
            key={id}
            ref={(element) => void (buttons.current[id] = element)}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={active === id}
            aria-controls={`panel-${id}`}
            tabIndex={active === id ? 0 : -1}
            onClick={() => setActive(id)}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft" || event.key === "ArrowRight") select(id === "before" ? "after" : "before");
            }}
            className={`flex-1 border-b-3 px-4 py-3 text-left sm:flex-none sm:px-6 ${
              active === id ? "border-accent" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            <span className="block font-bold">{label}</span>
            <span className="block font-mono text-sm text-muted max-sm:hidden">{folder}</span>
          </button>
        ))}
      </div>
      {TABS.map(({ id }) => (
        <div
          key={id}
          role="tabpanel"
          id={`panel-${id}`}
          aria-labelledby={`tab-${id}`}
          tabIndex={0}
          hidden={active !== id}
          className="max-h-[34rem] overflow-y-auto"
        >
          {id === "before" ? before : after}
        </div>
      ))}
    </div>
  );
}
