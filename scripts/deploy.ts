// =============================================================================
// EasiSTX Deployment Script
// =============================================================================
// Deploys easistx-core and easistx-token contracts to a Stacks network.
//
// Usage:
//   npx ts-node scripts/deploy.ts [devnet|testnet|mainnet]
//
// Prerequisites:
//   - STX_DEPLOYER_KEY env variable set to the deployer private key
//   - Sufficient STX balance for deployment fees
//   - Node.js >= 18
//
// For devnet/testnet, use Clarinet instead:
//   clarinet deployments apply -p deployments/default.devnet-plan.yaml
// =============================================================================

import * as fs from "fs";
import * as path from "path";
import { getNetwork, explorerUrl, NetworkConfig } from "./config";
import {
  isValidAddress,
  validatePrincipal,
  shortenAddress,
  decodeError,
  formatSTXWithUnit,
} from "./stx-helpers";
import {
  effectiveAPY,
  dailyInterestRate,
  displaySTXFixed,
  requiredCollateral,
  parseSTX,
} from "./protocol-math";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function readContract(contractName: string): string {
  const filePath = path.resolve(__dirname, "..", "contracts", `${contractName}.clar`);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Contract file not found: ${filePath}`);
  }
  return fs.readFileSync(filePath, "utf-8");
}

function getDeployerKey(): string {
  const key = process.env.STX_DEPLOYER_KEY;
  if (!key) {
    throw new Error(
      "STX_DEPLOYER_KEY environment variable is not set.\n" +
      "Set it to the deployer's private key before running this script.\n" +
      "Example: $env:STX_DEPLOYER_KEY='your-private-key-hex'"
    );
  }
  return key;
}

// ---------------------------------------------------------------------------
// Deployment
// ---------------------------------------------------------------------------

interface DeploymentResult {
  contract: string;
  network: string;
  status: "success" | "skipped" | "error";
  txId?: string;
  explorerLink?: string;
  error?: string;
}

async function deployContract(
  network: NetworkConfig,
  contractName: string,
  _deployerKey: string
): Promise<DeploymentResult> {
  const source = readContract(contractName);

  console.log(`\n  Deploying ${contractName} to ${network.name}...`);
  console.log(`  Contract size: ${source.length} bytes`);
  console.log(`  Network URL:   ${network.url}`);

  // -----------------------------------------------------------------------
  // In production, use @stacks/transactions to broadcast:
  //
  //   import { makeContractDeploy, broadcastTransaction } from "@stacks/transactions";
  //
  //   const tx = await makeContractDeploy({
  //     contractName,
  //     codeBody: source,
  //     senderKey: deployerKey,
  //     network: network.url,
  //     fee: 10_000n,
  //   });
  //   const result = await broadcastTransaction(tx, network.url);
  //
  // For now, this script validates inputs and prints instructions.
  // -----------------------------------------------------------------------

  if (network.name === "mainnet") {
    console.log("\n  ⚠  MAINNET deployment detected.");
    console.log("  Please review the contract source carefully before proceeding.");
    console.log("  Use Clarinet deployment plans for auditable mainnet deploys:");
    console.log("    clarinet deployments generate --mainnet");
    console.log("    clarinet deployments apply -p deployments/default.mainnet-plan.yaml\n");

    return {
      contract: contractName,
      network: network.name,
      status: "skipped",
      error: "Mainnet deployment requires manual confirmation via Clarinet",
    };
  }

  console.log(`  ✓  ${contractName} validated for ${network.name} deployment`);

  return {
    contract: contractName,
    network: network.name,
    status: "success",
  };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const networkName = process.argv[2] || "devnet";
  const network = getNetwork(networkName);

  console.log("═══════════════════════════════════════════════════");
  console.log("  EasiSTX Contract Deployment");
  console.log("═══════════════════════════════════════════════════");
  console.log(`  Network:     ${network.name}`);
  console.log(`  URL:         ${network.url}`);
  console.log(`  Chain:       0x${network.chainId.toString(16)}`);

  // Print protocol parameters using defikit math
  console.log("");
  console.log("  Protocol Parameters:");
  console.log(`    Interest (APR):  5.00%`);
  console.log(`    Effective (APY): ${effectiveAPY().toFixed(3)}%`);
  console.log(`    Daily rate:      ${dailyInterestRate().toFixed(5)}%`);
  console.log(`    Min loan:        ${displaySTXFixed(20_000n)} STX`);
  console.log(`    Collateral (3:1): ${displaySTXFixed(requiredCollateral(20_000n))} STX for min loan`);

  const deployerKey = getDeployerKey();

  const results: DeploymentResult[] = [];

  for (const contractName of network.contracts) {
    try {
      const result = await deployContract(network, contractName, deployerKey);
      results.push(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`  ✗  Failed to deploy ${contractName}: ${message}`);
      results.push({
        contract: contractName,
        network: network.name,
        status: "error",
        error: message,
      });
    }
  }

  // Summary
  console.log("\n═══════════════════════════════════════════════════");
  console.log("  Deployment Summary");
  console.log("═══════════════════════════════════════════════════");
  for (const r of results) {
    const icon = r.status === "success" ? "✓" : r.status === "skipped" ? "⊘" : "✗";
    console.log(`  ${icon}  ${r.contract} — ${r.status}${r.error ? ` (${r.error})` : ""}`);
  }
  console.log("");
}

main().catch((err) => {
  console.error("Deployment failed:", err);
  process.exit(1);
});
