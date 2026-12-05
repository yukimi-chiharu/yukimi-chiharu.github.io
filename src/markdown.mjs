import MarkdownIt from 'markdown-it';
import footnote from 'markdown-it-footnote';
import mathPlugin from './math-plugin.mjs';
import katex from 'katex';
import { createHighlighter } from 'shiki';
import { load } from 'cheerio';

export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const urlPath = p => p.split('/').map(encodeURIComponent).join('/');
export const assetUrl = (base, p) => `${base}${p.startsWith('/') ? p : `/${p}`}`;

// Typora stores pasted images next to the source Markdown, e.g. ./note.assets/image.png.
function typoraAsset(src, filename) {
  if (!src || !filename.endsWith('.md') || /^(?:[a-z][a-z\d+.-]*:|\/)/i.test(src)) return null;
  const [path] = src.split(/[?#]/, 1);
  let decoded;
  try {
    // Older Typora versions may escape Unicode using %uXXXX; markdown-it escapes its percent signs.
    decoded = decodeURIComponent(path.replace(/%(?:25)?u([\da-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16))));
  } catch { return null; }
  const source = decoded.replace(/^\.\//, '');
  const folder = `${filename.slice(0, -3)}.assets`;
  if (!source.startsWith(`${folder}/`)) return null;
  const segments = source.split('/');
  if (segments.some(part => !part || part === '.' || part === '..' || /[\\\u0000]/.test(part)) || !/\.(?:png|jpe?g|gif|webp|svg|avif|bmp|ico|apng)$/i.test(source)) {
    throw new Error(`${filename} 的图片路径无效：${src}`);
  }
  return { source, route: `/images/posts/${source}` };
}

export async function createMarkdown(base = '') {
  const highlighter = await createHighlighter({ themes: ['github-light', 'github-dark'], langs: ['cpp', 'c', 'python', 'javascript', 'typescript', 'bash', 'json', 'yaml', 'markdown', 'latex', 'html', 'css', 'java', 'rust'] });
  const errors = [];
  let source = '';
  const engine = {
    renderToString(tex, options) {
      try {
        // 旧 Hexo 文章在公式内部用 \(、\[ 表示普通括号。
        tex = tex.replace(/\\([()[\]])/g, '$1');
        return katex.renderToString(tex, { ...options, throwOnError: true, strict: 'ignore', trust: false, macros: { '\\bmod': '\\operatorname{mod}', '\\var': '\\operatorname{var}' } });
      } catch (e) {
        errors.push({ file: source, formula: tex, error: e.message });
        return `<span class="math-error" title="${escapeHtml(e.message)}">${escapeHtml(tex)}</span>`;
      }
    },
  };
  const md = new MarkdownIt({ html: true, linkify: true, typographer: false })
    .use(footnote)
    .use(mathPlugin, engine);
  // Typora can write an unescaped space inside its relative image link. Let the
  // standard parser try first; the fallback applies only to this article's assets.
  md.inline.ruler.after('image', 'typora_spaced_image', (state, silent) => {
    const start = state.pos;
    if (!state.src.startsWith('![', start)) return false;
    const labelEnd = state.md.helpers.parseLinkLabel(state, start + 1, false);
    if (labelEnd < 0 || state.src[labelEnd + 1] !== '(') return false;
    const pathStart = labelEnd + 2;
    let end = pathStart, depth = 1;
    for (; end < state.posMax && state.src[end] !== '\n'; end++) {
      if (state.src[end] === '(') depth++;
      if (state.src[end] === ')' && --depth === 0) break;
    }
    if (depth || end >= state.posMax) return false;
    const candidate = state.src.slice(pathStart, end).trim();
    if (!/[ \t]/.test(candidate)) return false;
    const href = state.md.normalizeLink(candidate);
    if (!typoraAsset(href, source)) return false;
    if (!silent) {
      const content = state.src.slice(start + 2, labelEnd);
      const children = [];
      state.md.inline.parse(content, state.md, state.env, children);
      const token = state.push('image', 'img', 0);
      token.attrs = [['src', href], ['alt', '']];
      token.children = children;
      token.content = content;
    }
    state.pos = end + 1;
    return true;
  });
  md.renderer.rules.fence = (tokens, i) => {
    const token = tokens[i];
    const lang = token.info.trim().split(/\s+/)[0] || 'text';
    const aliases = { cplusplus: 'cpp', 'c++': 'cpp', py: 'python', sh: 'bash' };
    const resolved = aliases[lang] || lang;
    const html = highlighter.getLoadedLanguages().includes(resolved)
      ? highlighter.codeToHtml(token.content, { lang: resolved, themes: { light: 'github-light', dark: 'github-dark' } })
      : `<pre><code>${escapeHtml(token.content)}</code></pre>`;
    return `<figure class="code-block"><figcaption><span>${escapeHtml(lang)}</span><button type="button" class="copy-code" aria-label="复制代码">复制</button></figcaption>${html}</figure>`;
  };
  const defaultImage = md.renderer.rules.image;
  md.renderer.rules.image = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    token.attrSet('loading', 'lazy');
    token.attrSet('decoding', 'async');
    return defaultImage(tokens, idx, options, env, self);
  };
  function render(text, filename = '', { allowLocalAssets = false } = {}) {
    source = filename;
    // 仅兼容旧 Hexo 提示框，不触碰代码块里的同名文本。
    const pieces = text.split(/(^```[^\n]*\n[\s\S]*?^```\s*$|^~~~[^\n]*\n[\s\S]*?^~~~\s*$)/m);
    text = pieces.map((piece, i) => i % 2 ? piece : piece.replace(/\{%\s*notel\s+\w+\s+(.+?)\s*%\}([\s\S]*?)\{%\s*endnotel\s*%\}/g, (_, title, body) => `\n> **${title}**\n>\n${body.trim().split('\n').map(l => `> ${l}`).join('\n')}\n`)).join('');
    const $ = load(md.render(text), null, false);
    const assets = new Map();
    $('img[src]').each((_, el) => {
      let src = $(el).attr('src');
      const asset = typoraAsset(src, filename);
      if (asset) {
        if (!allowLocalAssets) throw new Error(`${filename} 的本地图片仍保留在私密或非公开目录，不能作为公开网站资源发布。`);
        assets.set(asset.source, asset);
        src = urlPath(asset.route);
      } else if (src.startsWith('images/')) src = '/' + src;
      if (src.startsWith('/') && !src.startsWith('//') && base && !src.startsWith(`${base}/`)) src = base + src;
      $(el).attr('src', src);
    });
    const seen = new Map();
    const headings = [];
    $('h1,h2,h3,h4,h5,h6').each((_, el) => {
      const label = $(el).text().trim();
      const key = label.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s+/g, '-') || 'section';
      const n = seen.get(key) || 0;
      seen.set(key, n + 1);
      const id = n ? `${key}-${n}` : key;
      $(el).attr('id', id);
      $(el).append(`<a class="heading-anchor" href="#${encodeURIComponent(id)}" aria-label="链接到此节">§</a>`);
      if (Number(el.tagName.slice(1)) <= 3) headings.push({ title: label, id, level: Number(el.tagName.slice(1)) });
    });
    // 标准 Markdown 脚注在桌面端成为 Tufte 旁注，窄屏点击引用可展开。
    $('.footnote-item').each((_, el) => {
      const id = $(el).attr('id');
      const refs = $(`.footnote-ref a[href="#${id}"]`);
      const note = $(el).clone();
      note.find('.footnote-backref').remove();
      const html = note.html().replace(/<p>/g, '<span>').replace(/<\/p>/g, '</span>');
      refs.each((i, ref) => {
        const marginId = `${id}-margin-${i}`;
        $(ref).attr('href', `#${marginId}`).attr('aria-controls', marginId).attr('aria-expanded', 'false');
        $(ref).parent().after(`<span class="sidenote" id="${marginId}"><span class="sidenote-number">${escapeHtml($(ref).text())}</span> ${html}</span>`);
      });
    });
    $('.footnotes,.footnotes-sep').remove();
    $('table').each((_, el) => $(el).wrap('<div class="table-scroll"></div>'));
    $('a[href]').each((_, el) => {
      const href = $(el).attr('href');
      if (href.startsWith('/') && !href.startsWith('//') && base && !href.startsWith(`${base}/`)) $(el).attr('href', base + href);
      if (/^https?:/.test(href)) $(el).attr('rel', 'noopener noreferrer');
    });
    $('object[data]').each((_, el) => {
      const data = $(el).attr('data');
      if (data.startsWith('/') && !data.startsWith('//') && base && !data.startsWith(`${base}/`)) $(el).attr('data', base + data);
    });
    const summaryNode = $('p').filter((_, el) => !$(el).closest('.code-block,.sidenote').length && $(el).text().trim()).first().clone();
    summaryNode.find('.sidenote,.footnote-ref,.katex-display').remove();
    summaryNode.find('.katex').each((_, el) => $(el).replaceWith($(el).find('.katex-html').text()));
    const summary = summaryNode.text().replace(/\s+/g, ' ').trim().slice(0, 130);
    const plain = $.root().clone();
    plain.find('.katex').each((_, el) => $(el).replaceWith($(el).find('annotation').text()));
    plain.find('.katex-html,.sidenote,.copy-code,.heading-anchor').remove();
    const plainText = plain.text().replace(/\s+/g, ' ').trim();
    return { html: $.html(), headings, plainText, summary, assets: [...assets.values()] };
  }
  return { render, errors, dispose: () => highlighter.dispose() };
}
