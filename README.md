# EasiSTX

Micro-lending DeFi protocol built on the [Stacks](https://www.stacks.co/) blockchain using [Clarity](https://clarity-lang.org/) smart contracts.

## Overview

EasiSTX makes decentralised micro-loans accessible to everyone. Users deposit STX as collateral, borrow against it at a 3:1 ratio, and repay with a flat 5 % APY interest rate. The minimum loan size is just **0.02 STX** (20 000 microSTX), keeping the barrier to entry as low as possible.

### Key Parameters

| Parameter          | Value                      |
|--------------------|----------------------------|
| Minimum loan       | 20 000 microSTX (0.02 STX) |
| Collateral ratio   | 3:1                        |
| Interest rate      | 5 % APY                    |
| Loan maturity      | ~52 560 blocks (~1 year)   |
| Networks           | Stacks Mainnet / Devnet    |

## Project Structure

```
EasiSTX/
├── contracts/
│   ├── easistx-core.clar      # Core lending protocol
│   └── easistx-token.clar     # Governance token (SIP-010)
├── tests/
│   ├── easistx-core_test.ts   # Core contract tests
│   └── easistx-token_test.ts  # Token contract tests
├── scripts/
│   ├── deploy.ts              # Deployment helpers
│   └── config.ts              # Network configuration
├── settings/
│   └── Devnet.toml            # Local devnet config (gitignored)
├── Clarinet.toml              # Project manifest
└── README.md
```

## Getting Started

### Prerequisites

- [Clarinet](https://github.com/hirosystems/clarinet) — Clarity development toolkit

```bash
# Windows
winget install clarinet

# macOS
brew install clarinet
```

### Validate Contracts

```bash
clarinet check
```

### Run Tests

```bash
clarinet test
```

### Interactive Console

```bash
clarinet console
```

## Architecture

1. **easistx-core** — Handles deposits, borrows, repayments, withdrawals, and liquidations.  
2. **easistx-token** — SIP-010 fungible token for future governance and protocol incentives.

## Security

- Emergency pause mechanism (owner-only)
- 3:1 over-collateralisation enforced on every borrow
- Clarity's design prevents re-entrancy and integer overflow
- Strict owner-only access control on admin functions
- All sensitive files (keys, mnemonics, deployment addresses) are gitignored

## Licence

MIT
