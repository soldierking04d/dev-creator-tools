'use strict';

// One page at a time. No storage, cookies or third-party scripts.
(() => {
  const fields = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];

  function forwardAttribution(page, root, links) {
    const incoming = new URL(page).searchParams;
    const tags = fields.map(key => [key, incoming.getAll(key).find(value => value.trim())])
      .filter(([, value]) => value);
    if (!tags.length) return;

    const site = new URL(root);
    for (const link of links) {
      const raw = link.getAttribute('href');
      // Hash-only links already retain the query and keep tab navigation in-page.
      if (!raw || raw.startsWith('#') || link.hasAttribute('download')) continue;
      const url = new URL(raw, page);
      const store = url.protocol === 'https:' && url.hostname === 'soldierking8.gumroad.com';
      const internal = url.protocol === site.protocol && url.host === site.host &&
        url.pathname.startsWith(site.pathname) && /(?:\/|\.html)$/.test(url.pathname);
      if (!store && !internal) continue;
      for (const [key, value] of tags) url.searchParams.set(key, value);
      link.href = url.href;
    }
  }

  if (typeof module !== 'undefined') module.exports = forwardAttribution;
  if (typeof document !== 'undefined') {
    const root = new URL('.', document.currentScript.src);
    forwardAttribution(location.href, root, document.querySelectorAll('a[href]'));
  }
})();
