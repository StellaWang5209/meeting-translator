export const DEFAULT_GLOSSARY = [
  ["Web3", "Web3"],
  ["blockchain", "blockchain"],
  ["smart contract", "smart contract"],
  ["wallet", "wallet"],
  ["custody", "custody"],
  ["non-custodial", "non-custodial"],
  ["onchain", "on-chain"],
  ["offchain", "off-chain"],
  ["L1", "Layer 1"],
  ["L2", "Layer 2"],
  ["rollup", "rollup"],
  ["zk", "zero-knowledge"],
  ["ZK", "zero-knowledge"],
  ["EVM", "EVM"],
  ["RPC", "RPC"],
  ["node", "node"],
  ["validator", "validator"],
  ["staker", "staker"],
  ["staking", "staking"],
  ["restaking", "restaking"],
  ["bridge", "bridge"],
  ["cross-chain", "cross-chain"],
  ["MEV", "MEV"],
  ["gas", "gas"],
  ["nonce", "nonce"],
  ["signer", "signer"],
  ["seed phrase", "seed phrase"],
  ["account abstraction", "account abstraction"],
  ["ERC-20", "ERC-20"],
  ["ERC-721", "ERC-721"],
  ["ERC-1155", "ERC-1155"],
  ["DEX", "DEX"],
  ["AMM", "AMM"],
  ["LP", "LP"],
  ["liquidity", "liquidity"],
  ["slippage", "slippage"],
  ["finality", "finality"],
  ["settlement", "settlement"],
  ["governance", "governance"],
  ["DAO", "DAO"],
  ["tokenomics", "tokenomics"],
  ["airdrop", "airdrop"],
  ["vesting", "vesting"],
  ["cliff", "cliff"],
  ["treasury", "treasury"],
  ["subgraph", "subgraph"],
  ["indexer", "indexer"],
  ["signature", "signature"],
  ["proof", "proof"],
  ["privacy", "privacy"],
  ["composability", "composability"]
];

export function parseCustomGlossary(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [left, right] = line.split(/\s*(?:=|:|->)\s*/);
      if (!left || !right) return null;
      return [left.trim(), right.trim()];
    })
    .filter(Boolean);
}

export function formatGlossary(list) {
  return list.map(([from, to]) => `${from} = ${to}`).join("\n");
}
