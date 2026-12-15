import { headers } from "next/headers";

export default async function Account() {
  await headers();
  return <h1>Account</h1>;
}
