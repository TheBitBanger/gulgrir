// One line saying why something failed. Drizzle's own message quotes the query's parameters,
// session data among them, so only the driver's error underneath is used.
export function causeOf(error: unknown): string {
  let cause = error;
  while (cause instanceof Error && cause.cause) cause = cause.cause;
  if (!(cause instanceof Error)) return "unknown error";
  // Node reports a refused connection as an AggregateError with a code and no message.
  const code = "code" in cause ? String(cause.code) : cause.name;
  return (cause.message || code).replaceAll(/\s+/g, " ");
}
