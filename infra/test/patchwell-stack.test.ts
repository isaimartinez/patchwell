import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';

import * as cdk from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';

import { PatchwellStack } from '../lib/patchwell-stack.ts';

// What docs/deploy.md promises about the public demo, checked on the synthesized template.

const apiDir = path.resolve(import.meta.dirname, '../../apps/api');

function synth(brands: string[], modelKeyParameter?: string) {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'patchwell-web-'));
  for (const id of brands) {
    fs.mkdirSync(path.join(dist, id));
    fs.writeFileSync(path.join(dist, id, 'index.html'), '<html></html>');
  }
  const app = new cdk.App();
  const stack = new PatchwellStack(app, 'Test', {
    env: { region: 'us-east-2' },
    brands: brands.map((id) => ({ id, dist: path.join(dist, id) })),
    apiDir,
    modelKeyParameter,
  });
  return Template.fromStack(stack);
}

const template = synth(['patchwell']);

test('PostgreSQL is a small RDS instance, encrypted, with no public address', () => {
  template.hasResourceProperties('AWS::RDS::DBInstance', {
    Engine: 'postgres',
    DBInstanceClass: 'db.t4g.micro',
    PubliclyAccessible: false,
    StorageEncrypted: true,
    MultiAZ: false,
  });
});

test('there is no NAT gateway, which would cost more than the rest', () => {
  template.resourceCountIs('AWS::EC2::NatGateway', 0);
});

test('the load balancer admits only CloudFront, never the whole internet', () => {
  const ingress = template.findResources('AWS::EC2::SecurityGroupIngress');
  const groups = template.findResources('AWS::EC2::SecurityGroup');
  const rules = [
    ...Object.values(ingress).map((r) => r.Properties),
    ...Object.values(groups).flatMap((r) => r.Properties.SecurityGroupIngress ?? []),
  ];
  for (const rule of rules) {
    if (rule.CidrIp === '0.0.0.0/0' || rule.CidrIpv6 === '::/0') {
      throw new Error(`A rule is open to everyone: ${JSON.stringify(rule)}`);
    }
  }
  template.hasResourceProperties('AWS::EC2::SecurityGroupIngress', {
    SourcePrefixListId: Match.anyValue(),
    FromPort: 80,
    ToPort: 80,
  });
});

test('one ARM task runs the API, its scheduler and its queue worker, with debug off', () => {
  template.hasResourceProperties('AWS::ECS::TaskDefinition', {
    RuntimePlatform: Match.objectLike({ CpuArchitecture: 'ARM64' }),
    ContainerDefinitions: Match.arrayWith([
      Match.objectLike({
        Name: 'web',
        Command: ['web'],
        Environment: Match.arrayWith([
          { Name: 'APP_ENV', Value: 'production' },
          { Name: 'APP_DEBUG', Value: 'false' },
          { Name: 'PATCHWELL_VIEWER_ADDRESS_HEADER', Value: 'CloudFront-Viewer-Address' },
          { Name: 'PATCHWELL_DEMO_RESET', Value: 'true' },
        ]),
      }),
      Match.objectLike({ Name: 'scheduler', Command: ['scheduler'] }),
      Match.objectLike({ Name: 'queue', Command: ['queue'] }),
    ]),
  });
});

test('the queue worker, which exits every hour, restarts alone and does not stop the API (#71)', () => {
  const task = Object.values(template.findResources('AWS::ECS::TaskDefinition'))[0];
  const queue = task?.Properties.ContainerDefinitions.find((c: { Name: string }) => c.Name === 'queue');
  if (queue?.RestartPolicy?.Enabled !== true) throw new Error('its exit stops the whole task');
  // Any exit code restarts it: the hourly one is 0.
  if (queue.RestartPolicy.IgnoredExitCodes?.length) throw new Error('an exit code is ignored');
  if (queue.RestartPolicy.RestartAttemptPeriod !== 60) throw new Error('an exit in the first minutes stops the task');
});

test('secrets reach the task from Secrets Manager, not as plain environment values', () => {
  const task = Object.values(template.findResources('AWS::ECS::TaskDefinition'))[0];
  const web = task?.Properties.ContainerDefinitions[0];
  const secretNames = web.Secrets.map((s: { Name: string }) => s.Name).sort();
  const envNames = web.Environment.map((e: { Name: string }) => e.Name);
  for (const name of ['APP_KEY', 'DB_PASSWORD', 'DB_USERNAME', 'DB_HOST']) {
    if (!secretNames.includes(name)) throw new Error(`${name} is not a secret`);
    if (envNames.includes(name)) throw new Error(`${name} is in plain environment`);
  }
});

test('a failed deploy rolls back to the last task that worked', () => {
  template.hasResourceProperties('AWS::ECS::Service', {
    DeploymentConfiguration: Match.objectLike({
      DeploymentCircuitBreaker: { Enable: true, Rollback: true },
    }),
  });
});

test('each brand gets its own address, and /api/* there goes uncached to the API', () => {
  const two = synth(['patchwell', 'quillmoor']);
  two.resourceCountIs('AWS::CloudFront::Distribution', 2);
  two.hasResourceProperties('AWS::CloudFront::Distribution', {
    DistributionConfig: Match.objectLike({
      CacheBehaviors: [
        Match.objectLike({
          PathPattern: '/api/*',
          ViewerProtocolPolicy: 'https-only',
          // The managed CachingDisabled policy.
          CachePolicyId: '4135ea2d-6df8-44a3-9df3-4b5a84be39ad',
        }),
      ],
    }),
  });
});

test('/howto is its own page, a screen gets the app, and a file is left alone (#71)', () => {
  const [rewrite] = Object.values(template.findResources('AWS::CloudFront::Function'));
  // The code as CloudFront will run it, called with a request.
  const handler = new Function(`${rewrite?.Properties.FunctionCode}; return handler;`)();
  const served = (uri: string) => handler({ request: { uri } }).uri;
  const expected = {
    '/howto': '/howto/index.html',
    '/howto/': '/howto/index.html',
    '/howto/img/v1.webp': '/howto/img/v1.webp',
    '/': '/index.html',
    '/both': '/index.html',
    '/visits/howto': '/index.html',
    '/favicon.ico': '/favicon.ico',
  };
  for (const [uri, file] of Object.entries(expected)) {
    if (served(uri) !== file) throw new Error(`${uri} is served ${served(uri)}, not ${file}`);
  }
});

test('the model key is wired only once its parameter is named', () => {
  const names = (t: Template) =>
    Object.values(t.findResources('AWS::ECS::TaskDefinition'))[0]?.Properties.ContainerDefinitions[0].Secrets.map(
      (s: { Name: string }) => s.Name,
    );
  if (names(template).includes('ANTHROPIC_API_KEY')) throw new Error('wired without a parameter');
  if (!names(synth(['patchwell'], '/patchwell/model-api-key')).includes('ANTHROPIC_API_KEY')) {
    throw new Error('not wired with a parameter');
  }
});

test('the scheduling assistant is switched on only with the model key, never without it (#16)', () => {
  const switched = (t: Template) =>
    Object.values(t.findResources('AWS::ECS::TaskDefinition'))[0]?.Properties.ContainerDefinitions[0].Environment.find(
      (e: { Name: string }) => e.Name === 'PATCHWELL_SCHEDULING_ASSISTANT',
    )?.Value;
  if (switched(template) !== 'false') throw new Error(`without a key the switch is ${switched(template)}`);
  const withKey = switched(synth(['patchwell'], '/patchwell/model-api-key'));
  if (withKey !== 'true') throw new Error(`with a key the switch is ${withKey}`);
});
