import { describe, it, expect } from "vitest";
import { Cl } from "@stacks/transactions";

// =============================================================================
// EasiSTX Governance Token — Unit Tests
// =============================================================================

const deployer = "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM";
const wallet1 = "ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5";
const wallet2 = "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG";

const ERR_NOT_AUTHORIZED = 2000;
const ERR_INSUFFICIENT_BALANCE = 2001;
const ERR_INVALID_AMOUNT = 2002;
const ERR_MAX_SUPPLY_REACHED = 2003;
const ERR_SENDER_IS_RECIPIENT = 2004;

// =============================================================================
// Metadata Tests
// =============================================================================

describe("token-metadata", () => {
  it("should return correct token name", () => {
    const chain = simnet;
    const result = chain.callReadOnlyFn("easistx-token", "get-name", [], deployer);
    expect(result.result).toBeOk(Cl.stringAscii("EasiSTX Token"));
  });

  it("should return correct symbol", () => {
    const chain = simnet;
    const result = chain.callReadOnlyFn("easistx-token", "get-symbol", [], deployer);
    expect(result.result).toBeOk(Cl.stringAscii("ESTX"));
  });

  it("should return correct decimals", () => {
    const chain = simnet;
    const result = chain.callReadOnlyFn("easistx-token", "get-decimals", [], deployer);
    expect(result.result).toBeOk(Cl.uint(6));
  });

  it("should return initial total supply of zero", () => {
    const chain = simnet;
    const result = chain.callReadOnlyFn("easistx-token", "get-total-supply", [], deployer);
    expect(result.result).toBeOk(Cl.uint(0));
  });
});

// =============================================================================
// Minting Tests
// =============================================================================

describe("mint", () => {
  it("should allow owner to mint tokens", () => {
    const chain = simnet;

    const block = chain.callPublicFn(
      "easistx-token",
      "mint",
      [Cl.uint(1_000_000), Cl.principal(wallet1)],
      deployer
    );

    expect(block.result).toBeOk(Cl.bool(true));

    const balance = chain.callReadOnlyFn(
      "easistx-token",
      "get-balance",
      [Cl.principal(wallet1)],
      deployer
    );
    expect(balance.result).toBeOk(Cl.uint(1_000_000));
  });

  it("should reject mint from non-owner", () => {
    const chain = simnet;

    const block = chain.callPublicFn(
      "easistx-token",
      "mint",
      [Cl.uint(1_000_000), Cl.principal(wallet2)],
      wallet1
    );

    expect(block.result).toBeErr(Cl.uint(ERR_NOT_AUTHORIZED));
  });

  it("should reject zero mint", () => {
    const chain = simnet;

    const block = chain.callPublicFn(
      "easistx-token",
      "mint",
      [Cl.uint(0), Cl.principal(wallet1)],
      deployer
    );

    expect(block.result).toBeErr(Cl.uint(ERR_INVALID_AMOUNT));
  });
});

// =============================================================================
// Transfer Tests
// =============================================================================

describe("transfer", () => {
  it("should allow token holder to transfer", () => {
    const chain = simnet;

    chain.callPublicFn("easistx-token", "mint", [Cl.uint(1_000_000), Cl.principal(wallet1)], deployer);

    const block = chain.callPublicFn(
      "easistx-token",
      "transfer",
      [Cl.uint(500_000), Cl.principal(wallet1), Cl.principal(wallet2), Cl.none()],
      wallet1
    );

    expect(block.result).toBeOk(Cl.bool(true));

    const bal1 = chain.callReadOnlyFn("easistx-token", "get-balance", [Cl.principal(wallet1)], deployer);
    const bal2 = chain.callReadOnlyFn("easistx-token", "get-balance", [Cl.principal(wallet2)], deployer);
    expect(bal1.result).toBeOk(Cl.uint(500_000));
    expect(bal2.result).toBeOk(Cl.uint(500_000));
  });

  it("should reject transfer from non-sender", () => {
    const chain = simnet;

    chain.callPublicFn("easistx-token", "mint", [Cl.uint(1_000_000), Cl.principal(wallet1)], deployer);

    // wallet2 tries to transfer wallet1's tokens
    const block = chain.callPublicFn(
      "easistx-token",
      "transfer",
      [Cl.uint(500_000), Cl.principal(wallet1), Cl.principal(wallet2), Cl.none()],
      wallet2
    );

    expect(block.result).toBeErr(Cl.uint(ERR_NOT_AUTHORIZED));
  });

  it("should reject transfer to self", () => {
    const chain = simnet;

    chain.callPublicFn("easistx-token", "mint", [Cl.uint(1_000_000), Cl.principal(wallet1)], deployer);

    const block = chain.callPublicFn(
      "easistx-token",
      "transfer",
      [Cl.uint(500_000), Cl.principal(wallet1), Cl.principal(wallet1), Cl.none()],
      wallet1
    );

    expect(block.result).toBeErr(Cl.uint(ERR_SENDER_IS_RECIPIENT));
  });

  it("should reject zero-amount transfer", () => {
    const chain = simnet;

    chain.callPublicFn("easistx-token", "mint", [Cl.uint(1_000_000), Cl.principal(wallet1)], deployer);

    const block = chain.callPublicFn(
      "easistx-token",
      "transfer",
      [Cl.uint(0), Cl.principal(wallet1), Cl.principal(wallet2), Cl.none()],
      wallet1
    );

    expect(block.result).toBeErr(Cl.uint(ERR_INVALID_AMOUNT));
  });
});

// =============================================================================
// Burn Tests
// =============================================================================

describe("burn", () => {
  it("should allow holder to burn their tokens", () => {
    const chain = simnet;

    chain.callPublicFn("easistx-token", "mint", [Cl.uint(1_000_000), Cl.principal(wallet1)], deployer);

    const block = chain.callPublicFn(
      "easistx-token",
      "burn",
      [Cl.uint(500_000)],
      wallet1
    );

    expect(block.result).toBeOk(Cl.bool(true));

    const balance = chain.callReadOnlyFn("easistx-token", "get-balance", [Cl.principal(wallet1)], deployer);
    expect(balance.result).toBeOk(Cl.uint(500_000));

    const supply = chain.callReadOnlyFn("easistx-token", "get-total-supply", [], deployer);
    expect(supply.result).toBeOk(Cl.uint(500_000));
  });

  it("should reject zero-amount burn", () => {
    const chain = simnet;

    const block = chain.callPublicFn(
      "easistx-token",
      "burn",
      [Cl.uint(0)],
      wallet1
    );

    expect(block.result).toBeErr(Cl.uint(ERR_INVALID_AMOUNT));
  });
});
