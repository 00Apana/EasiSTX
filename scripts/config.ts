// =============================================================================
// EasiSTX Network Configuration
// =============================================================================
// Centralised network constants for deployment scripts.
// Sensitive values (private keys, mnemonics) must come from environment
// variables — never hardcode them here.
// =============================================================================

import { contractUrl } from "@yusufolosun/stx-utils";

export interface NetworkConfig {
  name: string;
  url: string;
  chainId: number;
  explorerNetwork: "mainnet" | "testnet";
  contracts: string[];
}

export const DEVNET: NetworkConfig = {
  name: "devnet",
  url: "http://localhost:20443",
  chainId: 0x80000000,
  explorerNetwork: "testnet", // devnet uses testnet addresses
  contracts: ["easistx-core", "easistx-token"],
};

export const TESTNET: NetworkConfig = {
  name: "testnet",
  url: "https://stacks-node-api.testnet.stacks.co",
  chainId: 0x80000001,
  explorerNetwork: "testnet",
  contracts: ["easistx-core", "easistx-token"],
};

export const MAINNET: NetworkConfig = {
  name: "mainnet",
  url: "https://stacks-node-api.mainnet.stacks.co",
  chainId: 0x00000001,
  explorerNetwork: "mainnet",
  contracts: ["easistx-core", "easistx-token"],
};

/**
 * Resolve a network config by name.
 * Defaults to devnet if the name is unrecognised.
 */
export function getNetwork(name: string): NetworkConfig {
  switch (name.toLowerCase()) {
    case "mainnet":
      return MAINNET;
    case "testnet":
      return TESTNET;
    case "devnet":
    default:
      return DEVNET;
  }
}

/**
 * Build an explorer URL for a deployed contract on the given network.
 */
export function explorerUrl(
  deployerAddress: string,
  contractName: string,
  network: NetworkConfig
): string {
  const principal = `${deployerAddress}.${contractName}`;
  return contractUrl(principal, network.explorerNetwork);
}
