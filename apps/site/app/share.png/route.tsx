import { ImageResponse } from "next/og";

export const dynamic = "force-static";

/** The image for shared links. It has a fixed address, so every page can name it. */
export function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 80,
          background: "#f1f5f7",
          color: "#14242e",
        }}
      >
        <div style={{ display: "flex", fontSize: 36 }}>next-seo-lint</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 84, lineHeight: 1.1, letterSpacing: -3, maxWidth: 1000 }}>
            Your build passes. Google still can’t see the page.
          </div>
          <svg width="700" height="40" viewBox="0 0 700 40" style={{ marginTop: 24 }}>
            <path
              d={`M4 20 q12.5 -24 25 0${" t25 0".repeat(26)}`}
              fill="none"
              stroke="#b3202a"
              strokeWidth="6"
            />
          </svg>
        </div>
        <div style={{ display: "flex", fontSize: 36 }}>npx next-seo-lint</div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
