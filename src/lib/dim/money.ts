import { DIM_PER_USD } from "@/config/dim-defaults";

export function assertSafeInt(n: unknown, label = "amount"): asserts n is number {
  if (typeof n !== "number" || !Number.isSafeInteger(n)) {
    throw Object.assign(new Error(`INVALID_AMOUNT: ${label}`), { code: "INVALID_AMOUNT" });
  }
}

/** Integer cents from DIM. $1 = 1600 DIM → 1¢ = 16 DIM. */
export function dimToCents(dim: number, dimPerUsd = DIM_PER_USD): number {
  assertSafeInt(dim, "dim");
  assertSafeInt(dimPerUsd, "dimPerUsd");
  return Math.floor(dim / (dimPerUsd / 100));
}

export function centsToDim(cents: number, dimPerUsd = DIM_PER_USD): number {
  assertSafeInt(cents, "cents");
  assertSafeInt(dimPerUsd, "dimPerUsd");
  return cents * (dimPerUsd / 100);
}

export function dimToUsdDisplay(dim: number, dimPerUsd = DIM_PER_USD): string {
  const cents = dimToCents(dim, dimPerUsd);
  return (cents / 100).toFixed(2);
}

export function formatDim(amount: number): string {
  assertSafeInt(amount, "amount");
  return `${amount.toLocaleString("en-US")} DIM`;
}
