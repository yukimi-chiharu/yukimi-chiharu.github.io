# Rainbow-Automaton’s Blog

一个可直接部署的 Markdown + LaTeX 静态博客。延续 Tufted 的纸张底色、衬线字体、正文与旁注双栏排版，支持深浅色主题、目录、代码高亮与复制、归档、标签、分类、全文搜索、RSS 和打印。

字体与正文排版直接沿用目标主题：原版 Tufte CSS 1.8.0、Tufted 原始样式和 ET Book 字体均已本地打包。正文为 19.6px / 30.8px，采用两端对齐；二、三级标题分别为 32.2px、28px，并使用原主题的粗体。中文显式使用在 macOS 实测与原主题一致的 Songti SC，字体平滑采用原模板的默认方式。具体来源与校验见 `docs/typography.md`。

首页保留纸张背景与左右分栏：左侧放日文标题和副文案，右侧放带留白边框的图片，下面接文章列表。换图时将新图片放入 `public/images/home/`，修改 `site.config.mjs` 的 `homeIntro.image` 即可；比例、裁剪方式、焦点和图片说明也可配置。具体步骤见 `docs/homepage.md`。

首页支持随机网易云歌词短句：`npm run lyrics:sync -- 歌单ID` 同步公开歌单，私密歌单可通过本地歌曲 ID 列表同步。每次打开首页在本地缓存中随机显示，附歌名、歌手和原曲链接。详情见 `docs/homepage.md`。

## 本地使用

需要 Node.js 22 或更新版本。

```sh
npm ci
npm run dev
```

打开 http://localhost:4321 。保存文章后自动重新构建并刷新。

```sh
npm run new -- "新文章标题"
npm run new -- "待完成的文章" --draft
npm run check     # 构建并检查公式、链接、图片和加密输出
npm run preview   # 预览已有 dist
```

## 写文章

文章放在 `content/posts/`，只需要普通 Markdown；不需要 Typst、MDX 或组件语法。

使用 Typora 写作时，可以在「文件 → 导出」里添加博客检查与一键部署命令，无须切换到终端。设置见 `docs/typora.md`。

```markdown
---
title: "文章标题"
date: 2026-10-11
updated: 2026-10-12   # 可选
tags: [OI, 数学]
categories: [算法]
description: "一句简短摘要"  # 可选，默认从正文生成
---

行内公式 $f(x)=x^2$。

$$
\sum_{k=1}^{n} k = \frac{n(n+1)}{2}
$$

一个值得补充的地方[^1]。

[^1]: 这条标准 Markdown 脚注会显示在桌面端的页边；手机上点击编号展开。

![图片说明](/images/example.png)
```

也支持 `\(...\)`、`\[...\]`、多行 `aligned`/`align`、矩阵、分段函数和代码围栏。KaTeX 在构建时生成 HTML 与 MathML，字体随站点发布，无需外部公式 CDN。长公式、表格和代码块在窄屏上单独横向滚动。

图片可以放在 `public/images/`，也可以由 Typora 自动粘贴到文章同级的 `文档名.assets/` 文件夹；构建会发布正式文章引用的本地图。相对路径 `images/...` 也兼容旧站。Typora 设置见 `docs/typora.md`。网站设置位于 `site.config.mjs`，可修改标题、介绍、作者、站点地址和部署子目录。

日期加文件名默认组成网址：`/2026/10/11/新文章标题/`。需要自定网址时，在元信息里设置 `permalink: /notes/my-post/`。旧文章文件名与原永久链接保留。

### 展示 PPT / PDF

先用 PowerPoint、Keynote 或 WPS 将 PPT 导出为 PDF，放入 `public/slides/`，再在文章中加入 PDF 链接和预览：

```html
<p><a href="/slides/wuzhi-zhuansheng.pdf">单独打开或下载 PDF</a></p>

<div class="pdf-preview">
<object data="/slides/wuzhi-zhuansheng.pdf" type="application/pdf"
  title="幻灯片预览" style="display:block;width:100%;height:75vh;border:0;">
  <p><a href="/slides/wuzhi-zhuansheng.pdf">点击打开或下载 PDF</a></p>
</object>
</div>
```

`public/` 下的文件会随构建复制到站点根目录，链接中不用写 `public`。本地预览支持 PDF，部署子目录时会自动补齐上面链接和预览的路径。部分手机浏览器无法内嵌 PDF，可通过预览上方的链接单独打开。PDF 保留静态页面，不播放 PPT 动画和音视频。

## 草稿与密码文章

- `content/drafts/` 不参与构建，也不会被 Git 提交。完成后添加 `title`、`date` 并移入 `content/posts/`。
- 密码文章放在 `content/private/`，保留元信息中的 `password`。这个目录同样被 Git 忽略。
- 本地运行 `npm run build` 会将密码文章导出为 `content/encrypted/*.json`。这些加密文件可以提交，GitHub Actions 无需访问原文或密码也能生成解锁页。**改密码或改正文后，要在本地重新构建并提交更新的加密文件。**
- 公开页面、搜索索引、RSS 和站点地图不含密码文章正文或密码；标题、日期和标签会显示在文章列表里。浏览器使用 PBKDF2-SHA256（310,000 次）与 AES-256-GCM 在本地解密，不发送密码，不保存密码。
- 删除密码文章时，同步删除它在 `content/encrypted/` 中的导出文件。请另行备份本地私密原文和草稿；Git 不包含这些文件。

静态密码保护允许下载密文并尝试猜测密码，适合个人博客，建议使用足够长的密码。私密文章的远程图片仍由原图床提供。

## 部署

已经生成可以直接上传的 `dist/`。所有部署平台只需要静态文件，不需要后端、数据库或运行中的 Node 服务。

### GitHub Pages（原博客地址）

在博客目录运行：

```sh
npm run deploy
```

命令会先构建并检查公式、链接、图片与加密输出，然后自动提交当前目录中所有未被 Git 忽略的修改（包括删除的文件），推送到 `origin/master`。随附的 GitHub Actions 接着构建并发布 `dist/`，网站地址为 https://yukimi-chiharu.github.io 。本地密码原文、草稿、`.env` 和 `dist/` 不会上传；密码文章会上传更新后的加密文件。

首次使用需在仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**，并确保本机 Git 已设置提交身份且能够向该仓库推送；沿用已有 Git 登录即可。部署目标在 `site.config.mjs` 的 `deploy.remote` 和 `deploy.branch` 中设置，默认对应原博客仓库。若改用其他分支，也需修改 `.github/workflows/deploy.yml` 的触发分支。

```sh
npm run deploy -- --dry-run                   # 构建并检查，查看待提交文件；不提交、不推送
npm run deploy -- --message "更新数学笔记"      # 自定义提交说明
```

检查失败会停止发布；推送失败会保留本地提交，可解决登录、网络或分支冲突后重试。命令采用普通推送，不覆盖远程历史。推送成功后，在仓库 **Actions** 页面查看网站发布进度。

`site.config.mjs` 已使用旧站地址。个人主页部署不需要改 `base`。部署到项目仓库子目录时，Actions 会自动传入 Pages 的 `base_path`；本地可用 `BLOG_BASE=/repo-name npm run check` 测试。自定义域名时修改 `url`，并根据 GitHub Pages 的域名设置添加 `public/CNAME`。

### Cloudflare Pages / Netlify / Vercel

- 构建命令：`npm run build`
- 输出目录：`dist`
- Node.js：22+
- 修改 `site.config.mjs` 中的 `url` 为实际地址。
- Netlify 和 Vercel 的配置文件已随附。Cloudflare Pages 选择不使用框架的静态项目即可。

也可以把 `dist/` 的内容直接放入任意静态服务器的站点根目录。

## 迁移记录

来自 `/Users/ctlqwq/Documents/OI/Notes/Pages` 的旧 Hexo 博客：

- 19 篇公开文章，4 篇密码文章；保持原标题、日期、标签、分类与正文。
- `_.md`、`temp.md` 与 `temp.tex` 归入本地草稿。
- 3 张本地图片完整复制；外部图床链接保留。
- 保留 `/YYYY/MM/DD/原文件名/` 文章地址、`/archives/`、`/tags/` 与 `/categories/`。
- 兼容旧 `notel` 提示框、带空白的行内公式和公式中的转义括号。
- 详细清单见 `migration/report.json`。迁移脚本只复制内容，不修改原博客；旧目录保持原样。

## 目录

```text
content/posts/       正式文章（Markdown）
content/private/     密码文章原文（本地保存、Git 忽略）
content/encrypted/   可部署的加密文章导出
content/drafts/      本地草稿与附件（Git 忽略）
content/about.md     关于页面
public/              图片、图标和主题资源
src/                 Markdown 渲染、加密、页面模板
scripts/             构建、预览、新文章、迁移、一键部署
tests/               公式与迁移验证
site.config.mjs      网站设置
dist/                可以直接部署的构建产物
```

## 许可与致谢

设计参考 [Yousa-Mirage/Tufted-Blog-Template](https://github.com/Yousa-Mirage/Tufted-Blog-Template)，使用其 MIT 许可的主题配色，原许可保存在 `licenses/Tufted-Blog-Template.txt`。新增主题和构建代码见 `LICENSE`。文章内容版权归原作者所有。
