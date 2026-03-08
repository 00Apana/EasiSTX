// =============================================================================
// EasiSTX Network Configuration
// =============================================================================
// Centralised network constants for deployment scripts.
// Sensitive values (private keys, mnemonics) must come from environment
// variables — never hardcode them here.
// =============================================================================

export interface NetworkConfig {
  name: string;
  url: string;
  chainId: number;
  contracts: string[];
}

export const DEVNET: NetworkConfig = {
  name: "devnet",
  url: "http://localhost:20443",
  chainId: 0x80000000,
  contracts: ["easistx-core", "easistx-token"],
};

export const TESTNET: NetworkConfig = {
  name: "testnet",
  url: "https://stacks-node-api.testnet.stacks.co",
  chainId: 0x80000001,
  contracts: ["easistx-core", "easistx-token"],
};

export const MAINNET: NetworkConfig = {
  name: "mainnet",
  url: "https://stacks-node-api.mainnet.stacks.co",
  chainId: 0x00000001,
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
