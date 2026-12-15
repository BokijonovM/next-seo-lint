import Link from "next/link";
import { type Severity as Level, rules } from "next-seo-lint/core";

const GROUPS: { level: Level; title: string; text: string }[] = [
  { level: "error", title: "Errors", text: "These fail your build in CI." },
  { level: "warning", title: "Warnings", text: "These are reported, and your build still passes." },
];

export function RuleList() {
  return (
    <div className="space-y-14">
      {GROUPS.map(({ level, title, text }) => (
        <section key={level} aria-labelledby={`${level}-rules`} className="grid grid-cols-1 gap-x-10 gap-y-4 lg:grid-cols-[14rem_1fr]">
          <div>
            <h3 id={`${level}-rules`} className={`text-xl ${level === "error" ? "text-error" : "text-warning"}`}>
              {title}
            </h3>
            <p className="mt-1 text-muted">{text}</p>
          </div>
          <ul className="border-t border-line">
            {rules
              .filter(({ severity }) => severity === level)
              .map(({ id, title: name, catches }) => (
                <li key={id} className="border-b border-line py-4">
                  <Link href={`/rules/${id}`} className="link text-lg font-bold">
                    {name}
                  </Link>
                  <p className="mt-1 max-w-[65ch]">{catches}</p>
                  <p className="mt-1 font-mono text-sm text-muted">{id}</p>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
