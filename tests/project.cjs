'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const pkg = JSON.parse(read('package.json'));
assert.equal(pkg.author, 'Wendy-Q-W');
assert.equal(pkg.license, 'MIT');
assert.ok(read('LICENSE').includes('Copyright (c) 2026 Wendy-Q-W'));
const html = read('index.html');
assert.match(html, /name="author" content="Wendy-Q-W"/);
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
assert.equal(scripts.length, 2, 'The single file must contain the engine and application scripts');
for (const script of scripts) new Function(script[1]);
assert.ok(!/<(?:script|link)[^>]+(?:src|href)=["']https?:/i.test(html), 'External runtime dependencies detected');
for (const match of read('README.md').matchAll(/!?\[[^\]]*\]\(([^)]+)\)/g)) {
  const target = match[1];
  if (/^https?:/.test(target)) continue;
  assert.ok(fs.existsSync(path.join(root, target)), 'Broken README link: ' + target);
}
for (const workflow of ['ci', 'pages']) {
  assert.match(read('.github/workflows/' + workflow + '.yml'), /npm test/);
  assert.match(read('.github/workflows/' + workflow + '.yml'), /npm run build/);
}
console.log('Project checks passed.');
