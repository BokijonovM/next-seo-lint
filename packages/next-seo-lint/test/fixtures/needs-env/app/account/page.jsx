import { headers } from "next/headers";

// Takes the whole server down, as an unhandled error in a timer or a database client can.
export default async function Account() {
  await headers();
  console.error("The database connection was lost");
  process.exit(1);
}
