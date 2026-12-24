// Typings for the verbatim pii-guard module nlpEntityDetector.js (DEC-024). Do not edit the .js.

export interface NlpEntity {
  entity: string;
  word: string;
  score: number;
  start: number | null;
  end: number | null;
}

export function isNlpReady(): boolean;
export function getNlpLoadError(): unknown;
export function preloadModel(): Promise<unknown>;
export function extractEntities(text: string, options?: { minScore?: number }): Promise<NlpEntity[]>;
