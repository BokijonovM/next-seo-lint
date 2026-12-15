import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found | next-seo-lint" };

export default function NotFound() {
  return (
    <div className="pt-14">
      <h1 className="text-4xl sm:text-5xl">There is no page here</h1>
      <p className="mt-5 text-xl">
        The address may be mistyped. You can go to the{" "}
        <Link href="/rules" className="link">
          list of rules
        </Link>{" "}
        or the{" "}
        <Link href="/docs" className="link">
          docs
        </Link>
        .
      </p>
    </div>
  );
}
