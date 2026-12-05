#!/bin/bash
# Entry point for Typora's File → Export → custom command.
set -euo pipefail

blog_root=$(cd -- "$(dirname -- "$0")/.." && pwd -P)
current_dir=$(pwd -P)
case "$current_dir/" in
  "$blog_root/content/posts/"*) ;;
  *)
    printf '%s\n' '请先在 Typora 中保存并打开本博客 content/posts/ 下的正式文章。' >&2
    exit 1
    ;;
esac

# GUI applications on macOS may have a much shorter PATH than Terminal.
export PATH="${PATH:-/usr/bin:/bin}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
export GIT_TERMINAL_PROMPT=0
if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  printf '%s\n' '找不到 Node.js 或 npm，请先安装 Node.js 22 或更新版本。' >&2
  exit 1
fi

cd -- "$blog_root"
case "${1:-}" in
  check)  exec npm run deploy -- --dry-run ;;
  deploy) exec npm run deploy ;;
  *) printf '%s\n' '用法：typora-blog.sh check | deploy' >&2; exit 2 ;;
esac
