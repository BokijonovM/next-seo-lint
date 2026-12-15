export const metadata = { metadataBase: new URL("https://static.example"), openGraph: { images: ["/og.png"] } };

export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
