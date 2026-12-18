import type { BrandConfig } from './schema';

export const brandsDir: string;
export function brandIds(dir?: string): string[];
export function readBrand(id: string, dir?: string): unknown;
export function loadBrands(dir?: string): Record<string, BrandConfig>;
export function chooseBrand(
  configs: Record<string, BrandConfig>,
  requested: string | undefined,
): string;
export class BrandConfigError extends Error {
  problems: string[];
}
