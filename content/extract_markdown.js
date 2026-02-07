(() => {
  const DEFAULT_HEADING = '(untitled)';
  const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;

  function approxBytes(str) {
    return new TextEncoder().encode(str).length;
  }

  function truncateToBytes(str, maxBytes) {
    if (approxBytes(str) <= maxBytes) return { content: str, truncated: false };

    // Binary search to find max prefix that fits in bytes.
    let lo = 0;
    let hi = str.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      const slice = str.slice(0, mid);
      if (approxBytes(slice) <= maxBytes) lo = mid;
      else hi = mid - 1;
    }

    return { content: str.slice(0, lo), truncated: true };
  }

  function normalizeWhitespace(str) {
    return String(str || '').replace(/\s+/g, ' ').trim();
  }

  function isProbablyUnwantedHref(href) {
    if (!href) return true;
    const h = String(href).trim();
    if (h.startsWith('#')) return true;
    if (h.startsWith('javascript:')) return true;
    return false;
  }

  function absolutizeUrlMaybe(urlLike, baseUrl) {
    try {
      if (!urlLike) return urlLike;
      const u = String(urlLike).trim();

      // Leave these alone.
      if (u.startsWith('data:')) return u;
      if (u.startsWith('mailto:')) return u;
      if (u.startsWith('tel:')) return u;

      return new URL(u, baseUrl).href;
    } catch {
      return urlLike;
    }
  }

  function absolutizeLinksAndImages(container, baseUrl) {
    container.querySelectorAll('a[href]').forEach((a) => {
      const href = a.getAttribute('href');
      if (isProbablyUnwantedHref(href)) return;
      a.setAttribute('href', absolutizeUrlMaybe(href, baseUrl));
    });

    container.querySelectorAll('img[src]').forEach((img) => {
      const src = img.getAttribute('src');
      img.setAttribute('src', absolutizeUrlMaybe(src, baseUrl));
    });

    // Handle srcset roughly by absolutizing each URL part.
    container.querySelectorAll('img[srcset], source[srcset]').forEach((el) => {
      const srcset = el.getAttribute('srcset');
      if (!srcset) return;

      const parts = srcset
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
        .map((entry) => {
          const [u, descriptor] = entry.split(/\s+/, 2);
          const abs = absolutizeUrlMaybe(u, baseUrl);
          return descriptor ? `${abs} ${descriptor}` : abs;
        });

      el.setAttribute('srcset', parts.join(', '));
    });
  }

  function htmlToMarkdown(html) {
    // If Turndown isn't present, fall back to text.
    if (typeof TurndownService !== 'function') {
      const tmp = document.createElement('div');
      tmp.innerHTML = html;
      return tmp.innerText || '';
    }

    const turndownService = new TurndownService({
      headingStyle: 'atx',
      codeBlockStyle: 'fenced',
      bulletListMarker: '-',
      emDelimiter: '_'
    });

    // GFM extras when available.
    if (typeof turndownPluginGfm !== 'undefined') {
      turndownService.use(turndownPluginGfm.gfm);
      turndownService.use(turndownPluginGfm.tables);
      turndownService.use(turndownPluginGfm.strikethrough);
    }

    // Keep pre/code blocks readable.
    turndownService.addRule('fencedCodeBlocks', {
      filter: (node) => {
        return (
          node.nodeName === 'PRE' &&
          node.firstChild &&
          node.firstChild.nodeName === 'CODE'
        );
      },
      replacement: (content, node) => {
        const codeNode = node.firstChild;
        const className = codeNode.getAttribute('class') || '';
        const m = className.match(/language-([a-z0-9_+-]+)/i);
        const lang = m ? m[1] : '';
        const code = codeNode.textContent || '';
        return `\n\n\u0060\u0060\u0060${lang}\n${code.replace(/\n+$/g, '')}\n\u0060\u0060\u0060\n\n`;
      }
    });

    return turndownService.turndown(html);
  }

  window.__pageToGistExtractMarkdown = (maxBytes) => {
    const url = location.href;
    const now = new Date().toISOString();

    const docTitle = normalizeWhitespace(document.title) || DEFAULT_HEADING;

    let usedReadability = false;
    let title = docTitle;
    let contentHtml = '';

    try {
      if (typeof Readability === 'function') {
        const clone = document.cloneNode(true);
        const reader = new Readability(clone);
        const article = reader.parse();

        if (article?.content) {
          usedReadability = true;
          title = normalizeWhitespace(article.title) || docTitle;
          contentHtml = article.content;
        }
      }
    } catch {
      // Readability can blow up on weird pages. We'll fall back.
    }

    if (!contentHtml) {
      // Fallback: best-effort.
      // Using innerText keeps size down and skips script/style garbage.
      const text = (document.body && document.body.innerText) || '';
      contentHtml = `<pre>${text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</pre>`;
    }

    const container = document.createElement('div');
    container.innerHTML = contentHtml;
    container.querySelectorAll('script, style, noscript').forEach((n) => n.remove());

    absolutizeLinksAndImages(container, url);

    const mdBody = htmlToMarkdown(container.innerHTML);

    const header = [
      `# ${title}`,
      '',
      `Source: ${url}`,
      `Captured: ${now}`,
      usedReadability ? 'Extraction: Readability' : 'Extraction: fallback',
      '',
      '---',
      ''
    ].join('\n');

    const full = `${header}${mdBody.trim()}\n`;
    const { content, truncated } = truncateToBytes(
      full,
      Number.isFinite(Number(maxBytes)) ? Number(maxBytes) : DEFAULT_MAX_BYTES
    );

    return {
      title,
      url,
      markdown: content,
      truncated,
      usedReadability
    };
  };
})();
