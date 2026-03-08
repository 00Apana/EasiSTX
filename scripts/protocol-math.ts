// =============================================================================
// EasiSTX — Protocol Math (powered by @yusufolosun/defikit)
// =============================================================================
// DeFi math utilities for the EasiSTX lending protocol:
// interest calculations, fee modelling, yield projections, and
// token amount conversions — all using BigInt for precision safety.
// =============================================================================

import { bps, fees, yieldMath, tokenAmount } from "@yusufolosun/defikit";

// ---------------------------------------------------------------------------
// Protocol Constants (BigInt-safe)
// ---------------------------------------------------------------------------

/** 5% APY expressed in basis points */
const PROTOCOL_RATE_BPS = 500;

/** Basis-point denominator (10 000 = 100%) */
const BPS_DENOMINATOR = 10_000;

/** Approximate Stacks blocks per year */
const BLOCKS_PER_YEAR = 52_560;

/** Collateral-to-loan ratio */
const COLLATERAL_RATIO = 3n;

/** STX decimals (1 STX = 1_000_000 µSTX) */
const STX_DECIMALS = 6;

// ---------------------------------------------------------------------------
// Interest Calculations
// ---------------------------------------------------------------------------

/**
 * Calculate accrued interest on a loan using simple interest.
 * Mirrors the on-chain `calculate-interest` formula exactly:
 *   interest = principal × rate × elapsed / (BPS_DENOM × BLOCKS_PER_YEAR)
 *
 * Uses BigInt arithmetic to match Clarity's integer math (no floating-point).
 */
export function calculateInterest(
  principalMicroSTX: bigint,
  rateBps: number,
  elapsedBlocks: number
): bigint {
  const rate = BigInt(rateBps);
  const elapsed = BigInt(elapsedBlocks);
  const denom = BigInt(BPS_DENOMINATOR) * BigInt(BLOCKS_PER_YEAR);

  return (principalMicroSTX * rate * elapsed) / denom;
}

/**
 * Calculate total owed on a loan (principal + accrued interest).
 */
export function totalOwed(
  principalMicroSTX: bigint,
  elapsedBlocks: number
): bigint {
  const interest = calculateInterest(principalMicroSTX, PROTOCOL_RATE_BPS, elapsedBlocks);
  return principalMicroSTX + interest;
}

// ---------------------------------------------------------------------------
// Collateral Math
// ---------------------------------------------------------------------------

/**
 * Calculate required collateral for a given loan amount.
 */
export function requiredCollateral(loanMicroSTX: bigint): bigint {
  return loanMicroSTX * COLLATERAL_RATIO;
}

/**
 * Calculate maximum borrowable amount for a given available collateral.
 */
export function maxBorrowable(availableCollateralMicroSTX: bigint): bigint {
  return availableCollateralMicroSTX / COLLATERAL_RATIO;
}

/**
 * Calculate collateral to unlock on partial repayment.
 * Proportional: (principalPortion × lockedCollateral) / remainingBalance
 */
export function collateralToUnlock(
  principalPortion: bigint,
  lockedCollateral: bigint,
  remainingBalance: bigint
): bigint {
  if (remainingBalance === 0n) return lockedCollateral;
  return (principalPortion * lockedCollateral) / remainingBalance;
}

// ---------------------------------------------------------------------------
// Fee Utilities (using defikit)
// ---------------------------------------------------------------------------

/**
 * Calculate protocol fees using basis-point math.
 * Example: if the protocol charges 30 bps on each borrow:
 *   protocolFee(1_000_000n, 30) → { fee: 3_000n, net: 997_000n }
 */
export function protocolFee(amountMicroSTX: bigint, feeBps: number) {
  return fees.onInput(amountMicroSTX, feeBps);
}

/**
 * Apply a basis-point rate to an amount (BigInt-safe).
 * Useful for quick calculations like "5% of 1M µSTX".
 */
export function applyBps(amount: bigint, basisPoints: number): bigint {
  return bps.apply(amount, basisPoints);
}

/**
 * Get the complement: amount minus basis-point fraction.
 */
export function afterBps(amount: bigint, basisPoints: number): bigint {
  return bps.complement(amount, basisPoints);
}

// ---------------------------------------------------------------------------
// Yield Projections (using defikit)
// ---------------------------------------------------------------------------

/**
 * Calculate the effective APY from the protocol's flat APR,
 * given a compounding frequency.
 *
 * With the protocol's 5% APR and daily compounding:
 *   effectiveAPY(365) → ~5.127% APY
 */
export function effectiveAPY(compoundsPerYear: number = 365): number {
  const aprPercent = bps.toPercent(PROTOCOL_RATE_BPS);
  return yieldMath.aprToApy(aprPercent, compoundsPerYear);
}

/**
 * Daily interest rate from the protocol's annual rate.
 */
export function dailyInterestRate(): number {
  const aprPercent = bps.toPercent(PROTOCOL_RATE_BPS);
  return yieldMath.dailyRate(aprPercent);
}

/**
 * Project the total return on a deposit after a given period.
 *
 * @param principalSTX - Starting amount in STX (not µSTX)
 * @param years - Duration
 * @param compoundsPerYear - Compounding frequency (default: 365 for daily)
 * @returns Final amount in STX after compounding
 */
export function projectedReturn(
  principalSTX: number,
  years: number,
  compoundsPerYear: number = 365
): number {
  const aprPercent = bps.toPercent(PROTOCOL_RATE_BPS);
  return yieldMath.compoundedReturn(principalSTX, aprPercent, compoundsPerYear, years);
}

// ---------------------------------------------------------------------------
// Token Amount Helpers (using defikit)
// ---------------------------------------------------------------------------

/**
 * Parse a human-readable STX string to microSTX (BigInt).
 * Avoids floating-point errors.
 *   parseSTX("1.5") → 1_500_000n
 */
export function parseSTX(amount: string): bigint {
  return tokenAmount.fromHuman(amount, STX_DECIMALS);
}

/**
 * Format a microSTX BigInt to a human-readable STX string.
 *   displaySTX(1_500_000n) → "1.5"
 */
export function displaySTX(microSTX: bigint): string {
  return tokenAmount.toHuman(microSTX, STX_DECIMALS);
}

/**
 * Format a microSTX BigInt with fixed decimal places for display.
 *   displaySTXFixed(1_500_000n, 4) → "1.5000"
 */
export function displaySTXFixed(microSTX: bigint, displayDecimals: number = 2): string {
  return tokenAmount.format(microSTX, STX_DECIMALS, displayDecimals);
}

// ---------------------------------------------------------------------------
// Re-exports for direct access
// ---------------------------------------------------------------------------

export { bps, fees, yieldMath, tokenAmount };
