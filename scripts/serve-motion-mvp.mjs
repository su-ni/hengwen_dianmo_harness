#!/usr/bin/env node
/**
 * serve-motion-mvp.mjs —— v16 动效稿（designs/v16/motion-mvp/）本地服务器
 *
 * - root = 仓库根（/explorables/...、/designs/v16/home.html 等真实文件照送）
 * - / 与 /designs/v16/motion-mvp/ → 302 到 /designs/v16/motion-mvp/today.html
 * - /designs/v16/motion-mvp/<x>.html 磁盘无文件时回退 designs/v16/motion-mvp/index.html（SPA 路由）
 * - 真实文件优先（screens/ 片段、vendor/、css/js 等正常返回），cache-control: no-store，防路径穿越
 *
 * 模块用法：import { startServer } from './serve-motion-mvp.mjs'; const { server, port, url } = await startServer(0)
 * 直接运行：node scripts/serve-motion-mvp.mjs --port 5201
 */
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MVP_PREFIX = '/designs/v16/motion-mvp/'
const MVP_INDEX = path.join(ROOT, 'designs', 'v16', 'motion-mvp', 'index.html')
const TODAY_URL = MVP_PREFIX + 'today.html'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
}

const isFile = (p) => {
  try { return fs.statSync(p).isFile() } catch { return false }
}

function sendText(res, status, text, extraHeaders) {
  res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...(extraHeaders || {}) })
  res.end(text)
}

function sendFile(req, res, file) {
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream'
  let stat
  try { stat = fs.statSync(file) } catch { sendText(res, 404, '404'); return }
  res.writeHead(200, {
    'content-type': type,
    'content-length': stat.size,
    'cache-control': 'no-store',
  })
  if (req.method === 'HEAD') { res.end(); return }
  const stream = fs.createReadStream(file)
  stream.on('error', () => { try { res.destroy() } catch { /* noop */ } })
  stream.pipe(res)
}

/** 把请求 URL 解析为仓库内安全路径；非法返回 null（400/403 由调用方处理） */
function resolveSafe(pathname) {
  // 统一分隔符并拒绝空字节；解码后仍可能带 ..，靠 resolve + 前缀校验兜住
  const rel = pathname.replace(/\\/g, '/').replace(/^\/+/, '')
  if (rel.includes('\0')) return null
  const target = path.resolve(ROOT, rel)
  if (target !== ROOT && !target.startsWith(ROOT + path.sep)) return null
  return target
}

function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendText(res, 405, '405 Method Not Allowed', { allow: 'GET, HEAD' })
    return
  }
  let pathname
  try {
    pathname = decodeURIComponent(new URL(req.url || '/', 'http://x').pathname)
  } catch {
    sendText(res, 400, '400 Bad Request')
    return
  }
  pathname = pathname.replace(/\\/g, '/')

  // 根与动效稿目录 → 302 到今日
  if (pathname === '/' || pathname === '/designs/v16/motion-mvp' || pathname === MVP_PREFIX) {
    res.writeHead(302, { location: TODAY_URL, 'cache-control': 'no-store' })
    res.end()
    return
  }

  const target = resolveSafe(pathname)
  if (!target) { sendText(res, 403, '403 Forbidden'); return }

  // 真实文件优先（screens/ 片段、vendor/、css/js/png/json/svg、/explorables/...、/designs/v16/home.html）
  if (isFile(target)) { sendFile(req, res, target); return }

  // SPA 路由回退：/designs/v16/motion-mvp/<x>.html 磁盘无文件 → index.html
  if (pathname.startsWith(MVP_PREFIX) && /\.html$/i.test(pathname)) {
    if (isFile(MVP_INDEX)) { sendFile(req, res, MVP_INDEX); return }
    sendText(res, 404, '404 index.html not found')
    return
  }

  sendText(res, 404, '404 Not Found')
}

/**
 * 启动动效稿本地服务。
 * @param {number} [port=5201] 端口；传 0 时由系统分配空闲端口
 * @returns {Promise<{ server: import('node:http').Server, port: number, url: string }>}
 */
export async function startServer(port = 5201) {
  const server = http.createServer(handler)
  await new Promise((resolve, reject) => {
    const onError = (err) => reject(err)
    server.once('error', onError)
    server.listen(port, '127.0.0.1', () => {
      server.removeListener('error', onError)
      resolve()
    })
  })
  const actualPort = server.address().port
  return {
    server,
    port: actualPort,
    url: `http://127.0.0.1:${actualPort}${TODAY_URL}`,
  }
}

/* ------------------------------------------------------------------ 直接运行 */
function parsePort(argv) {
  let port = 5201
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--port' && argv[i + 1] !== undefined) { port = Number(argv[i + 1]); i++ }
    else if (a.startsWith('--port=')) port = Number(a.slice('--port='.length))
  }
  return Number.isFinite(port) && port >= 0 ? port : 5201
}

const selfPath = fileURLToPath(import.meta.url)
const entry = process.argv[1] ? path.resolve(process.argv[1]) : ''
if (entry && entry.toLowerCase() === path.resolve(selfPath).toLowerCase()) {
  const port = parsePort(process.argv.slice(2))
  try {
    const { url } = await startServer(port)
    console.log('motion-mvp server: ' + url)
    console.log('  （根目录 / 与 /designs/v16/motion-mvp/ 会 302 到今日；Ctrl+C 结束）')
  } catch (e) {
    console.error('✗ 启动失败：' + (e && e.message ? e.message : e))
    process.exit(1)
  }
}
