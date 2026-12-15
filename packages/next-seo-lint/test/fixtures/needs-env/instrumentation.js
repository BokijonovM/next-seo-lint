export function register() {
  if (!process.env.FIXTURE_DATABASE_URL) {
    console.error("FIXTURE_DATABASE_URL is not set");
    process.exit(1);
  }
}
