import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About the studio | Fern & Clay",
  description: "Two potters, one kiln and a shed in the garden: who makes your mugs.",
  alternates: { canonical: "/about" },
  openGraph: { title: "About the studio", images: ["/og.png"] },
};

export default function AboutPage() {
  return (
    <main>
      <h1>About the studio</h1>
      <p>Fern and Clay started in 2014, when two friends bought a second-hand kiln.</p>
      <p>Today the same two people throw, trim, glaze and pack every order by hand.</p>
    </main>
  );
}
