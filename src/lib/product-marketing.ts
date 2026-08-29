export type ProductStatus = "available" | "beta" | "coming-soon";

export const PRODUCT_STATUS = {
  pinllm: "beta",
  universalChat: "available",
  manualModelSelection: "available",
  files: "available",
  usageAnalytics: "available",
  tokrouterApi: "available",
  openAiCompatibility: "available",
  anthropicCompatibility: "available",
  providerRegistry: "available",
  pinCode: "beta",
  mcp: "beta",
  skills: "beta",
  autoModel: "coming-soon",
  automaticCostOptimization: "coming-soon",
  qualityTarget: "coming-soon",
  userBudgets: "coming-soon",
  userByok: "coming-soon",
  council: "coming-soon",
  contextVault: "coming-soon",
  contextDebugger: "coming-soon",
  smartCompression: "coming-soon",
  replay: "coming-soon",
  compareMerge: "coming-soon",
  localRouting: "coming-soon",
  workspaces: "coming-soon",
  teams: "coming-soon",
  auditLogs: "coming-soon",
} as const satisfies Record<string, ProductStatus>;

export const PINLLM_PRICING = {
  free: {
    name: "PinLLM Free",
    priceChf: 0,
    status: "beta" as const,
  },
  pro: {
    name: "PinLLM Pro",
    monthlyPriceChf: 5.9,
    lifetimePriceChf: 49,
    activeOffer: "monthly" as const,
    status: "coming-soon" as const,
  },
  team: {
    name: "PinLLM Team",
    targetMonthlyRangeChf: [8, 12] as const,
    status: "coming-soon" as const,
  },
} as const;

export const GITHUB_URL = "https://github.com/LeVraiMattokDev/TokRouter";

