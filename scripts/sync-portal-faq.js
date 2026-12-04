const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(root, 'faq-data.json'), 'utf8'));
const portalPath = path.resolve(process.argv[2] || '');
if (!portalPath) throw new Error('Usage: node scripts/sync-portal-faq.js /path/to/portal/index.html');

const englishData = data.categories.map((category) => ({
  id: category.id,
  name: category.labels.en,
  icon: category.icon,
  items: category.items.map((item) => ({
    id: item.id,
    q: item.en.q,
    a: item.en.a,
    aliasIds: item.aliasIds || [],
    searchAliases: item.searchAliases.en || [],
    temporary: Boolean(item.temporary),
    activeUntil: item.activeUntil || null
  }))
}));

function locateArray(source, variableName) {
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
    else if (character === ']' && --depth === 0) return { start, end: index + 1 };
  }
  throw new Error(`Unterminated ${variableName}`);
}

let source = fs.readFileSync(portalPath, 'utf8');
const range = locateArray(source, 'EN_DATA');
source = source.slice(0, range.start) + JSON.stringify(englishData) + source.slice(range.end);

const refreshedRange = locateArray(source, 'EN_DATA');
const currentLangMarker = "let currentLang = 'en';";
const currentLangIndex = source.indexOf(currentLangMarker, refreshedRange.end);
if (currentLangIndex < 0) throw new Error('Missing currentLang marker');
source = source.slice(0, refreshedRange.end + 1) + '\n\n// FAQ content is generated from yoyo-koc-faq/faq-data.json.\n' + source.slice(currentLangIndex);

const uiSource = fs.readFileSync(path.join(__dirname, 'portal-faq-ui.js'), 'utf8').trim();
const themeSource = fs.readFileSync(path.join(__dirname, 'portal-faq-theme.css'), 'utf8').trim();
const themeStartMarker = '<!-- FAQ_THEME_START -->';
const themeEndMarker = '<!-- FAQ_THEME_END -->';
const themeBlock = `${themeStartMarker}\n<style>\n${themeSource}\n</style>\n${themeEndMarker}`;
const existingThemeStart = source.indexOf(themeStartMarker);
const existingThemeEnd = source.indexOf(themeEndMarker, existingThemeStart + themeStartMarker.length);
if (existingThemeStart >= 0 && existingThemeEnd >= 0) {
  source = source.slice(0, existingThemeStart) + themeBlock + source.slice(existingThemeEnd + themeEndMarker.length);
} else {
  const headEnd = source.indexOf('</head>');
  if (headEnd < 0) throw new Error('Missing </head> marker');
  source = source.slice(0, headEnd) + `${themeBlock}\n` + source.slice(headEnd);
}

const uiStartMarker = '// FAQ_UI_START';
const uiEndMarker = '// FAQ_UI_END';
const existingUiStart = source.indexOf(uiStartMarker, currentLangIndex);
const existingUiEnd = source.indexOf(uiEndMarker, existingUiStart + uiStartMarker.length);
if (existingUiStart >= 0 && existingUiEnd >= 0) {
  const scriptEnd = source.indexOf('</script>', existingUiEnd);
  const legacyRenderMarker = 'renderFAQ(EN_DATA);';
  const legacyRenderEnd = source.lastIndexOf(legacyRenderMarker, scriptEnd);
  const replaceEnd = legacyRenderEnd > existingUiEnd
    ? legacyRenderEnd + legacyRenderMarker.length
    : existingUiEnd + uiEndMarker.length;
  source = source.slice(0, existingUiStart) + `${uiStartMarker}\n${uiSource}\n${uiEndMarker}` + source.slice(replaceEnd);
} else {
  const functionStart = source.indexOf('function esc(', currentLangIndex);
  const renderEndMarker = 'renderFAQ(EN_DATA);';
  const scriptEnd = source.indexOf('</script>', functionStart);
  const renderEnd = source.lastIndexOf(renderEndMarker, scriptEnd);
  if (functionStart < 0 || renderEnd < 0) throw new Error('Unable to locate the Portal FAQ UI block');
  source = source.slice(0, functionStart) + `${uiStartMarker}\n${uiSource}\n${uiEndMarker}` + source.slice(renderEnd + renderEndMarker.length);
}

fs.writeFileSync(portalPath, source);
console.log(`Synced ${englishData.flatMap((category) => category.items).length} canonical FAQ entries to ${portalPath}`);
