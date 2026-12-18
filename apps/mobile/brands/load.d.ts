import type { BrandConfig } from './schema';

export const brandsDir: string;
export function brandIds(dir?: string): string[];
export function readBrand(id: string, dir?: string): unknown;
export function generatedFingerprint(configs: Record<string, BrandConfig>): string;
export function generatedFileProblems(configs: Record<string, BrandConfig>, dir?: string): string[];
export function loadBrands(dir?: string): Record<string, BrandConfig>;
export function chooseBrand(
  configs: Record<string, BrandConfig>,
  requested: string | undefined,
): string;
export class BrandConfigError extends Error {
  constructor(problems: string[]);
  problems: string[];
}
