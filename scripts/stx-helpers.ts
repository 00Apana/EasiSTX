// =============================================================================
// EasiSTX — STX Helpers (powered by @yusufolosun/stx-utils)
// =============================================================================
// Centralises all Stacks-specific utilities used across the project:
// error decoding, STX formatting, address validation, and explorer links.
// =============================================================================

import {
  registerErrors,
  decodeError,
  formatSTX,
  toMicroSTX,
  toSTX,
  formatSTXWithUnit,
  isValidAddress,
  isContractPrincipal,
  shortenAddress,
  getAddressNetwork,
  parseContractPrincipal,
  validatePrincipal,
  validateStake,
  blocksToTime,
  blocksAgo,
  estimateBlockDate,
  txUrl,
  addressUrl,
  contractUrl,
} from "@yusufolosun/stx-utils";

// ---------------------------------------------------------------------------
// Register EasiSTX protocol error codes
// ---------------------------------------------------------------------------
// Maps the on-chain Clarity (err uXXXX) codes to human-readable messages
// so any frontend or CLI tool can `decodeError(code)` without a lookup table.

registerErrors({
  // Core lending contract errors (1xxx)
  1000: "Not authorized — caller is not the contract owner",
  1001: "Contract is paused — all operations suspended",
  1002: "Insufficient staked collateral for this loan amount",
  1003: "Insufficient available balance for withdrawal",
  1004: "Amount is below the protocol minimum (0.02 STX)",
  1005: "Loan not found — invalid loan ID",
  1006: "Loan is not active — already repaid or liquidated",
  1007: "Loan has already been repaid",
  1008: "Loan is not overdue — maturity block not reached",
  1009: "Maximum loans per user exceeded (limit: 10)",
  1010: "Invalid amount — must be greater than zero",
  1011: "STX transfer failed",
  1012: "Overpayment — amount exceeds total owed",

  // Token contract errors (2xxx)
  2000: "Not authorized — caller is not the token owner",
  2001: "Insufficient token balance",
  2002: "Invalid token amount — must be greater than zero",
  2003: "Maximum token supply reached (1 billion ESTX)",
  2004: "Sender and recipient cannot be the same address",
});

// ---------------------------------------------------------------------------
// Protocol Constants
// ---------------------------------------------------------------------------

/** Minimum stake/loan in microSTX (0.02 STX) */
export const MIN_PROTOCOL_AMOUNT = 20_000;

/** Collateral-to-loan ratio */
export const COLLATERAL_RATIO = 3;

/** Interest rate in basis points (5% APY) */
export const INTEREST_RATE_BPS = 500;

/** Stacks blocks per year (~10 min blocks) */
export const PROTOCOL_BLOCKS_PER_YEAR = 52_560;

// ---------------------------------------------------------------------------
// Re-export package utilities for single-import convenience
// ---------------------------------------------------------------------------

export {
  // Error decoding
  decodeError,
  registerErrors,

  // STX formatting
  formatSTX,
  toMicroSTX,
  toSTX,
  formatSTXWithUnit,

  // Address utilities
  isValidAddress,
  isContractPrincipal,
  shortenAddress,
  getAddressNetwork,
  parseContractPrincipal,
  validatePrincipal,

  // Stake validation
  validateStake,

  // Block time helpers
  blocksToTime,
  blocksAgo,
  estimateBlockDate,

  // Explorer URL builders
  txUrl,
  addressUrl,
  contractUrl,
};

// ---------------------------------------------------------------------------
// Protocol-specific helpers
// ---------------------------------------------------------------------------

/**
 * Validate a deposit or loan amount against the protocol minimum.
 * Returns null if valid, or an error string.
 */
export function validateProtocolAmount(microSTX: number): string | null {
  if (microSTX <= 0) return "Amount must be greater than zero";
  if (microSTX < MIN_PROTOCOL_AMOUNT) {
    return `Minimum amount is ${formatSTX(MIN_PROTOCOL_AMOUNT)} STX (${MIN_PROTOCOL_AMOUNT} µSTX)`;
  }
  return null;
}

/**
 * Calculate the required collateral for a given loan amount.
 * Returns the collateral in microSTX.
 */
export function requiredCollateral(loanMicroSTX: number): number {
  return loanMicroSTX * COLLATERAL_RATIO;
}

/**
 * Format a loan summary for display.
 */
export function formatLoanSummary(loan: {
  principalAmount: number;
  remainingBalance: number;
  stakeLocked: number;
  borrowBlock: number;
  maturityBlock: number;
  status: number;
}, currentBlock: number): string {
  const statusMap: Record<number, string> = { 1: "Active", 2: "Repaid", 3: "Liquidated" };
  const status = statusMap[loan.status] ?? "Unknown";
  const timeLeft = loan.maturityBlock > currentBlock
    ? blocksToTime(loan.maturityBlock - currentBlock)
    : "OVERDUE";

  return [
    `Status:          ${status}`,
    `Principal:       ${formatSTXWithUnit(loan.principalAmount)}`,
    `Remaining:       ${formatSTXWithUnit(loan.remainingBalance)}`,
    `Collateral:      ${formatSTXWithUnit(loan.stakeLocked)}`,
    `Borrowed:        ${blocksAgo(currentBlock, loan.borrowBlock)}`,
    `Time to maturity: ${timeLeft}`,
  ].join("\n");
}
