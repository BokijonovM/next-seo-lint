/** A problem the user can act on. It is printed without a stack trace, and the exit code is 2. */
export class UserError extends Error {}

export function messageOf(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const cause = error.cause instanceof Error && error.cause.message ? `: ${error.cause.message}` : "";
  return error.message + cause;
}
