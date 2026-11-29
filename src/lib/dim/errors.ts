export type DimErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "INVALID_AMOUNT"
  | "INSUFFICIENT_BALANCE"
  | "SPEND_NOT_ALLOWED"
  | "ALREADY_CLOCKED_IN"
  | "NOT_CLOCKED_IN"
  | "DAILY_CAP_REACHED"
  | "MONTHLY_CAP_REACHED"
  | "INVALID_TIMEZONE"
  | "CLOCK_RATE_LIMIT_EXCEEDED"
  | "STRIPE_NOT_CONFIGURED"
  | "INVALID_CONFIG"
  | "INVALID_IDEMPOTENCY_KEY"
  | "NOT_FOUND";

export class DimError extends Error {
  code: DimErrorCode;
  status: number;

  constructor(code: DimErrorCode, message: string, status = 400) {
    super(message);
    this.name = "DimError";
    this.code = code;
    this.status = status;
  }
}

export function jsonDimError(err: unknown) {
  if (err instanceof DimError) {
    return Response.json(
      { ok: false, error: err.code, message: err.message },
      { status: err.status }
    );
  }
  console.error("[dim]", err);
  return Response.json(
    { ok: false, error: "INTERNAL", message: "Unexpected error" },
    { status: 500 }
  );
}
