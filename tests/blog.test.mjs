import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';
import { load } from 'cheerio';
import { webcrypto } from 'node:crypto';
import { createMarkdown } from '../src/markdown.mjs';
import { encrypt, decrypt } from '../src/crypto.mjs';
import { base } from '../src/templates.mjs';

test('LaTeX 支持常见与旧站语法，代码保持原样，旁注与重复标题可跳转', async () => {
  const md = await createMarkdown('/notes');
  try {
    const code = 'const char* s = "$x$";\nif (a < b) return 0;\n';
    const sample = '# 同名\n\n# 同名\n\n行内 $x^2$ 与 $ >$、$s_{i - 1} $，以及 \\(a+b\\)。\n\n$$\n\\begin{aligned}a&=b+c\\\\d&=e\\end{aligned}\n$$\n\n> $$\\sum_{i=1}^n i$$\n\n```cpp\n' + code + '```\n\n![本地图](images/example.png)\n\n有注释[^1]。\n\n[^1]: 旁注里也有 $a+b$。\n';
    const rendered = md.render(sample, 'fixture.md');
    const $ = load(rendered.html);
    assert.deepEqual(md.errors, []);
    assert.ok($('.katex').length >= 7);
    assert.equal($('pre code').text(), code);
    assert.equal($('img').attr('src'), '/notes/images/example.png');
    assert.deepEqual(rendered.headings.map(h => h.id), ['同名', '同名-1']);
    assert.equal($('.sidenote').length, 1);
    assert.equal($('.footnotes').length, 0);
    assert.ok(rendered.html.includes('fn1-margin-0'));
  } finally { md.dispose(); }
});

test('PDF 预览保留 HTML，附件和回退链接适配部署子目录', async () => {
  const md = await createMarkdown('/notes');
  try {
    const sample = `<div class="pdf-preview">
<object
  data="/slides/example.pdf"
  type="application/pdf"
>
  <p><a href="/slides/example.pdf">打开 PDF</a></p>
</object>
</div>

<object data="/notes/slides/example.pdf"></object>

<object data="https://example.com/slides/example.pdf"></object>`;
    const $ = load(md.render(sample, 'slides.md').html);
    assert.equal($('.pdf-preview object[type="application/pdf"]').length, 1);
    assert.deepEqual($('object').map((_, el) => $(el).attr('data')).get(), [
      '/notes/slides/example.pdf', '/notes/slides/example.pdf', 'https://example.com/slides/example.pdf',
    ]);
    assert.equal($('.pdf-preview a').attr('href'), '/notes/slides/example.pdf');
  } finally { md.dispose(); }
});

test('Typora 粘贴图片的相对路径、中文和空格可发布；私密图片不会被公开复制', async () => {
  const md = await createMarkdown('/notes');
  try {
    const filename = '晴音 Harune.md';
    const text = `![普通路径](./晴音 Harune.assets/截图 1.png)\n\n![转义路径](%E6%99%B4%E9%9F%B3%20Harune.assets/%E6%88%AA%E5%9B%BE%201.png)\n\n![旧转义](%u6674%u97F3%20Harune.assets/%u622A%u56FE%201.png)\n\n<img src="./晴音 Harune.assets/截图 2.png" style="zoom:50%">\n\n![远程](https://example.com/image.jpg)\n\n![原图](/images/example.png)\n\n\`![代码](./晴音 Harune.assets/不公开.png)\``;
    const rendered = md.render(text, filename, { allowLocalAssets: true });
    const $ = load(rendered.html);
    assert.deepEqual(rendered.assets.map(asset => asset.source), ['晴音 Harune.assets/截图 1.png', '晴音 Harune.assets/截图 2.png']);
    assert.deepEqual($('img').map((_, el) => decodeURIComponent($(el).attr('src'))).get(), [
      '/notes/images/posts/晴音 Harune.assets/截图 1.png',
      '/notes/images/posts/晴音 Harune.assets/截图 1.png',
      '/notes/images/posts/晴音 Harune.assets/截图 1.png',
      '/notes/images/posts/晴音 Harune.assets/截图 2.png',
      'https://example.com/image.jpg', '/notes/images/example.png',
    ]);
    assert.equal($('img').eq(3).attr('style'), 'zoom:50%');
    assert.throws(() => md.render(text, filename), /不能作为公开网站资源发布/);
    assert.throws(() => md.render('![坏路径](./%E6%99%B4%E9%9F%B3%20Harune.assets/../secret.png)', filename, { allowLocalAssets: true }), /图片路径无效/);
  } finally { md.dispose(); }
});

test('密码文章使用真实加密，Web Crypto 可以解密，错误密码不能读取', async () => {
  const payload = { html: '<p>仅能凭密码解密的正文。</p>' }, password = 'a-test-password';
  const bundle = encrypt(payload, password);
  assert.deepEqual(decrypt(bundle, password), payload);
  assert.throws(() => decrypt(bundle, 'wrong-password'));
  assert.ok(!JSON.stringify(bundle).includes(payload.html));
  const material = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await webcrypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: Buffer.from(bundle.salt, 'base64'), iterations: bundle.iterations }, material, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const plain = await webcrypto.subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(bundle.iv, 'base64') }, key, Buffer.from(bundle.ciphertext, 'base64'));
  assert.deepEqual(JSON.parse(new TextDecoder().decode(plain)), payload);
});

test('所有生成页面的本地链接、图片和资源存在，公式没有渲染错误', async () => {
  const files = (await fs.readdir('dist', { recursive: true })).filter(f => f.endsWith('.html'));
  assert.ok(files.length > 0);
  const failures = [];
  for (const file of files) {
    const $ = load(await fs.readFile(path.join('dist', file), 'utf8'));
    assert.equal($('.math-error').length, 0, `${file} 有公式错误`);
    assert.ok($('title').text());
    assert.equal($('html').attr('lang'), 'zh-CN');
    for (const el of $('[href],[src],object[data]').toArray()) {
      const value = $(el).attr('href') || $(el).attr('src') || $(el).attr('data');
      if (!value.startsWith('/') || value.startsWith('//')) continue;
      const route = decodeURIComponent(value.split(/[?#]/)[0]).slice(base.length);
      if (!route) continue;
      let destination = path.join('dist', route);
      try { if ((await fs.stat(destination)).isDirectory()) destination = path.join(destination, 'index.html'); await fs.access(destination); }
      catch { failures.push(`${file} → ${value}`); }
    }
  }
  assert.deepEqual(failures, []);
});

test('正式文章全部构建；草稿和加密正文未进入公开索引或 RSS', async () => {
  const index = JSON.parse(await fs.readFile('dist/search-index.json', 'utf8'));
  const published = [];
  for (const file of (await fs.readdir('content/posts')).filter(f => f.endsWith('.md'))) {
    const { data } = matter(await fs.readFile(`content/posts/${file}`, 'utf8'));
    if (!data.draft) published.push(data.title);
  }
  const encrypted = [];
  for (const file of (await fs.readdir('content/encrypted').catch(() => [])).filter(f => f.endsWith('.json'))) {
    encrypted.push(JSON.parse(await fs.readFile(`content/encrypted/${file}`, 'utf8')));
  }
  assert.equal(index.length, published.length + new Set(encrypted.map(p => p.path)).size);
  assert.equal(index.filter(p => p.protected).length, new Set(encrypted.map(p => p.path)).size);
  for (const title of published) assert.ok(index.some(p => p.title === title && !p.protected));
  const feed = await fs.readFile('dist/feed.xml', 'utf8');
  const sitemap = await fs.readFile('dist/sitemap.xml', 'utf8');
  for (const post of index.filter(p => p.protected)) {
    assert.equal(post.text, '');
    assert.ok(!feed.includes(post.title + '</title>'));
    assert.ok(!sitemap.includes(post.url + '</loc>'));
    const file = path.join('dist', decodeURIComponent(post.url).slice(base.length), 'index.html');
    const $ = load(await fs.readFile(file, 'utf8'));
    assert.equal($('.prose').length, 0);
    assert.ok($('#encrypted-post').text());
    assert.equal($('#unlock-form').length, 1);
    assert.equal($('meta[name=robots]').attr('content'), 'noindex, nofollow');
  }
  const rawIndex = JSON.stringify(index);
  for (const file of await fs.readdir('content/private').catch(() => [])) {
    if (!file.endsWith('.md')) continue;
    let raw;
    try { raw = await fs.readFile(`content/private/${file}`, 'utf8'); } catch { continue; }
    const { data } = matter(raw);
    assert.ok(!rawIndex.includes(String(data.password)));
    assert.ok(!feed.includes(String(data.password)));
    const bundle = JSON.parse(await fs.readFile(`content/encrypted/${file.replace(/\.md$/, '.json')}`, 'utf8'));
    assert.ok(decrypt(bundle.encrypted, data.password).html.includes('prose'));
  }
});
