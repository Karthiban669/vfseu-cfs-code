// Typings for the verbatim pii-guard module hybridPiiDetector.js (DEC-024). Do not edit the .js.

export interface HybridPiiMatch {
  type?: string;
  value?: string;
  highlight?: string;
  severity?: string;
  source?: string;
  start?: number;
  end?: number;
  score?: number;
  [key: string]: unknown;
}

export interface HybridPiiResult {
  isPII: boolean;
  severity: "high" | "medium" | "none";
  matches: HybridPiiMatch[];
  nlpReady: boolean;
}

export function detectPiiHybrid(text: string): Promise<HybridPiiResult>;
