import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Shipping and returns | Fern & Clay",
  description: "Delivery times, shipping costs and how to return a piece that arrives broken.",
  alternates: { canonical: "/shipping" },
  openGraph: { title: "Shipping and returns", images: ["/og.png"] },
};

export default function ShippingPage() {
  return (
    <main>
      <h1>Shipping and returns</h1>
      <p>Orders leave within three working days, wrapped in recycled paper.</p>
      <p>If something arrives broken, send a photo within a week for a replacement.</p>
    </main>
  );
}
