// Runs the checks. When one fails, it runs the same check on the base commit and blocks only on
// failures that are not there. If the two cannot be compared, it blocks.
import { spawnSync } from 'node:child_process';
import { constants, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

const root = process.cwd();
const temp = realpathSync(mkdtempSync(join(tmpdir(), 'gate-'))); // on macOS the temp folder is behind a link
const base = git('merge-base', 'HEAD', process.env.GATE_BASE ?? 'origin/main');

// Each `failures` turns the output into a list of short names that stay the same on both commits,
// so they have no line numbers. `count` says how many tests ran.
const steps = [
  {
    name: 'api format',
    dir: 'apps/api',
    command: ['vendor/bin/pint', '--test', '--format=json'],
    failures: ({ stdout, dir }) => {
      const { files = [], errors = [] } = JSON.parse(stdout);
      return [...files.map((f) => inside(dir, f.path ?? f.name)), ...errors.map((e) => `${inside(dir, e.path)}: ${e.message}`)];
    },
  },
  {
    name: 'api types',
    dir: 'apps/api',
    command: ['vendor/bin/phpstan', 'analyse', '--no-progress', '--memory-limit=1G', '--error-format=json'],
    failures: ({ stdout, dir }) => {
      const { files, errors } = JSON.parse(stdout);
      const inFiles = Object.entries(files).flatMap(([file, { messages }]) => messages.map((m) => `${inside(dir, file)}: ${m.message}`));
      return [...inFiles, ...errors];
    },
  },
  {
    name: 'api tests',
    dir: 'apps/api',
    command: ['vendor/bin/pest', '--ci', '--log-junit', '{report}'], // --ci ignores a forgotten ->only()
    count: ({ report }) => (report.match(/<testcase /g) ?? []).length,
    failures: ({ report }) =>
      [...report.matchAll(/<testcase name="([^"]*)"([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g)]
        .filter(([, , , body]) => /<(failure|error)\b/.test(body ?? ''))
        .map(([, name, attributes]) => `${/ class="([^"]*)"/.exec(attributes)?.[1] ?? ''}: ${name}`),
  },
  {
    name: 'mobile format and lint',
    dir: 'apps/mobile',
    command: ['npx', '--no-install', 'eslint', '.', '--max-warnings', '0', '--format', 'json'],
    failures: ({ stdout, dir }) =>
      JSON.parse(stdout).flatMap((f) => f.messages.map((m) => `${inside(dir, f.filePath)}: ${m.ruleId ?? 'error'}: ${m.message}`)),
  },
  {
    name: 'mobile types',
    dir: 'apps/mobile',
    command: ['npm', 'run', '--silent', 'typecheck'],
    failures: ({ stdout }) => [...stdout.matchAll(/^(.+?)\(\d+,\d+\): error (.+)$/gm)].map(([, file, message]) => `${file}: ${message}`),
  },
  {
    name: 'mobile tests',
    dir: 'apps/mobile',
    command: ['npx', '--no-install', 'jest', '--ci', '--json', '--outputFile', '{report}'],
    count: ({ report }) => JSON.parse(report).numTotalTests,
    failures: ({ report, dir }) =>
      JSON.parse(report).testResults.filter((file) => file.status === 'failed').flatMap((file) => {
        // The titles in the message include failures outside a test, such as in afterAll.
        const titles = [...file.message.matchAll(/^ *● (.+)$/gm)].map(([, title]) => title.trim());
        return (titles.length ? titles : ['the file did not run']).map((title) => `${inside(dir, file.name)}: ${title}`);
      }),
  },
  { name: 'mobile brands', dir: 'apps/mobile', command: ['node', 'scripts/brands.mjs', '--check'] }, // configs valid, generated file current
  { name: 'infra types', dir: 'infra', command: ['npx', '--no-install', 'tsc', '--noEmit'] },
  { name: 'infra tests', dir: 'infra', command: ['node', '--import', 'tsx', '--test', 'test/patchwell-stack.test.ts'] },
  { name: 'repo guard tests', dir: '.', command: ['/usr/bin/env', 'python3', '.claude/hooks/guard_test.py'] },
  { name: 'repo private terms', dir: '.', command: ['scripts/scan-private.sh', base] },
  { name: 'repo design page', dir: '.', command: ['node', 'scripts/design-page/build.mjs', '--check'] },
  { name: 'repo skill evals', dir: '.', command: ['evals/run.sh', '--static'] }, // no model: checkers and skill files
  { name: 'repo brand scan', dir: '.', command: ['node', 'scripts/brand-scan.mjs'] }, // #14: no brand in the source
];

function git(...args) {
  const result = spawnSync('git', args, { encoding: 'utf8' });
  if (result.status !== 0) stop(`git ${args.join(' ')} failed: ${result.stderr.trim()}`);
  return result.stdout.trim();
}

function stop(message) {
  console.error(`GATE RED: ${message}`);
  rmSync(temp, { recursive: true, force: true });
  process.exit(1);
}

function inside(dir, file) {
  return file.startsWith('/') ? relative(dir, file) : file;
}

function run(step, from) {
  const dir = join(from, step.dir);
  const reportFile = join(temp, 'report');
  rmSync(reportFile, { force: true });
  const [program, ...args] = step.command.map((part) => (part === '{report}' ? reportFile : part));
  const env = { ...process.env, PAO_DISABLE: '1', NO_COLOR: '1' }; // pao changes the output when an agent runs it
  const result = spawnSync(program, args, { cwd: dir, env, encoding: 'utf8', maxBuffer: 1 << 28 });
  const output = { stdout: result.stdout ?? '', dir, report: existsSync(reportFile) ? readFileSync(reportFile, 'utf8') : '' };
  const text = `${output.stdout}\n${result.stderr ?? ''}${result.error ? `\n${result.error.message}` : ''}`.trim();
  const read = (how) => {
    try {
      return how?.(output);
    } catch {
      return undefined;
    }
  };
  const passed = result.status === 0;
  return { passed, text, failures: passed ? [] : read(step.failures), count: read(step.count) };
}

// The base commit is unpacked in a temp folder. Dependencies are copied from here when the lockfile is the same.
let baseDir;
function baseFolder() {
  if (baseDir) return baseDir;
  baseDir = join(temp, 'base');
  mkdirSync(baseDir);
  git('archive', '--output', join(temp, 'base.tar'), base);
  if (spawnSync('tar', ['-xf', join(temp, 'base.tar'), '-C', baseDir]).status !== 0) stop('the base commit could not be unpacked');
  return baseDir;
}

function failuresOnBase(step) {
  const from = baseFolder();
  const dir = join(from, step.dir);
  if (!existsSync(dir)) return []; // the app does not exist there, so every failure is new
  const [lock, deps, install] = step.dir === 'apps/api'
    ? ['composer.lock', 'vendor', ['composer', 'install', '--no-interaction', '--quiet']]
    : ['package-lock.json', 'node_modules', ['npm', 'ci', '--silent']];
  if (!existsSync(join(dir, deps))) {
    const same = existsSync(join(dir, lock)) && readFileSync(join(dir, lock), 'utf8') === readFileSync(join(root, step.dir, lock), 'utf8');
    if (same) cpSync(join(root, step.dir, deps), join(dir, deps), { recursive: true, verbatimSymlinks: true, mode: constants.COPYFILE_FICLONE });
    else if (spawnSync(install[0], install.slice(1), { cwd: dir }).status !== 0) return undefined;
  }
  const result = run(step, from);
  return result.passed ? [] : result.failures?.length ? result.failures : undefined;
}

function newFailures(now, before) {
  const left = [...before];
  return now.filter((failure) => {
    const at = left.indexOf(failure);
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  });
}

const wanted = process.argv.slice(2);
const chosen = steps.filter(({ name }) => !wanted.length || wanted.some((prefix) => name.startsWith(prefix)));
if (!chosen.length) stop(`no step starts with: ${wanted.join(', ')}`);

console.log(`Base ${base.slice(0, 7)}. Uncommitted files: ${git('status', '--porcelain').split('\n').filter(Boolean).length}\n`);
const red = [];
for (const step of chosen) {
  const start = Date.now();
  const result = run(step, root);
  const label = `${step.name}${result.count === undefined ? '' : ` (${result.count})`}`;
  const time = () => `${((Date.now() - start) / 1000).toFixed(1)} s`;
  if (result.passed && step.count && !result.count) {
    red.push(step.name);
    console.log(`FAIL  ${label}: no tests ran`);
  } else if (result.passed) {
    console.log(`ok    ${label}  ${time()}`);
    for (const note of result.text.match(/^note: .*$/gm) ?? []) console.log(`        ${note}`);
  } else {
    const comparable = step.failures && result.failures?.length;
    const before = comparable ? failuresOnBase(step) : undefined;
    const added = before && newFailures(result.failures, before);
    if (added && !added.length) {
      console.log(`old   ${label}: ${result.failures.length} failing, all of them also on the base  ${time()}`);
      continue;
    }
    red.push(step.name);
    console.log(`FAIL  ${label}  ${time()}`);
    if (added) console.log(added.map((failure) => `        new: ${failure.split('\n')[0]}`).join('\n'));
    else if (comparable) console.log('        the base could not be checked, so nothing was excused');
    if (!added) console.log(result.text.split('\n').slice(-25).map((line) => `        ${line}`).join('\n'));
  }
}
rmSync(temp, { recursive: true, force: true });
const part = wanted.length ? ` (only: ${wanted.join(', ')})` : '';
console.log(red.length ? `\nGATE RED: ${red.join(', ')}${part}` : `\nGATE GREEN${part}`);
process.exit(red.length ? 1 : 0);
