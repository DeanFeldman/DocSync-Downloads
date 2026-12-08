/* Public release metadata only. Downloads work without JavaScript or the API. */
(async function () {
  try {
    const response = await fetch('https://api.github.com/repos/DeanFeldman/DocSync-Downloads/releases/latest', { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return;
    const release = await response.json();
    if (release.draft || release.prerelease || !/^v\d+\.\d+\.\d+$/.test(release.tag_name)) return;
    const base = 'https://github.com/DeanFeldman/DocSync-Downloads/releases/';
    const asset = name => release.assets?.find(item => item.name === name && item.state === 'uploaded');
    const installer = asset('DocSync-Setup-' + release.tag_name.slice(1) + '.exe');
    const checksums = asset('SHA256SUMS.txt');
    if (!installer || !checksums) return;
    document.querySelectorAll('[data-version]').forEach(node => { node.textContent = release.tag_name + ' · Stable'; });
    document.querySelectorAll('[data-download]').forEach(node => { node.href = base + 'download/' + release.tag_name + '/' + installer.name; });
    document.querySelectorAll('[data-release]').forEach(node => { node.href = base + 'tag/' + release.tag_name; });
    document.querySelectorAll('[data-checksum]').forEach(node => { node.href = base + 'download/' + release.tag_name + '/SHA256SUMS.txt'; });
  } catch { /* Retain stable /latest links if offline or rate limited. */ }
}());
