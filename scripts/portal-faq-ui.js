function esc(value) {
  return String(value || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function fmtInline(value) {
  return value.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>');
}

function fmtAnswer(text) {
  const lines = String(text || '').split(String.fromCharCode(10));
  let html = '';
  let listOpen = false;
  function closeList() {
    if (listOpen) {
      html += '</ul>';
      listOpen = false;
    }
  }
  lines.forEach(line => {
    const value = line.trim();
    if (!value) {
      closeList();
      return;
    }
    if (value.startsWith('- ')) {
      if (!listOpen) {
        html += '<ul>';
        listOpen = true;
      }
      html += '<li>' + fmtInline(esc(value.slice(2))) + '</li>';
      return;
    }
    closeList();
    html += '<p>' + fmtInline(esc(value)) + '</p>';
  });
  closeList();
  return html || '<p></p>';
}

function normalizeFAQSearch(value) {
  return String(value || '').toLowerCase().trim().replace(/[^\p{L}\p{N}#]+/gu, ' ');
}

function currentPortalFAQData() {
  return EN_DATA.map(category => ({
    ...category,
    items: category.items.filter(item => !item.activeUntil || Date.now() <= Date.parse(item.activeUntil))
  })).filter(category => category.items.length > 0);
}

function renderFAQCategoryNav(data) {
  const nav = document.getElementById('faq-category-nav');
  if (!nav) return;
  nav.innerHTML = data.map(category => '<button type="button" onclick="goToFAQCategory(\'' + esc(category.id) + '\')">' + esc(category.icon) + ' ' + esc(category.name) + '</button>').join('');
}

function renderFAQ(data) {
  const root = document.getElementById('faq-root');
  const suggestions = document.getElementById('suggestions');
  let html = '';
  data.forEach(category => {
    html += '<section class="category" id="portal-faq-category-' + esc(category.id) + '"><div class="category-header"><span class="icon">' + esc(category.icon) + '</span><h2>' + esc(category.name) + '</h2><span class="count">' + category.items.length + '</span></div>';
    category.items.forEach(item => {
      const question = esc(item.q);
      const aliasIds = (item.aliasIds || []).join(' ');
      const searchText = normalizeFAQSearch([item.q].concat(item.searchAliases || []).join(' '));
      const headerId = 'portal-faq-header-' + item.id;
      const bodyId = 'portal-faq-body-' + item.id;
      html += '<article class="item" id="portal-faq-' + item.id + '" data-id="' + esc(item.id) + '" data-alias-ids="' + esc(aliasIds) + '" data-question="' + question + '" data-search="' + esc(searchText) + '"><button class="item-header" id="' + headerId + '" type="button" aria-expanded="false" aria-controls="' + bodyId + '" onclick="toggleBody(this)"><span class="q-num">' + esc(item.id.slice(1)) + '</span><span class="q-text">' + question + '</span></button><div class="item-body" id="' + bodyId + '" role="region" aria-labelledby="' + headerId + '">' + fmtAnswer(item.a) + '</div></article>';
    });
    html += '</section>';
  });
  root.innerHTML = html;
  suggestions.innerHTML = '';
  suggestions.classList.remove('active');
  renderFAQCategoryNav(data);
  updateFAQResultCount(data.reduce((total, category) => total + category.items.length, 0), false);
}

function toggleBody(button) {
  const body = button.nextElementSibling;
  const opening = !body.classList.contains('open');
  body.classList.toggle('open', opening);
  button.closest('.item').classList.toggle('open', opening);
  button.setAttribute('aria-expanded', String(opening));
}

function switchLang() {
  currentLang = 'en';
  document.documentElement.lang = 'en';
  renderFAQ(currentPortalFAQData());
  const value = document.getElementById('search').value;
  if (value) filterFAQ(value);
}

function highlightFAQQuestion(question, terms) {
  if (!terms.length) return esc(question);
  let html = esc(question);
  terms.filter(term => term.length > 1).forEach(term => {
    const pattern = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    html = html.replace(new RegExp('(' + pattern + ')', 'gi'), '<mark>$1</mark>');
  });
  return html;
}

function filterFAQ(value) {
  const query = normalizeFAQSearch(value);
  const terms = query.split(/\s+/).filter(Boolean);
  let count = 0;
  const matches = [];
  document.querySelectorAll('#faq-root .category').forEach(category => {
    let categoryMatches = 0;
    category.querySelectorAll('.item').forEach(item => {
      const matched = !query || terms.every(term => (item.dataset.search || '').includes(term));
      item.classList.toggle('hidden', !matched);
      item.querySelector('.q-text').innerHTML = highlightFAQQuestion(item.dataset.question || '', matched ? terms : []);
      if (matched) {
        categoryMatches += 1;
        count += 1;
        if (query) {
          const questionText = normalizeFAQSearch(item.dataset.question || '');
          matches.push({ id: item.dataset.id, q: item.dataset.question || '', score: terms.reduce((score, term) => score + (questionText.includes(term) ? 3 : 1), 0) });
        }
      }
    });
    category.classList.toggle('hidden', categoryMatches === 0);
    const badge = category.querySelector('.count');
    if (badge) badge.textContent = categoryMatches;
  });
  const clearButton = document.getElementById('search-clear');
  if (clearButton) clearButton.classList.toggle('show', Boolean(query));
  updateFAQSuggestionsFromMatches(query, matches);
  updateFAQResultCount(count, Boolean(query));
  renderFAQEmptyState(count, Boolean(query));
}

function updateFAQResultCount(count, filtered) {
  const result = document.getElementById('faq-result-count');
  if (result) result.textContent = filtered ? `${count} question${count === 1 ? '' : 's'} found` : `${count} questions`;
}

function renderFAQEmptyState(count, hasQuery) {
  let empty = document.getElementById('empty-state');
  if (count === 0 && hasQuery) {
    if (!empty) {
      empty = document.createElement('div');
      empty.id = 'empty-state';
      empty.className = 'empty-state';
      document.getElementById('faq-root').after(empty);
    }
    empty.innerHTML = '<span class="emoji">🔮</span><p>No matching question. Try another phrase.</p>';
  } else if (empty) {
    empty.remove();
  }
}

function handleFAQSearch(value) {
  filterFAQ(value);
}

function updateFAQSuggestions(value) {
  const query = normalizeFAQSearch(value);
  const terms = query.split(/\s+/).filter(Boolean);
  const matches = [];
  if (query) {
    document.querySelectorAll('#faq-root .item').forEach(item => {
      if (terms.every(term => (item.dataset.search || '').includes(term))) {
        const questionText = normalizeFAQSearch(item.dataset.question || '');
        matches.push({ id: item.dataset.id, q: item.dataset.question || '', score: terms.reduce((score, term) => score + (questionText.includes(term) ? 3 : 1), 0) });
      }
    });
  }
  updateFAQSuggestionsFromMatches(query, matches);
}

function updateFAQSuggestionsFromMatches(query, matches) {
  const box = document.getElementById('suggestions');
  if (!box || !query || matches.length === 0) {
    if (box) {
      box.innerHTML = '';
      box.classList.remove('active');
    }
    return;
  }
  matches.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  box.innerHTML = matches.slice(0, 6).map(item => '<button type="button" class="suggestion-row" data-id="' + esc(item.id) + '" onclick="selectFAQSuggestion(this)"><span class="suggestion-icon">🔎</span><span>' + esc(item.q) + '</span></button>').join('');
  box.classList.add('active');
}

function findPortalFAQItem(id) {
  return Array.from(document.querySelectorAll('#faq-root .item')).find(item => item.dataset.id === id || (item.dataset.aliasIds || '').split(/\s+/).includes(id));
}

function selectFAQSuggestion(button) {
  const item = findPortalFAQItem(button.dataset.id || '');
  if (!item) return;
  const input = document.getElementById('search');
  input.value = item.dataset.question || '';
  filterFAQ(input.value);
  const header = item.querySelector('.item-header');
  const body = item.querySelector('.item-body');
  body.classList.add('open');
  item.classList.add('open');
  header.setAttribute('aria-expanded', 'true');
  document.getElementById('suggestions').classList.remove('active');
  item.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function clearFAQSearch() {
  const input = document.getElementById('search');
  input.value = '';
  filterFAQ('');
  input.focus();
}

function goToFAQCategory(categoryId) {
  clearFAQSearch();
  const category = document.getElementById('portal-faq-category-' + categoryId);
  if (category) category.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

document.addEventListener('click', function(event) {
  const box = document.getElementById('suggestions');
  const searchWrap = document.querySelector('#creator-tab-faq .search-wrap');
  if (box && searchWrap && !searchWrap.contains(event.target) && !box.contains(event.target)) box.classList.remove('active');
});

renderFAQ(currentPortalFAQData());
