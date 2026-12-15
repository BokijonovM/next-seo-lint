"use client";

import { useEffect, useState } from "react";

/** A command with a button that copies it. */
export function Command({ children }: { children: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [state]);

  const copy = () =>
    navigator.clipboard.writeText(children).then(
      () => setState("copied"),
      () => setState("failed"),
    );

  return (
    <div className="flex w-full max-w-xl items-stretch border border-line bg-surface">
      <code tabIndex={0} className="min-w-0 flex-1 overflow-x-auto px-4 py-3 font-mono whitespace-nowrap">
        {children}
      </code>
      <button
        type="button"
        onClick={copy}
        className="min-w-24 border-l border-line px-4 font-bold text-accent hover:bg-page"
        aria-label={`Copy: ${children}`}
      >
        <span aria-live="polite">{state === "copied" ? "Copied" : state === "failed" ? "Select it" : "Copy"}</span>
      </button>
    </div>
  );
}
