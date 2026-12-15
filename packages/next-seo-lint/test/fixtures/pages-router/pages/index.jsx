import Head from "next/head";
import Link from "next/link";

export default function Home() {
  return (
    <main>
      <Head>
        <title>Docs</title>
        <meta name="description" content="All guides in one place." />
        <meta property="og:image" content="https://guides.example/docs/og.png" />
      </Head>
      <h1>Docs</h1>
      <Link href="/about">About</Link>
    </main>
  );
}
