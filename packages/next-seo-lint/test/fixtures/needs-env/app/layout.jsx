export const metadata = { openGraph: { images: ["https://env.example/og.png"] } };

export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
