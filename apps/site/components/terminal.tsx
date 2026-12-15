import { parseAnsi } from "@/lib/ansi";

/** Terminal output with its colors. Lines wrap, so nothing is cut off on a phone. */
export function Terminal({ command, output }: { command: string; output: string }) {
  return (
    <pre className="px-4 py-4 font-mono text-[0.875rem] leading-6 break-words whitespace-pre-wrap sm:px-6">
      <span className="text-muted">$ {command}</span>
      {"\n\n"}
      {parseAnsi(output).map((line, index) => (
        <span key={index}>
          {line.map(({ text, className }, part) => (
            <span key={part} className={className}>
              {text}
            </span>
          ))}
          {"\n"}
        </span>
      ))}
    </pre>
  );
}
