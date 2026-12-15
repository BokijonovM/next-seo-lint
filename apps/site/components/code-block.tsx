import type { Example } from "@/content/rules";

interface Props extends Example {
  tone?: "bad" | "fixed";
}

/** Code with a file name. Marked lines get the wavy underline that editors use for problems. */
export function CodeBlock({ file, code, marks = [], tone }: Props) {
  const border = tone === "bad" ? "border-l-error" : tone === "fixed" ? "border-l-pass" : "border-l-line";
  return (
    <figure className={`min-w-0 border border-l-4 border-line bg-surface ${border}`}>
      <figcaption className="border-b border-line px-4 py-2 font-mono text-sm break-all text-muted">{file}</figcaption>
      <pre tabIndex={0} aria-label={`Code in ${file}`} className="overflow-x-auto px-4 py-4 font-mono text-[0.9rem] leading-7">
        <code>
          {code.split("\n").map((line, index) => {
            const marked = marks.includes(index + 1);
            const indent = /^\s*/.exec(line)?.[0] ?? "";
            return (
              <span key={index}>
                {marked ? (
                  <>
                    {indent}
                    <mark className="squiggle bg-transparent text-inherit">{line.slice(indent.length)}</mark>
                  </>
                ) : (
                  line
                )}
                {"\n"}
              </span>
            );
          })}
        </code>
      </pre>
    </figure>
  );
}
