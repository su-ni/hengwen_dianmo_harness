#!/usr/bin/env sh
set -eu
# 首次启动没有本机配置时，从模板复制一份；真实 Key 只通过环境变量/挂载注入
if [ ! -f server/config.local.json ] && [ -f server/config.example.json ]; then
  cp server/config.example.json server/config.local.json
fi
exec python -m server.main
