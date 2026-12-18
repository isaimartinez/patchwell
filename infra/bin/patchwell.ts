import * as fs from 'node:fs';
import * as path from 'node:path';

import * as cdk from 'aws-cdk-lib';

import { PatchwellStack } from '../lib/patchwell-stack.ts';

// docs/deploy.md. The deploy job builds the web app once per brand into
// $PATCHWELL_WEB_DIST/<brand> before it runs `cdk deploy`.
const root = path.resolve(import.meta.dirname, '../..');
const webDist = process.env.PATCHWELL_WEB_DIST ?? path.join(root, 'apps/mobile/dist-brands');
const brands = (process.env.PATCHWELL_BRANDS ?? 'patchwell')
  .split(',')
  .map((id) => id.trim())
  .filter(Boolean)
  .map((id) => ({ id, dist: path.join(webDist, id) }));

for (const brand of brands) {
  if (!fs.existsSync(path.join(brand.dist, 'index.html'))) {
    throw new Error(`No web build for ${brand.id} in ${brand.dist}. Build it first (docs/deploy.md).`);
  }
}

const app = new cdk.App();
new PatchwellStack(app, 'Patchwell', {
  // Account-agnostic, so synth needs no AWS calls. The deploy job's credentials pick the account.
  env: { region: 'us-east-2' },
  description: 'Patchwell public demo (docs/deploy.md)',
  brands,
  apiDir: path.join(root, 'apps/api'),
  modelKeyParameter: process.env.PATCHWELL_MODEL_KEY_PARAMETER || undefined,
});
