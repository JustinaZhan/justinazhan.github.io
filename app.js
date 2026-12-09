'use strict';

const find = selector => document.querySelector(selector);
const publicationList = find('#publication-list');
const yearFilters = find('#year-filters');
const search = find('#publication-search');
const firstAuthor = find('#first-author-only');
const citationDialog = find('#citation-dialog');
const citationText = find('#citation-text');
const copyStatus = find('#copy-status');
const sidebar = find('#sidebar');
const menuToggle = find('#menu-toggle');
const scrim = find('#scrim');
const narrowViewport = window.matchMedia('(max-width: 760px)');
const navLinks = [...document.querySelectorAll('.section-nav a')];

let selectedYear = 'all';
let currentCitation;

function escapeHtml(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value).replace(/[&<>"']/g, character => entities[character]);
}

function formatBibtex(paper) {
  const authors = paper.authors.map(author => {
    const name = author.replace(/\*$/, '');
    if (name === 'José Carlos R. Alcantud') return 'R. Alcantud, José Carlos';
    const parts = name.split(' ');
    return parts.pop() + ', ' + parts.join(' ');
  }).join(' and ');

  const fields = [
    ['title', paper.title],
    ['author', authors],
    ['journal', paper.journal],
    ['year', paper.year],
    ['volume', paper.volume],
    ['number', paper.number],
    ['pages', paper.pages.replace(/–/g, '--')],
    ['doi', paper.doi],
    ['url', 'https://doi.org/' + paper.doi]
  ].filter(([, value]) => value).map(([key, value]) => '  ' + key + ' = {' + value + '}');

  return '@article{' + paper.id + ',\n' + fields.join(',\n') + '\n}';
}

function downloadBibtex(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/x-bibtex;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function publicationMarkup(paper) {
  const doiUrl = 'https://doi.org/' + escapeHtml(paper.doi);
  const title = escapeHtml(paper.title);
  const authors = paper.authors.map(author =>
    author === 'Jiaxin Zhan' ? '<strong>Jiaxin Zhan</strong>' : escapeHtml(author)
  ).join(', ');
  const volume = escapeHtml(paper.volume) + (paper.number ? '(' + escapeHtml(paper.number) + ')' : '');
  const codeLink = paper.code
    ? '<a href="' + escapeHtml(paper.code) + '" target="_blank" rel="noopener noreferrer">Code</a>'
    : '';

  return `
    <li class="publication">
      <p>${authors}. <a class="paper-title" href="${doiUrl}" target="_blank" rel="noopener noreferrer">${title}</a>.
        <cite>${escapeHtml(paper.journal)}</cite>, ${volume}, ${escapeHtml(paper.pages)} (${paper.year}).
        <span class="pub-links">
          <a href="${doiUrl}" aria-label="DOI: ${title}" target="_blank" rel="noopener noreferrer">DOI</a>
          <button type="button" class="text-button bibtex-button" data-id="${escapeHtml(paper.id)}" aria-label="BibTeX: ${title}">BibTeX</button>
          ${codeLink}
        </span>
      </p>
    </li>`;
}

function renderPublications() {
  const query = search.value.trim().toLowerCase();
  const matching = PUBLICATIONS.filter(paper => {
    const fields = [paper.title, ...paper.authors, paper.journal, paper.year, paper.doi];
    return (selectedYear === 'all' || String(paper.year) === selectedYear)
      && (!firstAuthor.checked || paper.first)
      && fields.join(' ').toLowerCase().includes(query);
  });
  find('#result-count').textContent = matching.length + (matching.length === 1 ? ' publication found' : ' publications found');
  find('#empty-state').hidden = matching.length > 0;

  const years = [...new Set(matching.map(paper => paper.year))].sort((a, b) => b - a);
  publicationList.innerHTML = years.map(year => {
    const papers = matching.filter(paper => paper.year === year);
    return '<h3 class="pub-year">' + year + '</h3><ul class="paper-list">' + papers.map(publicationMarkup).join('') + '</ul>';
  }).join('');
}

function selectYear(year) {
  selectedYear = year;
  for (const button of yearFilters.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.year === year));
  }
  renderPublications();
}

const years = [...new Set(PUBLICATIONS.map(paper => paper.year))].sort((a, b) => b - a);
for (const year of ['all', ...years]) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'filter';
  button.dataset.year = year;
  button.textContent = year === 'all' ? 'All years' : year;
  button.addEventListener('click', () => selectYear(String(year)));
  yearFilters.append(button);
}

search.addEventListener('input', renderPublications);
firstAuthor.addEventListener('change', renderPublications);
find('#reset-filters').addEventListener('click', () => {
  search.value = '';
  firstAuthor.checked = false;
  selectYear('all');
  search.focus();
});

publicationList.addEventListener('click', event => {
  const button = event.target.closest('.bibtex-button');
  if (!button) return;
  currentCitation = PUBLICATIONS.find(paper => paper.id === button.dataset.id);
  find('#citation-paper-title').textContent = currentCitation.title;
  citationText.value = formatBibtex(currentCitation);
  copyStatus.textContent = '';
  citationDialog.showModal();
});

find('#copy-citation').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(citationText.value);
    copyStatus.textContent = 'Copied';
  } catch {
    citationText.focus();
    citationText.select();
    copyStatus.textContent = 'Press Ctrl/Cmd+C to copy';
  }
});
find('#download-citation').addEventListener('click', () => {
  if (currentCitation) downloadBibtex(citationText.value, currentCitation.id + '.bib');
});
find('#export-all').addEventListener('click', () => {
  downloadBibtex(PUBLICATIONS.map(formatBibtex).join('\n\n') + '\n', 'jiaxin-zhan-publications.bib');
});

function setMenu(open) {
  sidebar.classList.toggle('open', open);
  scrim.hidden = !open;
  menuToggle.setAttribute('aria-expanded', String(open));
  menuToggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  document.body.classList.toggle('menu-open', open);
}

function updateNavigation() {
  const hash = location.hash || '#about';
  for (const link of navLinks) {
    const active = link.hash === hash || (hash === '#research' && link.hash === '#about');
    if (active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}

menuToggle.addEventListener('click', () => setMenu(!sidebar.classList.contains('open')));
scrim.addEventListener('click', () => {
  setMenu(false);
  menuToggle.focus();
});
for (const link of sidebar.querySelectorAll('a')) {
  link.addEventListener('click', () => {
    if (!narrowViewport.matches) return;
    setMenu(false);
    if (link.hash) find(link.hash)?.focus({ preventScroll: true });
  });
}
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && sidebar.classList.contains('open')) {
    setMenu(false);
    menuToggle.focus();
  }
});
narrowViewport.addEventListener('change', event => {
  if (!event.matches) setMenu(false);
});
window.addEventListener('hashchange', updateNavigation);

updateNavigation();
selectYear('all');
