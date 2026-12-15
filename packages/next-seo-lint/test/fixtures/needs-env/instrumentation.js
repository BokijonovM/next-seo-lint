// Fails a moment after the port is open, as a slow machine or a failing database connection does.
export async function register() {
  if (!process.env.FIXTURE_DATABASE_URL) {
    await new Promise((done) => setTimeout(done, 500));
    console.error("FIXTURE_DATABASE_URL is not set");
    process.exit(1);
  }
}
