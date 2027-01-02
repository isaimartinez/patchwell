// Asks for the paths of a list, over and over, with a fixed number of requests at once.
//   node load.js <list.tsv> <at once> <seconds> [warm-up seconds] [most requests]
// Prints one line of JSON: every time in ms, and each answer that was not a 200 with its moment.
const http = require('http');
const fs = require('fs');

const [, , list, atOnce, seconds, warmUp = '1', most = 'Infinity'] = process.argv;
const requests = fs.readFileSync(list, 'utf8').trim().split('\n').map((line) => line.split('\t'));
const agent = new http.Agent({ keepAlive: true, maxSockets: Number(atOnce) });
const ms = [];
const not200 = [];
let sent = 0;
let counting = false;
let stopped = false;

const one = () =>
  new Promise((done) => {
    const [token, path] = requests[sent++ % requests.length];
    const start = process.hrtime.bigint();
    const end = (status) => {
      if (counting) ms.push(+(Number(process.hrtime.bigint() - start) / 1e6).toFixed(2));
      if (counting && status !== 200) not200.push([Date.now(), status]);
      done();
    };
    http
      .get({ host: 'pwbench-app', port: 8080, path, agent, headers: { authorization: `Bearer ${token}`, accept: 'application/json' } }, (response) => {
        response.resume();
        response.on('end', () => end(response.statusCode));
      })
      .on('error', (error) => end(error.code));
  });

const wait = (s) => new Promise((done) => setTimeout(done, s * 1000));

(async () => {
  const workers = Array.from({ length: Number(atOnce) }, async () => {
    while (!stopped && sent < Number(most)) await one();
  });
  await wait(Number(warmUp));
  counting = true;
  const start = Date.now();
  await Promise.race([wait(Number(seconds)), Promise.all(workers)]);
  counting = false;
  stopped = true;
  const elapsed = (Date.now() - start) / 1000;
  await Promise.all(workers);
  process.stdout.write(JSON.stringify({ sent, start, seconds: elapsed, not200, ms }), () => process.exit(0));
})();
