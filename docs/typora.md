# 用 Typora 写作和发布博客

Typora 自带的「自定义导出命令」可以用来触发博客部署，无需安装第三方插件。

## Tufted 写作主题

本博客提供 `Tufted`（浅色）和 `Tufted Dark`（深色）两套 Typora 主题，沿用网站的 ET Book 字体文件、字体回退链、纸张底色、行高（30.8px）和标题字号。两者均显式指定 macOS 的 `Songti SC` 作为中文回退字体，并以 `Hiragino Mincho ProN` 作为后续日文回退；字体平滑沿用原模板的 `auto`。Typora 正文略小于博客（18.9px 对 19.6px），屏幕上为普通正文增加 0.25px 同色描边，补偿编辑器中偏细的笔画，保留原本的 400 字重。描边不用于标题、粗体、代码和公式。可在 `typora/tufted.css` 中通过 `--tufted-body-size` 和 `--tufted-prose-stroke` 微调两套主题。桌面写作区的正文宽度为 690px；窄窗口自动缩小边距。代码高亮适配 Typora 的 CodeMirror，公式仍由 MathJax 渲染。

macOS 下可从博客目录运行 `npm run typora:theme` 安装或更新，随后在 Typora 的 **Themes / 主题** 菜单选择 **Tufted** 或 **Tufted Dark**。如果尚未显示新主题，重新打开 Typora。可以在 **Appearance / 外观** 中分别设置浅色和深色主题随系统切换。源码位于 `typora/`；安装时从博客原版 ET Book 字体生成两份可独立使用的主题，其中内嵌 WOFF 字体数据并保留本地字体文件作为回退，不需要联网，也不依赖编辑器解析相对字体路径。

## 粘贴图片自动保存

在 Typora 的偏好设置（`⌘ + ,`）→ **Image / 图像** 中：

- When Insert Images / 插入图片时：选择 **Copy image to custom folder / 复制到自定义文件夹**。
- 文件夹填 `./${filename}.assets`（原样输入，Typora 会替换为当前文档的文件名，不含扩展名）。
- 勾选 **Apply above rules to local images**（对本地图片应用上述规则）和 **Use relative path if possible**（优先相对路径）。
- 推荐勾选 **Auto escape image URL**（自动转义图片 URL），兼容含空格、中文的文件名。可按需关闭对网络图片应用规则。

如果只想对博客应用该设置，可以保留全局选项，在文章开头已有的 YAML 区域内加一行：

```yaml
typora-copy-images-to: './${filename}.assets'
```

`npm run new` 创建的新文章或草稿已经包含这行。已有文章可手动添加；无需更换原来的元信息。

以 `content/posts/晴音 Harune 开发笔记.md` 为例，粘贴截图后 Typora 自动创建同级目录：

```text
content/posts/
  晴音 Harune 开发笔记.md
  晴音 Harune 开发笔记.assets/
    image-20261129.png
```

Markdown 使用相对路径。构建博客时，系统会将正式文章引用的本地图片复制到 `dist/images/posts/` 并转换为网站可用的链接，兼容中文、空格、Typora 的旧转义和调整大小后的 HTML 图片。你无需手动上传或修改路径。旧的 `public/images/` 仍然可以使用。

已将旧文章 `Diary.md` 和 `2025-Summer-MX.md` 引用的本地图片迁入同级 `.assets/` 目录。`public/images/` 中的原图片保留为旧网址的兼容副本；远程图床链接不变。

草稿的图片会随文档保存在 `content/drafts/` 中，不参与构建；完成草稿时，将 Markdown 和它的 `.assets` 文件夹一起移到 `content/posts/`（Typora 文件树移动时可能会自动询问是否移动图片文件夹）。密码文章的本地 `.assets` 不会被公开复制；目前若在密码文章中引用这种本地图片，构建会明确提示停止，避免误发布图片。

官方参考：[Images in Typora](https://support.typora.io/Images/)、[图片文件夹随文档移动](https://support.typora.io/What%27s-New-1.3/)。

## 一次性配置

1. 打开 Typora 的偏好设置（`⌘ + ,`），进入 **Export / 导出**。
2. 点击导出项目列表下方的 `+`，选择 **Custom / 自定义命令** 的模板。
3. 新建名为 `Blog - Check` 的项目，将 Command 填为：

   ```sh
   /bin/bash /Users/ctlqwq/Documents/Blog/scripts/typora-blog.sh check
   ```

4. **Show Save File Dialog / 显示保存对话框** 选择不需要输出路径（No output path is required）。勾选 **Show Command Output after Export / 显示命令输出**。
5. 按相同方法新建 `Blog - Deploy` 项目，Command 填为：

   ```sh
   /bin/bash /Users/ctlqwq/Documents/Blog/scripts/typora-blog.sh deploy
   ```

## 日常使用

打开 `content/posts/` 中的正式文章，写完先按 `⌘ + S` 保存，然后通过 **File / 文件 → Export / 导出** 选择：

- **Blog - Check**：运行构建和检查，列出将纳入部署的公开文件，不创建 Git 提交，也不推送。
- **Blog - Deploy**：先验证远程分支和 Git 推送认证，再构建、检查、提交和推送。GitHub Actions 随后更新网站。

Typora 的导出命令没有终端来输入 GitHub 凭据。若预检提示 `could not read Username` 或 `Permission denied (publickey)`，应检查本机 Git 的 HTTPS 凭据或这个仓库的 SSH 部署密钥。解决后重新运行 **Blog - Deploy**，已有的待推送提交会一起发布。

部署针对整个博客，会一并发布 `content/posts/` 中其他未被 Git 忽略的修改和新文章；未完成的文章请放入 `content/drafts/`。脚本只允许在本博客正式文章所在目录运行，避免从其他 Typora 文档或私密笔记误触发布。

可先使用 Check，再确认 Deploy 的结果。部署完成后访问 [博客](https://yukimi-chiharu.github.io/)；GitHub Actions 通常还需一点时间构建并发布。

## 可选的快捷键（macOS）

在「系统设置 → 键盘 → 键盘快捷键 → App 快捷键」新增 Typora 专用快捷键。菜单标题填写与 Typora 菜单一致的 `Blog - Check` 或 `Blog - Deploy`，例如为部署设置 `⌘ + ⌥ + D`。若已与其他命令冲突，请改用其他组合。先保存文章，再按部署快捷键。

官方说明：[Export](https://support.typora.io/Export/)、[Shortcut Keys](https://support.typora.io/Shortcut-Keys/)。
