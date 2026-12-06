export const COPY = {
  deterministic: "Deterministic math: 90-day moving average", // rendered with a ✓ icon
  custody: "CBN & SEC regulated • Funds held directly with Cowrywise Trustees",
  bvnPledge: "NDPR compliant: your BVN is verified in-memory directly with NIBSS. We only keep the last 4 digits.", // OPEN ISSUE #1
  bvnShort: "BVN verified in-memory", // landing badge
  yieldDisclaimer: "Yields are indicative, shown as of {date}, and are not guaranteed.",
  nonCustodial: "Ledja never holds your money. Investments are held with the regulated custodian in your name.",
} as const;

export const CIRCUIT_BREAKER = {
  staleDays: 21,
  minRunwayMonths: 3,
} as const;
