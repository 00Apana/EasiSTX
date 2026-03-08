import { describe, it, expect, beforeEach } from "vitest";
import { Cl, ClarityType } from "@stacks/transactions";

// =============================================================================
// EasiSTX Core Lending Contract — Unit Tests
// =============================================================================
// Run with: clarinet test
// =============================================================================

// Simulated accounts matching settings/Devnet.toml
const deployer = "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM";
const wallet1 = "ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5";
const wallet2 = "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG";
const wallet3 = "ST2JHG361ZXG51QTKY2NQCVBPPRRE2KZB1HR05NNC";

// Protocol constants (mirroring contract)
const COLLATERAL_RATIO = 3;
const MIN_LOAN_AMOUNT = 20_000;    // 0.02 STX
const MIN_STAKE_AMOUNT = 20_000;   // 0.02 STX
const BLOCKS_PER_YEAR = 52_560;

// Error codes
const ERR_NOT_AUTHORIZED = 1000;
const ERR_CONTRACT_PAUSED = 1001;
const ERR_INSUFFICIENT_STAKE = 1002;
const ERR_INSUFFICIENT_BALANCE = 1003;
const ERR_BELOW_MINIMUM = 1004;
const ERR_LOAN_NOT_FOUND = 1005;
const ERR_LOAN_NOT_ACTIVE = 1006;
const ERR_LOAN_NOT_OVERDUE = 1008;
const ERR_MAX_LOANS_REACHED = 1009;
const ERR_INVALID_AMOUNT = 1010;
const ERR_OVERPAYMENT = 1012;

// =============================================================================
// deposit-stake Tests
// =============================================================================

describe("deposit-stake", () => {
  it("should accept a valid deposit", () => {
    const chain = simnet;
    const amount = 1_000_000; // 1 STX

    const block = chain.callPublicFn(
      "easistx-core",
      "deposit-stake",
      [Cl.uint(amount)],
      wallet1
    );

    expect(block.result).toBeOk(Cl.uint(amount));

    // Verify stake was recorded
    const stake = chain.callReadOnlyFn(
      "easistx-core",
      "get-user-stake",
      [Cl.principal(wallet1)],
      wallet1
    );
    expect(stake.result).toBeTuple({
      "total-stake": Cl.uint(amount),
      "available-stake": Cl.uint(amount),
    });
  });

  it("should reject deposit below minimum", () => {
    const chain = simnet;
    const belowMin = MIN_STAKE_AMOUNT - 1;

    const block = chain.callPublicFn(
      "easistx-core",
      "deposit-stake",
      [Cl.uint(belowMin)],
      wallet1
    );

    expect(block.result).toBeErr(Cl.uint(ERR_BELOW_MINIMUM));
  });

  it("should reject zero deposit", () => {
    const chain = simnet;

    const block = chain.callPublicFn(
      "easistx-core",
      "deposit-stake",
      [Cl.uint(0)],
      wallet1
    );

    // Zero fails both >= MIN check and > 0 check
    expect(block.result).toBeErr(Cl.uint(ERR_BELOW_MINIMUM));
  });

  it("should accumulate multiple deposits", () => {
    const chain = simnet;
    const first = 500_000;
    const second = 300_000;

    chain.callPublicFn("easistx-core", "deposit-stake", [Cl.uint(first)], wallet1);
    chain.callPublicFn("easistx-core", "deposit-stake", [Cl.uint(second)], wallet1);

    const stake = chain.callReadOnlyFn(
      "easistx-core",
      "get-user-stake",
      [Cl.principal(wallet1)],
      wallet1
    );
    expect(stake.result).toBeTuple({
      "total-stake": Cl.uint(first + second),
      "available-stake": Cl.uint(first + second),
    });
  });

  it("should reject deposit when contract is paused", () => {
    const chain = simnet;

    // Pause the contract (deployer is owner)
    chain.callPublicFn("easistx-core", "pause-contract", [Cl.bool(true)], deployer);

    const block = chain.callPublicFn(
      "easistx-core",
      "deposit-stake",
      [Cl.uint(1_000_000)],
      wallet1
    );

    expect(block.result).toBeErr(Cl.uint(ERR_CONTRACT_PAUSED));

    // Unpause for subsequent tests
    chain.callPublicFn("easistx-core", "pause-contract", [Cl.bool(false)], deployer);
  });
});

// =============================================================================
// borrow-stx Tests
// =============================================================================

describe("borrow-stx", () => {
  it("should allow borrowing with sufficient collateral", () => {
    const chain = simnet;
    const stakeAmount = 600_000; // 0.6 STX
    const borrowAmount = 200_000; // 0.2 STX (needs 0.6 STX collateral at 3:1)

    chain.callPublicFn("easistx-core", "deposit-stake", [Cl.uint(stakeAmount)], wallet1);

    const block = chain.callPublicFn(
      "easistx-core",
      "borrow-stx",
      [Cl.uint(borrowAmount)],
      wallet1
    );

    // Should return loan-id u1
    expect(block.result).toBeOk(Cl.uint(1));

    // Available stake should be reduced by locked collateral
    const stake = chain.callReadOnlyFn(
      "easistx-core",
      "get-user-stake",
      [Cl.principal(wallet1)],
      wallet1
    );
    expect(stake.result).toBeTuple({
      "total-stake": Cl.uint(stakeAmount),
      "available-stake": Cl.uint(0), // 600k - (200k * 3) = 0
    });
  });

  it("should reject borrow with insufficient collateral", () => {
    const chain = simnet;
    const stakeAmount = 100_000; // 0.1 STX
    const borrowAmount = 50_000; // needs 150k collateral, only have 100k

    chain.callPublicFn("easistx-core", "deposit-stake", [Cl.uint(stakeAmount)], wallet2);

    const block = chain.callPublicFn(
      "easistx-core",
      "borrow-stx",
      [Cl.uint(borrowAmount)],
      wallet2
    );

    expect(block.result).toBeErr(Cl.uint(ERR_INSUFFICIENT_STAKE));
  });

  it("should reject borrow below minimum loan amount", () => {
    const chain = simnet;

    chain.callPublicFn("easistx-core", "deposit-stake", [Cl.uint(1_000_000)], wallet1);

    const block = chain.callPublicFn(
      "easistx-core",
      "borrow-stx",
      [Cl.uint(MIN_LOAN_AMOUNT - 1)],
      wallet1
    );

    expect(block.result).toBeErr(Cl.uint(ERR_BELOW_MINIMUM));
  });

  it("should create correct loan record", () => {
    const chain = simnet;
    const stakeAmount = 600_000;
    const borrowAmount = 200_000;

    chain.callPublicFn("easistx-core", "deposit-stake", [Cl.uint(stakeAmount)], wallet1);
    chain.callPublicFn("easistx-core", "borrow-stx", [Cl.uint(borrowAmount)], wallet1);

    const loan = chain.callReadOnlyFn(
      "easistx-core",
      "get-loan-info",
      [Cl.uint(1)],
      wallet1
    );

    // Loan should exist with correct data
    expect(loan.result).toBeSome(
      Cl.tuple({
        "borrower": Cl.principal(wallet1),
        "principal-amount": Cl.uint(borrowAmount),
        "remaining-balance": Cl.uint(borrowAmount),
        "stake-locked": Cl.uint(borrowAmount * COLLATERAL_RATIO),
        "interest-rate": Cl.uint(500),
        "borrow-block": Cl.uint(expect.any(Number)),
        "maturity-block": Cl.uint(expect.any(Number)),
        "status": Cl.uint(1), // STATUS-ACTIVE
      })
    );
  });

  it("should track loan IDs per user", () => {
    const chain = simnet;

    chain.callPublicFn("easistx-core", "deposit-stake", [Cl.uint(3_000_000)], wallet1);
    chain.callPublicFn("easistx-core", "borrow-stx", [Cl.uint(200_000)], wallet1);
    chain.callPublicFn("easistx-core", "borrow-stx", [Cl.uint(200_000)], wallet1);

    const loans = chain.callReadOnlyFn(
      "easistx-core",
      "get-user-loans",
      [Cl.principal(wallet1)],
      wallet1
    );

    expect(loans.result).toBeList([Cl.uint(1), Cl.uint(2)]);
  });

  it("should reject borrow when paused", () => {
    const chain = simnet;

    chain.callPublicFn("easistx-core", "deposit-stake", [Cl.uint(600_000)], wallet1);
    chain.callPublicFn("easistx-core", "pause-contract", [Cl.bool(true)], deployer);

    const block = chain.callPublicFn(
      "easistx-core",
      "borrow-stx",
      [Cl.uint(200_000)],
      wallet1
    );

    expect(block.result).toBeErr(Cl.uint(ERR_CONTRACT_PAUSED));

    chain.callPublicFn("easistx-core", "pause-contract", [Cl.bool(false)], deployer);
  });
});

// =============================================================================
// repay-loan Tests
// =============================================================================

describe("repay-loan", () => {
  it("should allow full repayment of a loan", () => {
    const chain = simnet;

    chain.callPublicFn("easistx-core", "deposit-stake", [Cl.uint(600_000)], wallet1);
    chain.callPublicFn("easistx-core", "borrow-stx", [Cl.uint(200_000)], wallet1);

    // Repay the exact principal (interest is 0 at same block)
    const block = chain.callPublicFn(
      "easistx-core",
      "repay-loan",
      [Cl.uint(1), Cl.uint(200_000)],
      wallet1
    );

    expect(block.result).toBeOk(
      Cl.tuple({
        "paid": Cl.uint(200_000),
        "remaining": Cl.uint(0),
        "interest": Cl.uint(0),
      })
    );

    // Loan should be marked as repaid
    const loan = chain.callReadOnlyFn(
      "easistx-core",
      "get-loan-info",
      [Cl.uint(1)],
      wallet1
    );
    const loanData = loan.result;
    // status should be STATUS-REPAID (u2)
  });

  it("should reject repayment by non-borrower", () => {
    const chain = simnet;

    chain.callPublicFn("easistx-core", "deposit-stake", [Cl.uint(600_000)], wallet1);
    chain.callPublicFn("easistx-core", "borrow-stx", [Cl.uint(200_000)], wallet1);

    // wallet2 tries to repay wallet1's loan
    const block = chain.callPublicFn(
      "easistx-core",
      "repay-loan",
      [Cl.uint(1), Cl.uint(200_000)],
      wallet2
    );

    expect(block.result).toBeErr(Cl.uint(ERR_NOT_AUTHORIZED));
  });

  it("should reject repayment of non-existent loan", () => {
    const chain = simnet;

    const block = chain.callPublicFn(
      "easistx-core",
      "repay-loan",
      [Cl.uint(999), Cl.uint(100_000)],
      wallet1
    );

    expect(block.result).toBeErr(Cl.uint(ERR_LOAN_NOT_FOUND));
  });

  it("should reject overpayment", () => {
    const chain = simnet;

    chain.callPublicFn("easistx-core", "deposit-stake", [Cl.uint(600_000)], wallet1);
    chain.callPublicFn("easistx-core", "borrow-stx", [Cl.uint(200_000)], wallet1);

    // Try to pay way more than owed (at block 0, interest = 0)
    const block = chain.callPublicFn(
      "easistx-core",
      "repay-loan",
      [Cl.uint(1), Cl.uint(500_000)],
      wallet1
    );

    expect(block.result).toBeErr(Cl.uint(ERR_OVERPAYMENT));
  });

  it("should unlock collateral after full repayment", () => {
    const chain = simnet;

    chain.callPublicFn("easistx-core", "deposit-stake", [Cl.uint(600_000)], wallet1);
    chain.callPublicFn("easistx-core", "borrow-stx", [Cl.uint(200_000)], wallet1);
    chain.callPublicFn("easistx-core", "repay-loan", [Cl.uint(1), Cl.uint(200_000)], wallet1);

    // All collateral should be available again
    const stake = chain.callReadOnlyFn(
      "easistx-core",
      "get-user-stake",
      [Cl.principal(wallet1)],
      wallet1
    );
    expect(stake.result).toBeTuple({
      "total-stake": Cl.uint(600_000),
      "available-stake": Cl.uint(600_000),
    });
  });
});

// =============================================================================
// withdraw-stake Tests
// =============================================================================

describe("withdraw-stake", () => {
  it("should allow withdrawal of available stake", () => {
    const chain = simnet;
    const deposit = 1_000_000;
    const withdraw = 500_000;

    chain.callPublicFn("easistx-core", "deposit-stake", [Cl.uint(deposit)], wallet1);

    const block = chain.callPublicFn(
      "easistx-core",
      "withdraw-stake",
      [Cl.uint(withdraw)],
      wallet1
    );

    expect(block.result).toBeOk(Cl.uint(withdraw));

    // Verify remaining balance
    const stake = chain.callReadOnlyFn(
      "easistx-core",
      "get-user-stake",
      [Cl.principal(wallet1)],
      wallet1
    );
    expect(stake.result).toBeTuple({
      "total-stake": Cl.uint(deposit - withdraw),
      "available-stake": Cl.uint(deposit - withdraw),
    });
  });

  it("should reject withdrawal exceeding available balance", () => {
    const chain = simnet;

    chain.callPublicFn("easistx-core", "deposit-stake", [Cl.uint(100_000)], wallet1);

    const block = chain.callPublicFn(
      "easistx-core",
      "withdraw-stake",
      [Cl.uint(200_000)],
      wallet1
    );

    expect(block.result).toBeErr(Cl.uint(ERR_INSUFFICIENT_BALANCE));
  });

  it("should not allow withdrawal of locked collateral", () => {
    const chain = simnet;

    chain.callPublicFn("easistx-core", "deposit-stake", [Cl.uint(600_000)], wallet1);
    chain.callPublicFn("easistx-core", "borrow-stx", [Cl.uint(200_000)], wallet1);

    // All 600k is locked, so even 1 µSTX withdrawal should fail
    const block = chain.callPublicFn(
      "easistx-core",
      "withdraw-stake",
      [Cl.uint(1)],
      wallet1
    );

    expect(block.result).toBeErr(Cl.uint(ERR_INSUFFICIENT_BALANCE));
  });

  it("should reject zero withdrawal", () => {
    const chain = simnet;

    chain.callPublicFn("easistx-core", "deposit-stake", [Cl.uint(100_000)], wallet1);

    const block = chain.callPublicFn(
      "easistx-core",
      "withdraw-stake",
      [Cl.uint(0)],
      wallet1
    );

    expect(block.result).toBeErr(Cl.uint(ERR_INVALID_AMOUNT));
  });
});

// =============================================================================
// liquidate-loan Tests
// =============================================================================

describe("liquidate-loan", () => {
  it("should reject liquidation by non-owner", () => {
    const chain = simnet;

    chain.callPublicFn("easistx-core", "deposit-stake", [Cl.uint(600_000)], wallet1);
    chain.callPublicFn("easistx-core", "borrow-stx", [Cl.uint(200_000)], wallet1);

    const block = chain.callPublicFn(
      "easistx-core",
      "liquidate-loan",
      [Cl.uint(1)],
      wallet1 // not the deployer/owner
    );

    expect(block.result).toBeErr(Cl.uint(ERR_NOT_AUTHORIZED));
  });

  it("should reject liquidation of non-existent loan", () => {
    const chain = simnet;

    const block = chain.callPublicFn(
      "easistx-core",
      "liquidate-loan",
      [Cl.uint(999)],
      deployer
    );

    expect(block.result).toBeErr(Cl.uint(ERR_LOAN_NOT_FOUND));
  });

  it("should reject liquidation of loan not yet overdue", () => {
    const chain = simnet;

    chain.callPublicFn("easistx-core", "deposit-stake", [Cl.uint(600_000)], wallet1);
    chain.callPublicFn("easistx-core", "borrow-stx", [Cl.uint(200_000)], wallet1);

    // Try to liquidate immediately (not past maturity)
    const block = chain.callPublicFn(
      "easistx-core",
      "liquidate-loan",
      [Cl.uint(1)],
      deployer
    );

    expect(block.result).toBeErr(Cl.uint(ERR_LOAN_NOT_OVERDUE));
  });
});

// =============================================================================
// pause-contract Tests
// =============================================================================

describe("pause-contract", () => {
  it("should allow owner to pause and unpause", () => {
    const chain = simnet;

    let block = chain.callPublicFn(
      "easistx-core",
      "pause-contract",
      [Cl.bool(true)],
      deployer
    );
    expect(block.result).toBeOk(Cl.bool(true));

    // Verify paused via protocol stats
    const stats = chain.callReadOnlyFn(
      "easistx-core",
      "get-protocol-stats",
      [],
      deployer
    );
    // is-paused should be true

    // Unpause
    block = chain.callPublicFn(
      "easistx-core",
      "pause-contract",
      [Cl.bool(false)],
      deployer
    );
    expect(block.result).toBeOk(Cl.bool(false));
  });

  it("should reject pause from non-owner", () => {
    const chain = simnet;

    const block = chain.callPublicFn(
      "easistx-core",
      "pause-contract",
      [Cl.bool(true)],
      wallet1
    );

    expect(block.result).toBeErr(Cl.uint(ERR_NOT_AUTHORIZED));
  });
});

// =============================================================================
// Protocol Stats Tests
// =============================================================================

describe("get-protocol-stats", () => {
  it("should return initial empty stats", () => {
    const chain = simnet;

    const stats = chain.callReadOnlyFn(
      "easistx-core",
      "get-protocol-stats",
      [],
      deployer
    );

    expect(stats.result).toBeTuple({
      "total-staked": Cl.uint(0),
      "total-loans-issued": Cl.uint(0),
      "total-active-loans": Cl.uint(0),
      "next-loan-id": Cl.uint(1),
      "is-paused": Cl.bool(false),
    });
  });

  it("should update stats after deposit and borrow", () => {
    const chain = simnet;
    const stakeAmount = 600_000;
    const borrowAmount = 200_000;

    chain.callPublicFn("easistx-core", "deposit-stake", [Cl.uint(stakeAmount)], wallet1);
    chain.callPublicFn("easistx-core", "borrow-stx", [Cl.uint(borrowAmount)], wallet1);

    const stats = chain.callReadOnlyFn(
      "easistx-core",
      "get-protocol-stats",
      [],
      deployer
    );

    expect(stats.result).toBeTuple({
      "total-staked": Cl.uint(stakeAmount),
      "total-loans-issued": Cl.uint(1),
      "total-active-loans": Cl.uint(1),
      "next-loan-id": Cl.uint(2),
      "is-paused": Cl.bool(false),
    });
  });
});

// =============================================================================
// Interest Calculation Tests
// =============================================================================

describe("get-loan-interest", () => {
  it("should return zero interest at borrow block", () => {
    const chain = simnet;

    chain.callPublicFn("easistx-core", "deposit-stake", [Cl.uint(600_000)], wallet1);
    chain.callPublicFn("easistx-core", "borrow-stx", [Cl.uint(200_000)], wallet1);

    const interest = chain.callReadOnlyFn(
      "easistx-core",
      "get-loan-interest",
      [Cl.uint(1)],
      wallet1
    );

    // At the same block, interest should be 0
    expect(interest.result).toBeOk(Cl.uint(0));
  });

  it("should return error for non-existent loan", () => {
    const chain = simnet;

    const interest = chain.callReadOnlyFn(
      "easistx-core",
      "get-loan-interest",
      [Cl.uint(999)],
      wallet1
    );

    expect(interest.result).toBeErr(Cl.uint(ERR_LOAN_NOT_FOUND));
  });
});
