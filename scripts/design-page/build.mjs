// Builds docs/system-design.html from docs/system-design.md.
//   npm run build   renders the page. Needs Google Chrome to draw the diagrams (set CHROME to change the path)
//   npm run check   exits 1 if the page was built from a different Markdown file or template. No Chrome needed
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const here = import.meta.dirname;
const docs = join(here, '../../docs');
const out = join(docs, 'system-design.html');
const source = readFileSync(join(docs, 'system-design.md'), 'utf8');
const template = readFileSync(join(here, 'template.html'), 'utf8');
const script = readFileSync(join(here, 'build.mjs'), 'utf8');
const hash = createHash('sha256').update(source).update(template).update(script).digest('hex').slice(0, 16);

if (process.argv.includes('--check')) {
  const built = readFileSync(out, 'utf8').match(/name="source-hash" content="(\w+)"/)?.[1];
  if (built !== hash) {
    console.error('docs/system-design.html is out of date. Run: npm --prefix scripts/design-page run build');
    process.exit(1);
  }
  console.log('docs/system-design.html is up to date');
  process.exit(0);
}

const { marked } = await import('marked');
const fonts = readFileSync(join(docs, 'design/identity.html'), 'utf8').match(/@font-face\{[^}]+\}/g).join('\n');
const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const inline = (s) => marked.parseInline(s);
const link = (html) => html.replace(/href="(?!https?:|#)([^"]+)"/g, 'href="https://github.com/isaimartinez/patchwell/blob/main/docs/$1"');

function drawDiagrams(sources) {
  const dir = mkdtempSync(join(tmpdir(), 'design-page-'));
  const lib = readFileSync(join(here, 'node_modules/mermaid/dist/mermaid.min.js'), 'utf8').replace(/<\/script/g, '<\\/script');
  const theme = {
    fontFamily: '"Atkinson Hyperlegible Next", sans-serif', fontSize: '16px',
    primaryColor: '#FFFFFF', primaryBorderColor: '#4A2A6A', primaryTextColor: '#231A2C', lineColor: '#5A5164',
    secondaryColor: '#E7E0F0', tertiaryColor: '#EDEFEA', tertiaryBorderColor: '#857C90', clusterBkg: '#EDEFEA', clusterBorder: '#857C90',
    actorBkg: '#4A2A6A', actorTextColor: '#FFFFFF', actorBorder: '#4A2A6A', actorLineColor: '#857C90', signalColor: '#231A2C', signalTextColor: '#231A2C',
    edgeLabelBackground: '#FFFFFF', rowOdd: '#FFFFFF', rowEven: '#F6F4F9', attributeBackgroundColorOdd: '#FFFFFF', attributeBackgroundColorEven: '#F6F4F9',
  };
  const page = `<!DOCTYPE html><meta charset="utf-8"><style>${fonts}</style><body style="font-family:'Atkinson Hyperlegible Next'">warm up<script>${lib}</script><script>
    (async () => {
      await document.fonts.load('400 16px "Atkinson Hyperlegible Next"'); await document.fonts.ready;
      mermaid.initialize({ startOnLoad: false, theme: 'base', themeVariables: ${JSON.stringify(theme)}, htmlLabels: false, flowchart: { htmlLabels: false }, sequence: { useMaxWidth: true, mirrorActors: false, wrap: true, width: 150, actorMargin: 40 } });
      const result = [];
      for (const [i, src] of ${JSON.stringify(sources)}.entries()) result.push((await mermaid.render('diagram' + i, src)).svg);
      const pre = document.createElement('pre'); pre.id = 'result'; pre.textContent = btoa(unescape(encodeURIComponent(JSON.stringify(result)))); document.body.replaceChildren(pre);
    })().catch((e) => { document.body.innerHTML = '<pre id="failed"></pre>'; document.querySelector('pre').textContent = e.message; });
  </script>`;
  try {
    writeFileSync(join(dir, 'page.html'), page);
    const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    const dom = execFileSync(chrome, ['--headless=new', '--disable-gpu', `--user-data-dir=${dir}/profile`, '--virtual-time-budget=20000', '--dump-dom', `file://${dir}/page.html`], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
    const found = dom.match(/<pre id="result">([^<]+)</)?.[1];
    if (!found) throw new Error(`Diagrams failed: ${dom.match(/<pre id="failed">([^<]*)/)?.[1] ?? 'no output from Chrome'}`);
    return JSON.parse(Buffer.from(found, 'base64').toString('utf8'));
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

const rows = (token) => token.rows.map((row) => row.map((cell) => inline(cell.text)));

const decisions = (token) => `<div class="decisions">${rows(token).map(([question, decision, why]) =>
  `<article><h3>${question}</h3><p class="answer">${decision}</p><p>${why}</p></article>`).join('')}</div>`;

const situations = (token) => `<ol class="situations">${rows(token).map(([n, name, customerSees, customerCan, proSees, proCan]) =>
  `<li id="situation-${n}"><h4><span>${n}</span> ${name}</h4>
  <div><h5>Customer</h5><p>${customerSees}</p><p class="can"><b>Can:</b> ${customerCan}</p></div>
  <div><h5>Pro</h5><p>${proSees}</p><p class="can"><b>Can:</b> ${proCan}</p></div></li>`).join('')}</ol>`;

function table(token) {
  const head = token.header.map((cell) => inline(cell.text));
  if (head[0] === 'Question') return decisions(token);
  if (head[1] === 'Situation') return situations(token);
  const body = rows(token).map((row) => `<tr>${row.map((cell, i) => `<td data-l="${escape(head[i].replace(/<[^>]+>/g, ''))}">${cell}</td>`).join('')}</tr>`).join('');
  return `<table class="${head.length > 2 ? 'stack' : 'two'}"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>`;
}

const tokens = marked.lexer(source);
const diagrams = drawDiagrams(tokens.filter((t) => t.type === 'code' && t.lang === 'mermaid').map((t) => t.text));
const sections = [];
let current = null;
let heading = '';
let drawn = 0;
for (const token of tokens) {
  if (token.type === 'heading' && token.depth === 1) continue;
  if (token.type === 'heading' && token.depth === 2) {
    current = { id: slug(token.text), title: token.text, html: '' };
    sections.push(current);
    heading = token.text;
    continue;
  }
  if (!current) continue; // status lines: the hero shows them
  if (token.type === 'heading') heading = token.text;
  if (token.type === 'table') current.html += table(token);
  else if (token.type === 'code' && token.lang === 'mermaid') {
    current.html += `<figure class="diagram"><div class="scroll" tabindex="0" role="img" aria-label="Diagram: ${escape(heading)}">${diagrams[drawn++]}</div></figure>`;
  } else if (token.type === 'code') {
    current.html += `<div class="code"><button type="button" class="copy">Copy</button><pre tabindex="0"><code>${escape(token.text)}</code></pre></div>`;
  } else current.html += marked.parser([token]);
}

const fill = {
  FONTS: fonts,
  HASH: hash,
  DATE: source.match(/\*\*Date:\*\* (\S+)/)[1],
  STATUS: source.match(/\*\*Status:\*\* (.+)/)[1],
  BUILDS_ON: link(inline(source.match(/\*\*Builds on:\*\* (.+)/)[1])),
  NAV: sections.map((s) => `<a href="#${s.id}">${s.title}</a>`).join(''),
  BODY: sections.map((s) => `<section id="${s.id}"><div class="in"><h2>${s.title}</h2>${link(s.html)}</div></section>`).join('\n'),
};
writeFileSync(out, template.replace(/\{\{(\w+)\}\}/g, (_, key) => fill[key]));
console.log(`Wrote docs/system-design.html: ${sections.length} sections, ${drawn} diagrams`);
