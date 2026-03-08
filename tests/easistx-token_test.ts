import { describe, it, expect } from "vitest";
import { Cl } from "@stacks/transactions";

// =============================================================================
// EasiSTX Governance Token — Unit Tests
// =============================================================================
// Run with: clarinet test
// =============================================================================

// Standard Clarinet devnet principals
const deployer = "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM";
const wallet1 = "ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5";
const wallet2 = "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG";

// Error codes (2xxx range to avoid collision with core contract)
const ERR_NOT_AUTHORIZED = 2000;
const ERR_INVALID_AMOUNT = 2002;
const ERR_SENDER_IS_RECIPIENT = 2004;

// =============================================================================
// Metadata
// =============================================================================

describe("token-metadata", () => {
  it("should return correct token name", () => {
    const result = simnet.callReadOnlyFn("easistx-token", "get-name", [], deployer);
    expect(result.result).toBeOk(Cl.stringAscii("EasiSTX Token"));
  });

  it("should return correct symbol", () => {
    const result = simnet.callReadOnlyFn("easistx-token", "get-symbol", [], deployer);
    expect(result.result).toBeOk(Cl.stringAscii("ESTX"));
  });

  it("should return 6 decimals", () => {
    const result = simnet.callReadOnlyFn("easistx-token", "get-decimals", [], deployer);
    expect(result.result).toBeOk(Cl.uint(6));
  });

  it("should start with zero total supply", () => {
    const result = simnet.callReadOnlyFn("easistx-token", "get-total-supply", [], deployer);
    expect(result.result).toBeOk(Cl.uint(0));
  });

  it("should return a token URI", () => {
    const result = simnet.callReadOnlyFn("easistx-token", "get-token-uri", [], deployer);
    // Should be (ok (some "..."))
    expect(result.result.type).toBe(7); // ClarityType.ResponseOk
  });
});

// =============================================================================
// Minting
// =============================================================================

describe("mint", () => {
  it("should allow owner to mint tokens to a recipient", () => {
    const receipt = simnet.callPublicFn(
      "easistx-token",
      "mint",
      [Cl.uint(1_000_000), Cl.principal(wallet1)],
      deployer
    );

    expect(receipt.result).toBeOk(Cl.bool(true));

    // Verify balance
    const balance = simnet.callReadOnlyFn(
      "easistx-token",
      "get-balance",
      [Cl.principal(wallet1)],
      deployer
    );
    expect(balance.result).toBeOk(Cl.uint(1_000_000));
  });

  it("should reject mint from non-owner", () => {
    const receipt = simnet.callPublicFn(
      "easistx-token",
      "mint",
      [Cl.uint(1_000_000), Cl.principal(wallet2)],
      wallet1
    );

    expect(receipt.result).toBeErr(Cl.uint(ERR_NOT_AUTHORIZED));
  });

  it("should reject zero mint", () => {
    const receipt = simnet.callPublicFn(
      "easistx-token",
      "mint",
      [Cl.uint(0), Cl.principal(wallet1)],
      deployer
    );

    expect(receipt.result).toBeErr(Cl.uint(ERR_INVALID_AMOUNT));
  });

  it("should update total supply after minting", () => {
    // wallet1 already has 1M from the first test
    simnet.callPublicFn(
      "easistx-token",
      "mint",
      [Cl.uint(500_000), Cl.principal(wallet2)],
      deployer
    );

    const supply = simnet.callReadOnlyFn("easistx-token", "get-total-supply", [], deployer);
    // 1M (wallet1) + 500k (wallet2) = 1.5M
    expect(supply.result).toBeOk(Cl.uint(1_500_000));
  });
});

// =============================================================================
// Transfer
// =============================================================================

describe("transfer", () => {
  it("should transfer tokens between accounts", () => {
    // wallet1 has 1M from minting tests
    const receipt = simnet.callPublicFn(
      "easistx-token",
      "transfer",
      [Cl.uint(200_000), Cl.principal(wallet1), Cl.principal(wallet2), Cl.none()],
      wallet1
    );

    expect(receipt.result).toBeOk(Cl.bool(true));
  });

  it("should reject transfer when tx-sender is not the sender arg", () => {
    const receipt = simnet.callPublicFn(
      "easistx-token",
      "transfer",
      [Cl.uint(100_000), Cl.principal(wallet1), Cl.principal(wallet2), Cl.none()],
      wallet2 // wallet2 is not wallet1
    );

    expect(receipt.result).toBeErr(Cl.uint(ERR_NOT_AUTHORIZED));
  });

  it("should reject transfer to self", () => {
    const receipt = simnet.callPublicFn(
      "easistx-token",
      "transfer",
      [Cl.uint(100_000), Cl.principal(wallet1), Cl.principal(wallet1), Cl.none()],
      wallet1
    );

    expect(receipt.result).toBeErr(Cl.uint(ERR_SENDER_IS_RECIPIENT));
  });

  it("should reject zero-amount transfer", () => {
    const receipt = simnet.callPublicFn(
      "easistx-token",
      "transfer",
      [Cl.uint(0), Cl.principal(wallet1), Cl.principal(wallet2), Cl.none()],
      wallet1
    );

    expect(receipt.result).toBeErr(Cl.uint(ERR_INVALID_AMOUNT));
  });
});

// =============================================================================
// Burn
// =============================================================================

describe("burn", () => {
  it("should allow holder to burn their own tokens", () => {
    // wallet2 has tokens from previous tests
    const receipt = simnet.callPublicFn(
      "easistx-token",
      "burn",
      [Cl.uint(100_000)],
      wallet2
    );

    expect(receipt.result).toBeOk(Cl.bool(true));
  });

  it("should reject zero-amount burn", () => {
    const receipt = simnet.callPublicFn(
      "easistx-token",
      "burn",
      [Cl.uint(0)],
      wallet1
    );

    expect(receipt.result).toBeErr(Cl.uint(ERR_INVALID_AMOUNT));
  });
});
