#!/usr/bin/env bash
# 通用部署脚本：只走 SSH 公钥，不保存任何密码/密钥。
# 用法：STUDYDECK_HOST=your-domain.example ./deploy/deploy.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HOST="${STUDYDECK_HOST:?请设置 STUDYDECK_HOST（服务器 IP 或域名）}"
USER="${STUDYDECK_USER:-root}"
KEY="${STUDYDECK_SSH_KEY:-$HOME/.ssh/id_ed25519}"
REMOTE="${STUDYDECK_REMOTE:-/www/wwwroot/studydeck}"
PORT="${STUDYDECK_PORT:-22}"

echo "==> 1/4 构建前端（v16 动效屏 + Vite 产物）"
node "$ROOT/scripts/build-v16-motion.mjs"
npm --prefix "$ROOT/app" run build

echo "==> 2/4 上传 server/*.py 与 web/app-dist（保留远端 config.local.json / data）"
SSH_OPTS=(-p "$PORT" -i "$KEY" -o StrictHostKeyChecking=accept-new)
rsync -az --delete -e "ssh ${SSH_OPTS[*]}" \
  --include='*.py' --exclude='__pycache__/' --exclude='config.local.json' --exclude='config.blank.json' \
  "$ROOT/server/" "$USER@$HOST:$REMOTE/server/"
rsync -az --delete -e "ssh ${SSH_OPTS[*]}" "$ROOT/web/app-dist/" "$USER@$HOST:$REMOTE/web/app-dist/"
rsync -az -e "ssh ${SSH_OPTS[*]}" "$ROOT/web/img/" "$USER@$HOST:$REMOTE/web/img/"

echo "==> 3/4 重启 systemd"
ssh "${SSH_OPTS[@]}" "$USER@$HOST" "systemctl restart studydeck.service && sleep 5 && systemctl is-active studydeck.service"

echo "==> 4/4 健康检查"
ssh "${SSH_OPTS[@]}" "$USER@$HOST" '
  set -e
  curl -fsS -m 8 http://127.0.0.1:8770/api/health >/dev/null
  code=$(curl -s -m 8 -o /dev/null -w "%{http_code}" http://127.0.0.1:8770/app/v16.html)
  echo "GET /app/v16.html -> $code"
  test "$code" = "200"
  curl -fsS -m 8 http://127.0.0.1:8770/api/health | head -c 200; echo
'
echo "部署完成。若使用 Nginx，请确认 proxy_buffering off（见 deploy/nginx.conf.example）。"
