// All links work as ordinary, same-origin PDF downloads until the VPS responds.
(() => {
  'use strict';
  const links = [...document.querySelectorAll('a[download]')];
  if (!links.length) return;
  const direct = /\/download\/(?:index\.html)?$/.test(location.pathname);
  if (location.hostname !== 'ginzburg.media' || !window.fetch || !window.AbortController) {
    if (direct) location.replace(links[0].href);
    return;
  }

  const origin = 'https://origin.ginzburg.media';
  const short = location.pathname.match(/^\/(ig|tg|vk)(?:\/|$)/)?.[1];
  const tags = new URLSearchParams();
  const query = new URLSearchParams(location.search);
  for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content']) {
    const value = (query.get(key) || '').normalize('NFC');
    if (/^[\p{L}\d][\p{L}\d._-]{0,63}$/u.test(value)) tags.set(key, value);
  }
  if (!tags.has('utm_source')) {
    const host = document.referrer ? new URL(document.referrer).hostname : '';
    const sources = {
      'google.com':'google', 'google.ru':'google', 'ya.ru':'yandex', 'yandex.ru':'yandex',
      'yandex.com':'yandex', 'bing.com':'bing', 'duckduckgo.com':'duckduckgo',
      't.me':'telegram', 'telegram.org':'telegram',
      'telegram.me':'telegram', 'vk.com':'vk', 'vk.ru':'vk', 'vk.me':'vk',
      'tiktok.com':'tiktok', 'youtube.com':'youtube', 'youtu.be':'youtube',
      'facebook.com':'facebook', 'threads.com':'threads', 'threads.net':'threads',
      'ok.ru':'ok', 'dzen.ru':'dzen', 'pinterest.com':'pinterest'
    };
    const found = Object.keys(sources).find(domain => host === domain || host.endsWith('.' + domain));
    if (short || found) tags.set('utm_source', short || sources[found]);
  }
  const options = { cache:'no-store', credentials:'omit', referrerPolicy:'no-referrer', redirect:'error' };

  function buttonPosition(link) {
    if (direct) return 'direct';
    if (link.closest('dialog')) return 'preview';
    if (link.closest('.masthead')) return 'top';
    if (link.closest('.hero')) return 'hero';
    if (link.closest('.closing')) return 'closing';
    return 'unknown';
  }

  async function getFile(link) {
    const controller = new AbortController();
    let timer = setTimeout(() => controller.abort(), 2000);
    try {
      const params = new URLSearchParams(tags);
      params.set('ng_button', buttonPosition(link));
      const response = await fetch(origin + '/download?' + params, { ...options, signal:controller.signal });
      if (response.status !== 200 || !/^application\/pdf\b/i.test(response.headers.get('content-type'))) {
        throw new Error('Invalid PDF response');
      }
      clearTimeout(timer);
      timer = setTimeout(() => controller.abort(), 5000);
      const file = await response.blob();
      const size = Number(response.headers.get('content-length'));
      if (!file.size || (size && file.size !== size) || await file.slice(0, 5).text() !== '%PDF-' ||
          !(await file.slice(-1024).text()).includes('%%EOF')) throw new Error('Incomplete PDF');
      return URL.createObjectURL(file);
    } finally {
      clearTimeout(timer);
      controller.abort();
    }
  }

  let busy = false;
  async function download(link) {
    if (busy) return;
    busy = true;
    link.setAttribute('aria-busy', 'true');
    const address = await getFile(link).catch(() => null);
    try {
      const anchor = document.createElement('a');
      anchor.href = address || link.href;
      anchor.download = link.download;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
    } finally {
      link.removeAttribute('aria-busy');
      busy = false;
      if (address) setTimeout(() => URL.revokeObjectURL(address), 60000);
    }
  }

  if (direct) {
    download(links[0]);
    return;
  }

  function dailyOpening() {
    try {
      const today = new Intl.DateTimeFormat('sv-SE', { timeZone:'Europe/Moscow' }).format();
      const key = 'ng-guide-day';
      if (localStorage.getItem(key) === today) return 'repeat';
      localStorage.setItem(key, today);
      return 'first';
    } catch {
      // Private browsing and disabled storage must not block opening the guide.
      return 'unknown';
    }
  }

  async function visit() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    try {
      const params = new URLSearchParams(tags);
      params.set('ng_day', dailyOpening());
      const nav = window.performance?.getEntriesByType?.('navigation')?.[0]?.type;
      if (nav === 'navigate') params.set('ng_nav', 'open');
      if (nav === 'back_forward' || nav === 'reload') params.set('ng_nav', nav);
      const response = await fetch(origin + '/' + (short || '') + '?' + params, { ...options, signal:controller.signal });
      if (response.status !== 200 || !response.headers.get('content-type')?.startsWith('text/html')) return;
      await response.text();
      for (const link of links) {
        link.addEventListener('click', event => {
          if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;
          event.preventDefault();
          download(link);
        });
      }
    } finally {
      clearTimeout(timer);
    }
  }
  // An unreachable origin must never delay the first paint or disable a download.
  visit().catch(() => {});
})();
