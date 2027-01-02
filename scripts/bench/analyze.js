// node analyze.js <runs.jsonl>: the tables of the report, and the rule of #106.
const fs = require('fs');

const runs = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map((line) => JSON.parse(line));
const at = (sorted, share) => sorted[Math.min(sorted.length - 1, Math.ceil(share * sorted.length) - 1)];
const sort = (list) => [...list].sort((a, b) => a - b);
const sum = (list) => list.reduce((a, b) => a + b, 0);
const range = (list, digits = 1) => `${sort(list)[0].toFixed(digits)} to ${sort(list).at(-1).toFixed(digits)}`;
const unique = (key, from = runs) => [...new Set(from.map((run) => run[key]))];
const options = ['original', 'query', 'persistent', 'octane'].filter((option) => unique('option').includes(option));

for (const machine of unique('machine')) {
  for (const list of unique('list')) {
    for (const atOnce of sort(unique('at_once'))) {
      const here = runs.filter((run) => run.machine === machine && run.list === list && run.at_once === atOnce);
      if (!here.length) continue;
      console.log(`\n### ${machine}, ${list}, ${atOnce} at once, ${unique('round', here).length} rounds\n`);
      console.log('| Option | Requests | Typical ms | Typical, by round | p95 ms | p99 ms | p99, by round | Requests/s | App CPU ms | PostgreSQL CPU ms | Memory MB | Not 200 |');
      console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
      for (const option of options) {
        const mine = here.filter((run) => run.option === option);
        if (!mine.length) continue;
        const all = sort(mine.flatMap((run) => run.ms));
        const sent = sum(mine.map((run) => run.sent));
        const per = (key) => (sum(mine.map((run) => run[key])) / sent / 1000).toFixed(1);
        const each = (share) => mine.map((run) => at(sort(run.ms), share));
        console.log(`| ${[option, all.length, at(all, 0.5).toFixed(1), range(each(0.5)), at(all, 0.95).toFixed(1), at(all, 0.99).toFixed(1), range(each(0.99)),
          (all.length / sum(mine.map((run) => run.seconds))).toFixed(0), per('app_us'), per('pg_us'), Math.max(...mine.map((run) => run.memory)), sum(mine.map((run) => run.not200.length))].join(' | ')} |`);
      }
    }
  }
}

// The rule: Octane only when its typical time and its p99, with 8 at once, are both at least 20%
// lower than with persistent connections, in every round.
const pick = (option, round) => runs.find((run) => run.machine === '4 CPUs' && run.list === 'mixed' && run.at_once === 8 && run.option === option && run.round === round);
const rounds = unique('round', runs.filter((run) => run.machine === '4 CPUs'));
if (rounds.length && rounds.every((round) => pick('octane', round) && pick('persistent', round))) {
  console.log('\n### Octane against persistent connections, 4 CPUs, 8 at once\n\n| Round | Typical | p99 |\n| --- | --- | --- |');
  let every = true;
  for (const round of rounds) {
    const lower = [0.5, 0.99].map((share) => (1 - at(sort(pick('octane', round).ms), share) / at(sort(pick('persistent', round).ms), share)) * 100);
    every &&= lower.every((percent) => percent >= 20);
    console.log(`| ${round} | ${lower.map((percent) => `${Math.abs(percent).toFixed(0)}% ${percent < 0 ? 'higher' : 'lower'}`).join(' | ')} |`);
  }
  console.log(`\nAt least 20% lower on both, in every round: ${every ? 'yes' : 'no'}.`);
}
