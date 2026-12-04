const fs = require('fs');
const assert = require('assert');

const data = JSON.parse(fs.readFileSync('faq-data.json', 'utf8'));
const items = data.categories.flatMap((category) => category.items);
const ids = items.map((item) => item.id);
const aliases = items.flatMap((item) => item.aliasIds || []);
const serialized = JSON.stringify(data);
const page = fs.readFileSync('index.html', 'utf8');
const portalUi = fs.readFileSync('scripts/portal-faq-ui.js', 'utf8');
const portalTheme = fs.readFileSync('scripts/portal-faq-theme.css', 'utf8');

assert.strictEqual(items.length, 55);
assert.strictEqual(new Set(ids).size, ids.length);
assert.strictEqual(new Set(aliases).size, aliases.length);
assert(!ids.some((id) => aliases.includes(id)));
assert(data.categories.every((category) => category.items.length > 0));
assert(items.every((item) => item.zh.q && item.zh.a && item.en.q && item.en.a));
assert(items.every((item) => Array.isArray(item.searchAliases.zh) && Array.isArray(item.searchAliases.en)));
assert(!serialized.includes('#reward-rules Q1'));
assert(!serialized.includes('客服私信 06/'));
assert(!serialized.includes('more than 5 pure content points'));
assert(!serialized.includes('超过 5 个纯内容分'));
assert(serialized.includes('at least 5 pure content points'));
assert(serialized.includes('至少 5 个纯内容分'));
assert(serialized.includes("Seraphina's Bot"));
assert(serialized.includes('Seraphina’s Bot'));
assert(page.includes("localStorage.getItem('faq_theme_v2') === 'light' ? 'light' : 'dark'"));
assert(page.includes('data-theme-choice="dark"'));
assert(page.includes('data-theme-choice="light"'));
assert(page.includes("normalizeSearch([item.q].concat(item.searchAliases || []).join(' '))"));
assert(!page.includes('rarity-tag'));
assert(portalUi.includes("normalizeFAQSearch([item.q].concat(item.searchAliases || []).join(' '))"));
assert(portalUi.includes("classList.toggle('open', opening)"));
assert(portalTheme.includes('data-portal-theme="light"'));
assert(portalTheme.includes('html:not([data-portal-theme="light"])'));
assert(page.includes('.item-body p:has(strong){color:#e1e7f0!important'));
assert(portalTheme.includes('.item-body p:has(strong)'));

for (const item of items.filter((entry) => entry.temporary)) {
  assert(Number.isFinite(Date.parse(item.activeUntil)));
}

console.log(`FAQ data tests passed (${items.length} canonical questions, ${aliases.length} legacy aliases).`);
