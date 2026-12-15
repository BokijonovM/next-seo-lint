import Link from "next/link";

export const metadata = { title: "Home", description: "The start page." };

export default function Home() {
  return <Link href="/about">About</Link>;
}
