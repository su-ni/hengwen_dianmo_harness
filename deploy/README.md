# 部署说明（比赛在线演示 / 服务器）

> 生产环境**不保存任何密码或 Key 到仓库**。`deploy.sh` 只走 SSH 公钥；
> 模型 Key、登录态只放在服务器本机 `server/config.local.json` 或环境变量。

## 方式 A：systemd + Nginx（当前 study.lumwall.top 的方式）

1. 本机构建前端：`node scripts/build-v16-motion.mjs && npm --prefix app run build`
2. 服务器目录（示例 `/www/wwwroot/studydeck`）包含：`server/`、`web/`、`start.py`、`data/`；
   `server/config.local.json` 按服务器 Linux 路径配置（不进仓库）。
3. 把 `deploy/studydeck.service` 放到 `/etc/systemd/system/studydeck.service`，然后：
   ```bash
   systemctl daemon-reload && systemctl enable --now studydeck.service
   ```
4. Nginx 参考 `deploy/nginx.conf.example`：SSE 必须 `proxy_buffering off`，
   `proxy_read_timeout 600s`，`client_max_body_size 200m`。
5. 健康检查：
   - `GET /api/health` → `{"ok": true, ...}`
   - `GET /app/v16.html` → 200（v16 松果工作台正式入口；`/` 与 `/app/` 302 到它）
   - `POST /api/translate` `{"text":"hello","target":"zh-CN"}` → `ok: true`
   - MCP：`python -m server.mcp_server`（stdio，213 个工具）

## 方式 B：Docker Compose

```bash
node scripts/build-v16-motion.mjs && npm --prefix app run build
docker compose -f deploy/docker-compose.yml up -d --build
```

数据目录挂载到宿主机 `data/`；`config.local.json` 只读挂载，不进镜像。

## 空实例演示（评委从零体验）

用 `MDSA_CONFIG` 指向另一份配置，只换数据目录与端口即可跑隔离空实例：

```json
{ "APP_DATA_DIR": "/srv/studydeck-demo/data", "PORT": 8771 }
```

首次启动会自动建库，零账号、零凭据即可开箱体验；数据与主实例完全隔离。
公网演示可设 `ENABLE_LLM=false` 纯本机模式，全部课程、题库、计划与练习功能完整可用，安全清爽。

## 一键脚本

```bash
STUDYDECK_HOST=study.lumwall.top ./deploy/deploy.sh
```

需要：本机 SSH 公钥已加入服务器 `root` 的 `authorized_keys`（或设置 `STUDYDECK_USER`）。
若服务器只允许 publickey，先确认：
```bash
ssh -i ~/.ssh/id_ed25519 root@<服务器> 'echo ok'
```
