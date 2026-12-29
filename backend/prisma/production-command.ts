export class OperatorInputError extends Error {}

export function requireProduction() {
  if (process.env.NODE_ENV !== "production") {
    throw new OperatorInputError("Run this command from the production operator container.");
  }
}

export function reportOperatorFailure(error: unknown, fallback: string) {
  console.error(error instanceof OperatorInputError ? error.message : fallback);
  process.exitCode = 1;
}
