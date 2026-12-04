const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const dataPath = path.join(root, 'faq-data.json');
const htmlPath = path.join(root, 'index.html');
const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));

function validate() {
  if (data.schemaVersion !== 1 || !Array.isArray(data.categories)) throw new Error('Unsupported FAQ schema');
  const ids = new Set();
  const aliasIds = new Set();
  for (const category of data.categories) {
    if (!category.id || !category.labels?.zh || !category.labels?.en || !Array.isArray(category.items)) throw new Error(`Invalid category ${category.id || 'unknown'}`);
    for (const item of category.items) {
      if (!/^Q\d+$/.test(item.id) || ids.has(item.id)) throw new Error(`Invalid or duplicate ID ${item.id}`);
      ids.add(item.id);
      for (const language of ['zh', 'en']) {
        if (!item[language]?.q || !item[language]?.a) throw new Error(`${item.id} is missing ${language} content`);
        if (!Array.isArray(item.searchAliases?.[language])) throw new Error(`${item.id} is missing ${language} search aliases`);
      }
      for (const aliasId of item.aliasIds || []) {
        if (!/^Q\d+$/.test(aliasId) || aliasIds.has(aliasId)) throw new Error(`Invalid or duplicate alias ID ${aliasId}`);
        aliasIds.add(aliasId);
      }
      if (item.temporary && !Number.isFinite(Date.parse(item.activeUntil))) throw new Error(`${item.id} has an invalid activeUntil date`);
    }
  }
  for (const aliasId of aliasIds) if (ids.has(aliasId)) throw new Error(`Alias ${aliasId} is also a canonical ID`);
}

function buildLanguage(language) {
  return data.categories.map((category) => ({
    id: category.id,
    name: category.labels[language],
    icon: category.icon,
    items: category.items.map((item) => ({
      id: item.id,
      q: item[language].q,
      a: item[language].a,
      aliasIds: item.aliasIds || [],
      searchAliases: item.searchAliases[language] || [],
      temporary: Boolean(item.temporary),
      activeUntil: item.activeUntil || null
    }))
  }));
}

function replaceArray(source, variableName, value) {
  const marker = `const ${variableName} = `;
  const markerIndex = source.indexOf(marker);
  if (markerIndex < 0) throw new Error(`Missing ${variableName}`);
  const start = source.indexOf('[', markerIndex + marker.length);
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < source.length; index += 1) {
    const character = source[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === '"') inString = false;
      continue;
    }
    if (character === '"') inString = true;
    else if (character === '[') depth += 1;
    else if (character === ']' && --depth === 0) {
      return source.slice(0, start) + JSON.stringify(value) + source.slice(index + 1);
    }
  }
  throw new Error(`Unterminated ${variableName}`);
}

validate();
let html = fs.readFileSync(htmlPath, 'utf8');
html = replaceArray(html, 'ZH_DATA', buildLanguage('zh'));
html = replaceArray(html, 'EN_DATA', buildLanguage('en'));
fs.writeFileSync(htmlPath, html);
console.log(`Built ${data.categories.flatMap((category) => category.items).length} bilingual FAQ entries.`);
