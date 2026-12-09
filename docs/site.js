/* Static public catalog, refreshed by release mirroring. */
const releaseBase = 'https://github.com/DeanFeldman/DocSync-Downloads/releases/';

function releaseInfo(release) {
  if (release.draft || release.prerelease || !/^v\d+\.\d+\.\d+$/.test(release.tag_name)) return null;
  const asset = name => release.assets?.find(item => item.name === name && item.state === 'uploaded');
  const original = asset('DocSync-Setup-' + release.tag_name.slice(1) + '.exe');
  const dated = asset('DocSync-Setup-' + release.tag_name + '-' + release.published_at?.slice(0, 10) + '.exe');
  const installer = dated || original;
  const checksum = dated ? asset(dated.name + '.sha256') || asset('SHA256SUMS.txt') : asset('SHA256SUMS.txt');
  if (!installer || !checksum || !Number.isFinite(Date.parse(release.published_at))) return null;
  return { ...release, installer, checksum, updated: original?.updated_at || release.published_at };
}

function sortedReleases(releases) {
  return releases.map(releaseInfo).filter(Boolean).sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at));
}

function releaseDate(value) {
  return new Intl.DateTimeFormat('en-ZA', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Johannesburg' }).format(new Date(value));
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function releaseLink(text, release, filename) {
  const node = element('a', text);
  node.href = filename ? releaseBase + 'download/' + release.tag_name + '/' + encodeURIComponent(filename) : releaseBase + 'tag/' + release.tag_name;
  return node;
}

// Render our notes without executing raw HTML from release metadata.
function inlineText(node, text) {
  const pattern = /\*\*([^*]+)\*\*|\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g;
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    node.append(document.createTextNode(text.slice(cursor, match.index)));
    if (match[1]) node.append(element('strong', match[1]));
    else {
      const link = element('a', match[2]);
      link.href = match[3]; node.append(link);
    }
    cursor = match.index + match[0].length;
  }
  node.append(document.createTextNode(text.slice(cursor)));
}

function releaseNotes(body) {
  const container = element('div', '', 'release-notes');
  let list = null;
  for (const line of (body || 'See the full release notes on GitHub.').split(/\r?\n/)) {
    if (!line.trim() || /^# /.test(line)) { list = null; continue; }
    if (/^- /.test(line)) {
      if (!list) { list = element('ul'); container.append(list); }
      const item = element('li'); inlineText(item, line.slice(2)); list.append(item);
    } else {
      list = null;
      const paragraph = element(/^#{2,6} /.test(line) ? 'h4' : 'p');
      inlineText(paragraph, line.replace(/^#{2,6} /, '')); container.append(paragraph);
    }
  }
  return container;
}

function showReleases(releases) {
  const sorted = sortedReleases(releases);
  if (!sorted.length) return;
  const latest = sorted[0];
  document.querySelectorAll('[data-version]').forEach(node => { node.textContent = latest.tag_name + ' · Stable'; });
  document.querySelectorAll('[data-release-date]').forEach(node => { node.textContent = 'Released ' + releaseDate(latest.published_at) + ' · Updated ' + releaseDate(latest.updated); });
  document.querySelectorAll('[data-download]').forEach(node => { node.href = releaseBase + 'download/' + latest.tag_name + '/' + latest.installer.name; });
  document.querySelectorAll('[data-release]').forEach(node => { node.href = 'releases.html#' + latest.tag_name; });
  document.querySelectorAll('[data-checksum]').forEach(node => { node.href = releaseBase + 'download/' + latest.tag_name + '/' + latest.checksum.name; });
  const history = document.querySelector('[data-release-history]');
  if (!history) return;
  history.replaceChildren();
  for (const [index, release] of sorted.entries()) {
    const card = element('article', '', 'release-history-card'); card.id = release.tag_name;
    const header = element('div', '', 'release-history-header');
    const title = element('div'); title.append(element('h3', 'DocSync ' + release.tag_name));
    title.append(element('p', 'Released ' + releaseDate(release.published_at) + ' · Updated ' + releaseDate(release.updated), 'release-date'));
    header.append(title, element('span', index === 0 ? 'Latest stable' : 'Previous release', 'release-badge'));
    const links = element('div', '', 'release-history-links');
    const download = releaseLink('Download ' + release.tag_name, release, release.installer.name); download.className = 'button primary';
    links.append(download, releaseLink('Checksums', release, release.checksum.name));
    const details = element('details'); details.open = location.hash === '#' + release.tag_name; details.append(element('summary', 'Release notes'), releaseNotes(release.body));
    card.append(header, links, details); history.append(card);
    if (location.hash === '#' + release.tag_name) card.scrollIntoView();
  }
}

async function loadReleases() {
  for (const url of ['releases.json', 'https://api.github.com/repos/DeanFeldman/DocSync-Downloads/releases?per_page=100']) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(5000), cache: 'no-cache' });
      if (!response.ok) continue;
      const releases = await response.json();
      if (!Array.isArray(releases) || !sortedReleases(releases).length) continue;
      showReleases(releases); return;
    } catch { /* Retain working links if neither catalog can be reached. */ }
  }
}

if (typeof document !== 'undefined') void loadReleases();
if (typeof module !== 'undefined') module.exports = { releaseInfo, sortedReleases };
