export const metadata = { openGraph: { images: ["https://i18n.example/og.png"] } };

export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
