// Saves answers and compares them.
//   node compare.js save <out.json> [lists]     1,079 answers, or 617 with `lists`
//   node compare.js step <out.json> <step> [pro] one step of the visits that change, added to the file
//   node compare.js diff <one.json> <two.json>  exits 1 on any difference in status, headers or body
const http = require('http');
const fs = require('fs');

const [, , action, file, extra, pro] = process.argv;
const rows = (name) => fs.readFileSync(`/b/data/${name}.tsv`, 'utf8').trim().split('\n').map((line) => line.split('\t'));
const token = (id) => `${id}|bench-token-${id}`;
const as = (id) => `Bearer ${token(id)}`;
const lists = '/api/v1/visits';
const changing = ['date', 'server', 'x-powered-by', 'connection', 'keep-alive', 'transfer-encoding', 'content-length'];
const saved = [];

const call = (name, path, { method = 'GET', auth, headers = {}, body } = {}) =>
  new Promise((done, fail) => {
    const sent = { accept: 'application/json', ...headers };
    if (auth !== undefined) sent.authorization = auth;
    if (body) sent['content-type'] = 'application/json';
    for (const key in sent) if (sent[key] === null) delete sent[key];
    const request = http.request({ host: 'pwbench-app', port: 8080, path, method, headers: sent }, (response) => {
      const parts = [];
      response.on('data', (part) => parts.push(part));
      response.on('end', () => {
        const kept = { ...response.headers };
        for (const key of changing) delete kept[key];
        const encoding = response.headers['content-encoding'] ? 'base64' : 'utf8';
        const answer = { name, method, path, status: response.statusCode, headers: kept, body: Buffer.concat(parts).toString(encoding) };
        saved.push(answer);
        done(answer);
      });
    });
    request.on('error', fail);
    request.end(body && JSON.stringify(body));
  });

const next = (answer) => JSON.parse(answer.body).meta?.next_cursor;

async function saveLists() {
  // Every kind of person, page by page.
  const pages = { cust: 6, twozones: 6, busiest: 3, pro: 2 };
  const seen = new Set();
  for (const [kind, id] of rows('people')) {
    if (seen.has(id)) continue;
    seen.add(id);
    let cursor = null;
    let page = 0;
    do {
      cursor = next(await call(`list ${kind} page ${++page}`, lists + (cursor ? `?cursor=${cursor}` : ''), { auth: as(id) }));
    } while (cursor && page < (pages[kind] ?? 3));
  }

  // Signing in.
  await call('no token', lists);
  await call('no token, no accept', lists, { headers: { accept: null } });
  const tokens = {
    garbage: 'Bearer nope', 'wrong secret': 'Bearer 5|nope', 'other id': 'Bearer 6|bench-token-5', 'no id': 'Bearer bench-token-5',
    basic: 'Basic abc', empty: 'Bearer ', lowercase: `bearer ${token(778)}`, 'unknown id': 'Bearer 99999999|x',
    'huge id': 'Bearer 99999999999999999999999|x', 'negative id': 'Bearer -1|x', old: 'Bearer 900001|old', expired: 'Bearer 900002|old2',
    spaces: `Bearer   ${token(779)}`,
  };
  for (const name in tokens) await call(`token ${name}`, lists, { auth: tokens[name] });

  // Cursors.
  const good = { p: 'rest', d: '2026-06-01', i: '01k0000e2a70c157d22da750d5' };
  const cursor = (value) => `?cursor=${Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url')}`;
  const queries = {
    bad: '?cursor=zzz', empty: '?cursor=', array: '?cursor[]=a', 'bad part': cursor({ ...good, p: 'x' }), 'short date': cursor({ ...good, d: '2026-6-1' }),
    'impossible date': cursor({ ...good, d: '2026-02-31' }), 'bad id': cursor({ ...good, i: '01' }), number: cursor('5'), 'date not text': cursor({ ...good, d: 5 }),
    'not base64': '?cursor=%%%', rest: cursor(good), upcoming: cursor({ ...good, p: 'upcoming' }), 'uppercase id': cursor({ ...good, i: good.i.toUpperCase() }),
    padded: `${cursor(good)}==`, spaces: '?cursor=%20%20', trimmed: `${cursor(good).replace('=', '=%20')}%20`, 'other parameter': '?foo=1&page=2',
    twice: `?cursor=zzz&${cursor(good).slice(1)}`, 'date and newline': cursor({ ...good, d: '2026-06-01\n' }), 'other key': cursor({ ...good, z: 1 }),
  };
  for (const name in queries) await call(`cursor ${name}`, lists + queries[name], { auth: as(777) });

  // Methods and headers.
  const origin = 'https://a.test';
  for (const method of ['POST', 'DELETE', 'HEAD', 'OPTIONS']) await call(`method ${method}`, lists, { method, auth: as(777) });
  await call('preflight', lists, { method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'GET', 'access-control-request-headers': 'authorization' } });
  await call('origin', lists, { auth: as(777), headers: { origin } });
  await call('no accept', lists, { auth: as(777), headers: { accept: null } });
  await call('html', lists, { auth: as(777), headers: { accept: 'text/html' } });
  await call('slash', `${lists}/`, { auth: as(777) });
  await call('gzip', lists, { auth: as(777), headers: { 'accept-encoding': 'gzip' } });
  await call('unknown route', '/api/v1/nope', { auth: as(777) });

  // One person over the limit of 60 a minute, then another person. The middle ones are not kept.
  for (let i = 1; i <= 62; i++) {
    await call(`limit ${i}`, lists, { auth: as(1234) });
    if (i > 1 && i < 59) saved.pop();
  }
  await call('limit, another person', lists, { auth: as(1235) });
}

async function saveOthers() {
  for (const [visit, customer, visitPro] of rows('visits')) {
    await call('visit of the customer', `${lists}/${visit}`, { auth: as(customer) });
    await call('visit of the pro', `${lists}/${visit}`, { auth: as(visitPro) });
    await call('visit of a stranger', `${lists}/${visit}`, { auth: as((Number(customer) % 50000) + 1) });
  }
  await call('visit missing', `${lists}/01k0000e2a70c157d22da75zzz`, { auth: as(5) });
  await call('visit bad id', `${lists}/abc`, { auth: as(5) });
  await call('visit no token', `${lists}/abc`);
  for (const [, id] of rows('people').slice(0, 240)) {
    const cursor = next(await call('notices', '/api/v1/notifications', { auth: as(id) }));
    if (cursor && Number(id) % 4 === 0) await call('notices page 2', `/api/v1/notifications?cursor=${cursor}`, { auth: as(id) });
  }
  await call('notices bad cursor', '/api/v1/notifications?cursor=x', { auth: as(5) });
  await call('notices no token', '/api/v1/notifications');
}

async function step(name) {
  const [late, accept, withdraw, move, cutoff] = rows('changes').map(([, visit, customer, visitPro, proposal, option]) => ({ visit, customer, pro: visitPro, proposal, option }));
  const see = async (people) => {
    for (const id of people) await call(`${name}: list of ${id}`, lists, { auth: as(id) });
  };
  const post = (id, path, body) => call(`${name}: ${path.replace(/01[a-z0-9]{24}/, '{id}')}`, `/api/v1${path}`, { method: 'POST', auth: as(id), body, headers: { 'idempotency-key': name + id } });
  if (name.startsWith('cutoff')) await see([cutoff.customer]);
  else if (name === 'assigned') await see([late.customer, pro]);
  else if (name === 'move') {
    const options = await call('move: options', `${lists}/${move.visit}/move-options`, { auth: as(move.customer) });
    await post(move.customer, `/visits/${move.visit}/move`, { option_id: JSON.parse(options.body).data[0].id });
  } else if (name === 'accept') await post(accept.customer, `/proposals/${accept.proposal}/accept`, { option_id: accept.option });
  else if (name === 'withdraw') await post(withdraw.pro, `/proposals/${withdraw.proposal}/withdraw`, {});
  else await see([late, accept, withdraw, move].flatMap((v) => [v.customer, v.pro]));
}

function diff(one, two) {
  const differences = {};
  let same = 0;
  for (let i = 0; i < Math.max(one.length, two.length); i++) {
    const a = one[i] ?? { headers: {} };
    const b = two[i] ?? { headers: {} };
    const found = [];
    if (a.name !== b.name || a.path !== b.path) found.push('not the same request');
    if (a.status !== b.status) found.push(`status ${a.status} and ${b.status}`);
    if (a.body !== b.body) found.push('body');
    for (const key of new Set([...Object.keys(a.headers), ...Object.keys(b.headers)])) {
      if (String(a.headers[key]) !== String(b.headers[key])) found.push(`${key}: ${a.headers[key]} and ${b.headers[key]}`);
    }
    if (found.length) (differences[found.join(', ')] ??= []).push(a.name ?? b.name);
    else same++;
  }
  console.log(`${same} of ${one.length} the same`);
  for (const what in differences) console.log(`  ${what}: ${differences[what].length}, such as ${differences[what].slice(0, 3).join('; ')}`);
  return same === one.length && one.length === two.length && same > 0;
}

(async () => {
  const read = (path) => JSON.parse(fs.readFileSync(path));
  if (action === 'diff') process.exit(diff(read(file), read(extra)) ? 0 : 1);
  if (action === 'save') {
    await saveLists();
    if (extra !== 'lists') await saveOthers();
  } else {
    if (fs.existsSync(file)) saved.push(...read(file));
    await step(extra);
  }
  fs.writeFileSync(file, JSON.stringify(saved));
})();
