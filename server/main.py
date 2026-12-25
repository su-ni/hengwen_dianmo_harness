# -*- coding: utf-8 -*-
"""衡文点墨 HARNESS · 服务入口。

    python -m server.main          # 或  start.bat
    → http://127.0.0.1:8770
"""
import asyncio
import hashlib
import io
import json
import os
import re
import subprocess
import time
import sys
import urllib.parse
import urllib.request

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import (HTMLResponse, JSONResponse, FileResponse, PlainTextResponse,
                               RedirectResponse, Response, StreamingResponse)
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool
from starlette.middleware.gzip import GZipMiddleware
from . import silent as _silent

if __package__ in (None, ""):                       # 允许 python server/main.py 直接跑
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    from server import (agent, asr, bili, config, context, datahub, ffmpeg, notesrc, perm,
                        platform_ai, store, streamer, tools, translate, xmind)
else:
    from . import (agent, asr, bili, config, context, datahub, ffmpeg, notesrc, perm,
                   platform_ai, store, streamer, tools, translate, xmind)

app = FastAPI(title="衡文点墨 HARNESS")


# ---------------------------------------------------------------- 压缩
# 两类响应一律不压：
#   SSE（/api/agent/stream、/api/tool/{name}/run）—— 压了就不是「边算边出」，
#       而是在 gzip 里攒一坨再吐，打字机效果变成「盯半天，然后一下子全出来」；
#   已经压过的二进制（视频 / 截图 / 图片资产）—— gzip 一遍只白烧 CPU，一点不小
#       （实测 30MB 的 mp4 压完 29.9MB），而视频这条路上还会让「一边下一边播」变卡。
_NO_GZIP_PREFIX = ("/api/agent/stream", "/stream/", "/media/", "/shots/",
                   "/assets/", "/img/", "/noteimg/")


def _skip_gzip(path):
    """要不要绕开压缩。"""
    p = str(path or "")
    if p.startswith(_NO_GZIP_PREFIX):
        return True
    # 只跳过「带 /run 的 SSE 版」，普通 POST /api/tool/{name} 的 JSON 照压 ——
    # 那条路经常回几十 KB（shot_list / list_lessons），压不压差好几倍
    return p.startswith("/api/tool/") and p.endswith("/run")


class SkipPathGZip:
    """GZipMiddleware 的薄包装：路径命中就整段绕过压缩，其余照压。

    为什么不是「给这几条路由显式写一个 Content-Encoding」：Starlette 的
    GZipResponder 看到响应已有 Content-Encoding 就原样透传，但那样得给每条
    SSE 路由手搓一个假头，新加一条流式路由忘了写就又回到「不边出字」。
    在这里按前缀拦一次，等于只登记一处 —— 而且不必管中间件谁包谁。

    为什么直接调 self.zip.app：绕过的是 GZipMiddleware 这一层，
    下游（路由 + 异常处理）原样执行；不是再套一层，「跳过的跳过」那种绕法。
    """

    def __init__(self, app, skip=None, **kw):
        self.skip = skip or _skip_gzip
        self.zip = GZipMiddleware(app, **kw)

    async def __call__(self, scope, receive, send):
        if scope.get("type") == "http" and self.skip(scope.get("path")):
            await self.zip.app(scope, receive, send)
            return
        await self.zip(scope, receive, send)


app.add_middleware(SkipPathGZip, minimum_size=1024)


# ---------------------------------------------------------------- 共享访问闸
class SharedGate:
    """内网穿透/分享时的一道共享口令闸。

    为什么要有：这个站在设计上是「单机自用」—— 没有账号、没有任何鉴权，
    拿到地址就能读写全部数据、能替你的模型账号花钱。一旦用 frp/nps 穿透出去
    给第一批用户试用，那道「本机回环」的隐形保护就没了。

    怎么才算通过（任一）：
      · 请求来自本机回环（127.0.0.1 / ::1）—— 自己电脑上打开不受影响；
      · 带对了口令：?token=xxx 或 X-Study-Key: xxx。
    口令从 config.SHARED_TOKEN 读；**空字符串 = 不启用**（纯本机时的默认），
    启用与否只影响「非本机」的请求，本机永远放行。

    静态资源与公开探测（/api/health）不拦：穿透客户端要先探活，
    页面本身也要能加载出来才谈得上输口令。
    """

    OPEN_PREFIX = ("/assets/", "/img/", "/noteimg/", "/stream/", "/media/",
                   "/shots/", "/favicon", "/app-dist/")
    OPEN_EXACT = ("/api/health",)

    def __init__(self, app):
        self.app = app

    def _is_local(self, host):
        h = (host or "").split(":")[0]
        return h in ("127.0.0.1", "localhost", "::1", "0.0.0.0")

    async def __call__(self, scope, receive, send):
        if scope.get("type") != "http":
            await self.app(scope, receive, send)
            return
        token = (getattr(config, "SHARED_TOKEN", "") or "").strip()
        if not token:
            await self.app(scope, receive, send)
            return
        path = scope.get("path") or "/"
        if path in self.OPEN_EXACT or any(path.startswith(p) for p in self.OPEN_PREFIX):
            await self.app(scope, receive, send)
            return
        headers = {k.decode("latin-1").lower(): v.decode("latin-1")
                   for k, v in (scope.get("headers") or [])}
        client = (scope.get("client") or ("", 0))[0]
        given = headers.get("x-study-key") or ""
        if not given:
            qs = (scope.get("query_string") or b"").decode("latin-1")
            for kv in qs.split("&"):
                if kv.startswith("token="):
                    from urllib.parse import unquote_plus
                    given = unquote_plus(kv[6:])
                    break
        if self._is_local(client) or (given and given == token):
            await self.app(scope, receive, send)
            return
        body = ('{"ok":false,"error":"需要访问口令",'
                '"detail":"这是私人在用的学习站。请用带 token 的链接打开，'
                '或在请求头带上 X-Study-Key。"}').encode("utf-8")
        await send({"type": "http.response.start", "status": 401,
                    "headers": [(b"content-type", b"application/json; charset=utf-8"),
                                (b"content-length", str(len(body)).encode())]})
        await send({"type": "http.response.body", "body": body})


app.add_middleware(SharedGate)

store.init()
datahub.seed_legacy_mem()


@app.get("/api/health")
def health():
    return {"ok": True, "db": config.DB_PATH, "proto": config.PROTO_DATA,
            "proto_exists": os.path.exists(config.PROTO_DATA),
            "generated_at": store.now()}


# ---------------------------------------------------------------------------
# 语音转文字
# 模型不进启动路径：这三个接口是唯一入口，没人调 → 一个字节都不加载。
# 音频走原始 body，不经 JSON —— base64 会让 5 分钟录音多撑三分之一体积。
# ---------------------------------------------------------------------------
@app.get("/api/asr/status")
def api_asr_status():
    return asr.status()


@app.post("/api/asr/setup")
def api_asr_setup(req: dict | None = None):
    force = bool((req or {}).get("force"))
    return asr.setup_async(force=force)


@app.post("/api/asr/unload")
def api_asr_unload():
    asr.unload()
    return {"ok": True, "say": "语音模型已从内存放掉"}


@app.post("/api/asr/transcribe")
async def api_asr_transcribe(request: Request):
    data = await request.body()
    if len(data) > 40 * 1024 * 1024:
        raise HTTPException(413, "音频太大（上限 40MB）")
    r = asr.transcribe(data, request.headers.get("content-type", ""))
    return r


# 收件箱：用户拖进来 / 粘进来的东西先落盘，再把**路径**交给助手。
# 为什么不直接塞进对话：模型要的是「这份文件在哪」，不是几十兆 base64；
# 落了盘它就能用 fs_read / fs_ls 自己看，也能拿去做截图库、题库、素材。
INBOX_MAX = 60 * 1024 * 1024


@app.post("/api/inbox")
async def api_inbox(request: Request, name: str = "paste.bin", kind: str = ""):
    data = await request.body()
    if not data:
        raise HTTPException(400, "空的，什么都没收到")
    if len(data) > INBOX_MAX:
        raise HTTPException(413, "单个文件超过 60MB，太大了")
    d = os.path.join(config.APP_DATA_DIR, "inbox")
    os.makedirs(d, exist_ok=True)
    base = os.path.basename((name or "").replace("\\", "/")) or "paste.bin"
    # 文件名里除了汉字字母数字，全换成下划线 —— 空格和括号会让命令行工具难处理
    safe = re.sub(r"[^\w.\-\u4e00-\u9fa5]", "_", base)[:80] or "paste.bin"
    stamp = time.strftime("%Y%m%d_%H%M%S")
    path = os.path.join(d, "%s_%s" % (stamp, safe))
    n = 0
    while os.path.exists(path):        # 同一秒拖两个同名文件，别互相覆盖
        n += 1
        path = os.path.join(d, "%s-%d_%s" % (stamp, n, safe))
    with open(path, "wb") as f:
        f.write(data)
    ext = os.path.splitext(safe)[1].lower()
    if not kind:
        kind = ("image" if ext in (".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp")
                else "text" if ext in (".txt", ".md", ".json", ".csv", ".py", ".ts", ".log")
                else "file")
    return {"ok": True, "path": path.replace("\\", "/"), "name": safe,
            "size": len(data), "kind": kind, "ext": ext}


# 实时：前端每 ~100ms 送一块 Int16 PCM，够一句就转出来。
# 转写是阻塞的（几百毫秒），走线程池，别把事件循环卡住 ——
# 卡住的话前端那些并发的小块会排队排到天荒地老。
@app.post("/api/asr/live/start")
def api_asr_live_start(sid: str):
    return asr.live_start(sid)


@app.post("/api/asr/live/feed")
async def api_asr_live_feed(sid: str, request: Request, rate: int = 48000):
    data = await request.body()
    if len(data) > 2 * 1024 * 1024:
        raise HTTPException(413, "单块太大")
    from fastapi.concurrency import run_in_threadpool
    return await run_in_threadpool(asr.live_feed, sid, data, rate)


@app.post("/api/asr/live/finish")
def api_asr_live_finish(sid: str):
    return asr.live_finish(sid)


def _base_payload(full=False):
    """首屏快照的完整 dict。

    full=False（默认）时 subjects[] 不下发 lessons（实测 158KB，占整包七成），
    只给 dur_total / done_n —— 真要用逐讲数据的页面走 list_lessons 工具。
    done 照旧下发：老界面 web/app.js 在读它，只占 4KB（见 datahub.bootstrap）。
    """
    # 当前工作区：subjects 只给这个工作区登记过的，
    # 否则「切到别的工作区还是那五科」—— 工作区就白分了。
    _wid = None
    try:
        _wid = store.current_workspace_id() or None
    except Exception:
        _wid = None
    d = datahub.bootstrap(include_lessons=bool(full), workspace_id=_wid)
    d["tools"] = tools.registry_public()      # 工具注册表（Agent 工具台要用）
    d["confirm_tools"] = sorted(config.CONFIRM_TOOLS)
    d["brand"] = {"title": config.APP_TITLE, "subtitle": config.APP_SUBTITLE}
    try:
        from . import modes as _m
        d["mode"] = _m.state()
    except Exception:
        d["mode"] = None
    try:
        d["onboarded"] = (store.kv_get("app.onboarded") == "1")
    except Exception:
        d["onboarded"] = True
    # 工作区：左栏列表 + 当前那个。没有工作区时 ws=None，前端走引导。
    # 注意 ETag 口径：这段随数据变，进了指纹才是对的（建了工作区就换包）。
    try:
        from . import workspaces as _wsm
        con = store.connect()
        try:
            d["workspaces"] = _wsm.all_(con)
            d["ws"] = _wsm.current(con)
        finally:
            con.close()
    except Exception as e:
        d["workspaces"], d["ws"] = [], None
        d["ws_error"] = "%s: %s" % (type(e).__name__, e)
    return d


@app.get("/api/base")
def api_base(request: Request, full: int = 0):
    """首屏快照。?full=1 回老形状（带每讲的 lessons / done）。

    ETag 用**序列化后的字节**算 sha1，不是时间戳：生成时间每次都变，拿它做校验
    等于永远「变了」，前端每次都得整包重解析 + 全树重渲染，正是要挡的那个坑。
    同一个请求参数下内容不变，字节就一样，ETag 自然稳定。

    generated_at 是「这一刻机器几点」，本来就不该参与指纹 —— 它一变，
    什么都没改也换 ETag。所以算指纹前摘掉它（前端 stableOf 摘的也是这一个字段）。
    """
    d = _base_payload(full=bool(full))
    # 序列化口径跟 FastAPI 默认的 JSONResponse 一致（紧凑分隔符）。
    # 不用默认的 ", " / ": " —— 空格在 90KB 的包上要多出 20KB，纯属白给。
    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    # 指纹算的正是「去掉 generated_at 之后那份响应」的字节：数据一变字节就变，
    # 跟时间戳无关（时间戳每次都变，拿它算等于永远「变了」）。
    etag = '"%s"' % hashlib.sha1(dump(dict(d, generated_at=None))).hexdigest()
    if request.headers.get("if-none-match") == etag:
        # 304 不带 body，前端直接复用手上那份（ETag 照样回，方便它续用）
        return Response(status_code=304, media_type="application/json",
                        headers={"ETag": etag, "Cache-Control": "no-cache"})
    return Response(content=dump(d), media_type="application/json",
                    headers={"ETag": etag, "Cache-Control": "no-cache"})


@app.get("/api/tools")
def api_tools():
    return {"tools": tools.registry_public(),
            "confirm_tools": sorted(config.CONFIRM_TOOLS),
            "recent": store.recent_tool_calls(12)}


@app.get("/api/build")
def api_build():
    """前端版本号：三个静态文件的最新 mtime，页面拿它自证「我看到的是不是最新版」。"""
    stamp = 0
    for name in ("index.html", "app.js", "app.css", "canvas.css", "canvas.js"):
        try:
            stamp = max(stamp, int(os.path.getmtime(os.path.join(config.WEB_DIR, name))))
        except OSError as _e:
            _silent.log_squash(__name__, _e)
    return {"stamp": stamp,
            "build": time.strftime("%Y%m%d-%H%M", time.localtime(stamp)) if stamp else ""}


@app.get("/api/perm")
async def api_perm_get():
    """权限档当前是哪一档。界面用它画开关。"""
    return {"ok": True, **perm.state()}


@app.post("/api/perm")
async def api_perm_set(request: Request):
    """换档。**只给人用** —— 没注册成工具，模型自己调不到，拧不大自己的权限。"""
    try:
        body = await request.json()
    except Exception:
        body = {}
    r = perm.set_mode(body.get("mode"))
    return {"ok": r.get("ok"), **perm.state(), "note": r.get("note"),
            "error": r.get("error")}


@app.get("/api/skills")
async def api_skills():
    """技能中心读它：本地 skills/ 目录下扫出来的全部技能。"""
    from . import skills as _sk
    return {"ok": True, "items": _sk.list_public(),
            "dir": _sk.SKILLS_DIR, "n": len(_sk.list_public())}


@app.get("/api/skills/{name}")
async def api_skill_one(name: str):
    """看一份技能的完整正文。"""
    from . import skills as _sk
    d = _sk.detail_public(name)
    if not d:
        return {"ok": False, "error": "没有这个技能"}
    return d


@app.post("/api/onboard")
async def api_onboard(request: Request):
    """记下「这台机器上引导过了」。换浏览器不该再被引导一遍，
    所以用后端 kv 而不是 localStorage。"""
    try:
        body = await request.json()
    except Exception:
        body = {}
    store.kv_set("app.onboarded", "1" if body.get("done") else "0")
    return {"ok": True, "onboarded": store.kv_get("app.onboarded") == "1"}


# 启动时预热向量后端。
#
# 为什么要在启动时做：bge 模型加载要 10~15 秒。如果等第一次记忆检索时现加载，
# 用户点开记忆页会卡十几秒 —— 看着像卡死了。放启动时加载，
# 那段时间本来就在等 uvicorn 起来，不占用任何人的等待。
# 加载失败不影响服务：backend() 会降级到哈希，功能不断。
def _prewarm_embed():
    import threading
    def _w():
        try:
            from . import embed as _e
            _e.backend()
        except Exception as _e:
            _silent.log_squash(__name__, _e)
    threading.Thread(target=_w, daemon=True, name="embed-prewarm").start()


@app.on_event("startup")
def _on_start():
    _prewarm_embed()

@app.get("/api/mastery")
def api_mastery(due: int = 0, kind: str = "", limit: int = 20):
    """熟练度概览 / 到期列表（第 11 章 D33–D37）。

    两个用途分开：
      due=0  看全局（总条数、平均掌握度、最薄的几条、训练样本攒了多少）
      due=1  看今天该复习什么（按 FSRS 的 due 排）
    """
    from . import mastery as _ma
    wid = (store.kv_get("ws.current") or None)
    if due:
        rows = _ma.due_items(workspace_id=wid, item_kind=(kind or None), limit=int(limit or 20))
        # 字段名避开 items（在工作区过滤清单里，会被清空）
        return {"ok": True, "n": len(rows),
                "due": [{"item_id": r["item_id"], "kind": r.get("item_kind"),
                         "score": r.get("model_score"), "reason": r.get("model_reason"),
                         "due": r.get("fsrs_due"),
                         "next_in": _ma._human_due(r.get("fsrs_due"))} for r in rows]}
    return {"ok": True, **_ma.stats(workspace_id=wid)}

@app.get("/api/memories")
def api_memories(kind: str = ""):
    """记忆场读它：这个工作区记住的所有事。

    每条带 layer（core/recall/archival）。为什么在后端算、不留给前端算：
    这个判定是**记忆系统的规则**（什么该常驻在系统提示里），
    它跟 prompt_note 用的是同一个函数。放到前端再算一遍，
    两边一旦漂了，界面显示的层和模型实际看到的层就对不上 ——
    那是这一版最不能出现的 bug。
    """
    from . import memories as mem
    try:
        from . import layers as _ly
    except Exception:
        _ly = None
    wid = (store.kv_get("ws.current") or None)
    items = mem.all_(workspace_id=wid, kind=(kind or None), limit=300)
    # embedding 是 float32 二进制（384 维 = 1536 字节）。它**不该往前端发**：
    # ① FastAPI 的 jsonable_encoder 遇到 bytes 会当 UTF-8 解码，直接 500（实测）；
    # ② 就算编码成 base64，10 条也要多 20KB，而前端一个字节都用不上 ——
    #    向量是用来排序的，排序在后端做完，前端只拿结果。
    for r in items:
        r.pop("embedding", None)
    if _ly is not None:
        for r in items:
            try:
                r["layer"] = _ly.layer_of(r)
            except Exception:
                r["layer"] = "recall"
    ids = [r["id"] for r in items]
    return {"ok": True, "items": items,
            "links": mem.links_of(workspace_id=wid, ids=ids),
            "stats": mem.stats(workspace_id=wid)}


@app.post("/api/memories")
async def api_memory_add(request: Request):
    from . import memories as mem
    try:
        body = await request.json()
    except Exception:
        body = {}
    wid = (store.kv_get("ws.current") or None)
    return mem.add(body.get("text") or body.get("content"),
                   kind=body.get("kind") or "fact",
                   weight=body.get("weight", 0.6),
                   source=body.get("src") or body.get("source") or "user",
                   workspace_id=wid)


@app.post("/api/memories/{mid}")
async def api_memory_update(mid: str, request: Request):
    from . import memories as mem
    try:
        body = await request.json()
    except Exception:
        body = {}
    return mem.update(mid, **body)


@app.delete("/api/memories/{mid}")
async def api_memory_drop(mid: str):
    from . import memories as mem
    return mem.drop(mid)


@app.get("/api/bubbles")
def api_bubbles(only_current: int = 0):
    """气泡列表。默认**跨工作区**（D18）：别的区在跑也让你看见。"""
    from . import bubbles as bb
    wid = (store.kv_get("ws.current") or None)
    return {"ok": True, "items": bb.list_(workspace_id=wid,
                                          include_other=not bool(only_current))}


@app.post("/api/bubbles/{bid}/dismiss")
def api_bubble_dismiss(bid: str):
    """点掉一条气泡。"""
    from . import bubbles as bb
    return bb.dismiss(bid)


@app.post("/api/bubbles/clear")
def api_bubbles_clear():
    """清掉当前工作区的气泡。"""
    from . import bubbles as bb
    return bb.dismiss_all(store.kv_get("ws.current") or None)


@app.get("/api/mode")
async def api_mode_get():
    """看当前模式（标准 / 计划 / 自动）。"""
    from . import modes
    return modes.state()


@app.post("/api/mode")
async def api_mode_set(request: Request):
    """换模式。只给人用 —— 和权限档一样，模型自己调不到。"""
    from . import modes
    try:
        body = await request.json()
    except Exception:
        body = {}
    r = modes.set_mode(body.get("mode"))
    return {**modes.state(), "ok": r.get("ok"), "error": r.get("error")}


@app.post("/api/translate")
async def api_translate(request: Request):
    """免费翻译（所有 AI 入口共用；不依赖模型 Key）。"""
    try:
        body = await request.json()
    except Exception:
        body = {}
    text = body.get("text") if isinstance(body, dict) else ""
    if not str(text or "").strip():
        return {"ok": False, "error": "没有要翻译的文字", "translation": "", "text": ""}
    try:
        return await run_in_threadpool(
            translate.translate_text, text,
            target=body.get("target"), source=body.get("source"))
    except Exception as e:
        return {"ok": False, "error": str(e) or "翻译失败", "translation": "", "text": ""}


# ---------------------------------------------------------------- 模式闸（HTTP 层）
def _mode_blocked():
    """计划模式下，HTTP 写接口一律拒绝。

    为什么要单独在 HTTP 层再拦一次：有些操作（新建工作区、改工作区、删工作区）
    是直接写库的**独立路由**，不经过 tools.call，那一层的闸管不到它们。
    """
    try:
        from . import modes
        return modes.is_readonly()
    except Exception:
        return False


_PLAN_MSG = ("现在是「计划」模式，只读不改。"
             "要我动手就把模式切到「标准」或「自动」。")

_READONLY_MSG = ("现在是「只看不改」档，改本机的操作被挡住了。"
                 "要改就去设置里把权限档换成「先问我」或「完全信任」。")


_GATE_FAIL_MSG = "写门禁检查失败，已拒绝写入：%s"


def _write_blocked():
    """写盘门禁：计划模式或权限档 readonly → 返回 {ok:false, blocked:true, error}；否则 None。

    fail-closed：模式/权限档读取本身出错时也返回 blocked（不静默放行写操作）。
    v16 REST 写接口（N3/N4/N8/N12）与 /api/ws 写路由统一调用；
    人间批准例外 POST /api/plan-doc/{pid}/status 不套。
    """
    try:
        from . import modes
        if modes.is_readonly():
            return {"ok": False, "error": _PLAN_MSG, "blocked": True}
    except Exception as e:
        return {"ok": False, "error": _GATE_FAIL_MSG % str(e)[:120], "blocked": True}
    try:
        if perm.mode() == "readonly":
            return {"ok": False, "error": _READONLY_MSG, "blocked": True}
    except Exception as e:
        return {"ok": False, "error": _GATE_FAIL_MSG % str(e)[:120], "blocked": True}
    return None

@app.get("/api/ws")
def api_ws_list():
    """全部工作区 + 当前那个。左栏与首屏用它。"""
    from . import workspaces as wsm
    con = store.connect()
    try:
        return {"ok": True, "items": wsm.all_(con), "current": wsm.current(con)}
    finally:
        con.close()


@app.post("/api/ws")
async def api_ws_create(request: Request):
    """新建工作区。

    参数都可缺：name 为空就「未命名工作区」；subjects 传 [] 就是空工作区。
    **不替用户编 exam_date** —— 访谈问出来的才写，没问就是 null（排课自己兜底）。
    """
    _blk = _write_blocked()
    if _blk:
        return _blk
    from . import workspaces as wsm
    try:
        body = await request.json()
    except Exception:
        body = {}
    con = store.connect()
    try:
        ws = wsm.create(con, body.get("name"), kind=body.get("kind") or "study",
                        exam_date=body.get("exam_date"),
                        minutes_per_day=body.get("minutes_per_day"),
                        vocab_minutes=body.get("vocab_minutes"),
                        icon=body.get("icon"),
                        subjects=body.get("subjects") or [],
                        modules=body.get("modules"))
        sid = ""
        if body.get("select", True):
            wsm.set_current(con, ws["id"])
            # 每个工作区默认带一条自己的会话：首页与问点墨共用它
            try:
                sid = agent.ensure_workspace_session(focus="chat", create=True) or ""
            except Exception:
                rows = store.session_list(limit=1, workspace_id=ws["id"])
                sid = rows[0]["id"] if rows else ""
                store.kv_set("agent.current_session", sid)
        return {"ok": True, "ws": ws, "session": sid}
    finally:
        con.close()


@app.get("/api/ws/{wid}")
def api_ws_one(wid: str):
    from . import workspaces as wsm
    con = store.connect()
    try:
        ws = wsm.one(con, wid)
        return {"ok": bool(ws), "ws": ws, "error": "" if ws else "没有这个工作区"}
    finally:
        con.close()


@app.post("/api/ws/{wid}")
async def api_ws_update(wid: str, request: Request):
    """改工作区：名字 / 考试日期 / 每日时长 / 模块开关 / 归档。"""
    _blk = _write_blocked()
    if _blk:
        return _blk
    from . import workspaces as wsm
    try:
        body = await request.json()
    except Exception:
        body = {}
    con = store.connect()
    try:
        kw = {k: v for k, v in (body or {}).items()
              if k in ("name", "kind", "icon", "exam_date", "minutes_per_day",
                       "vocab_minutes", "archived")}
        if "modules" in (body or {}):
            kw["modules"] = body.get("modules") or []
        if "subjects" in (body or {}):
            wsm.set_subjects(con, wid, body.get("subjects") or [])
        ws = wsm.update(con, wid, **kw) if kw else wsm.one(con, wid)
        # 归档的正好是当前工作区：立刻把当前切到另一个未归档的。
        # 不切的话 ws.current 指着一条列表里看不到的工作区，
        # 它名下的会话就永远显示不出来（这个坑踩过）。
        if kw.get("archived") and (store.kv_get("ws.current") or "") == wid:
            rest = [w for w in wsm.all_(con) if w["id"] != wid]
            store.kv_set("ws.current", (rest[0]["id"] if rest else ""))
            store.kv_set("agent.current_session", "")
            if rest:
                try:
                    agent.ensure_workspace_session(focus="chat", create=True)
                except Exception:
                    pass
        return {"ok": bool(ws), "ws": ws, "error": "" if ws else "没有这个工作区"}
    finally:
        con.close()


@app.post("/api/ws/{wid}/select")
def api_ws_select(wid: str):
    _blk = _write_blocked()
    if _blk:
        return _blk
    from . import workspaces as wsm
    con = store.connect()
    try:
        ok = wsm.set_current(con, wid)
        sid = ""
        if ok:
            # 切工作区 = 切到这个工作区自己的会话（没有就开一条）；
            # 首页与问点墨看到的是同一条当前会话。
            try:
                sid = agent.ensure_workspace_session(focus="chat", create=True) or ""
            except Exception:
                rows = store.session_list(limit=1, workspace_id=wid)
                sid = rows[0]["id"] if rows else ""
                store.kv_set("agent.current_session", sid)
        return {"ok": ok, "current": wsm.current(con), "session": sid,
                "error": "" if ok else "没有这个工作区"}
    finally:
        con.close()


@app.delete("/api/ws/{wid}")
def api_ws_delete(wid: str, files: int = 0, purge: int = 0):
    _blk = _write_blocked()
    if _blk:
        return _blk
    """删工作区。

    files：是否删磁盘目录（默认不删）
    purge：是否连业务数据一起删（默认不删，数据变「未归属」还能找回）
    """
    from . import workspaces as wsm
    con = store.connect()
    try:
        wsm.delete(con, wid, drop_files=bool(files), purge=bool(purge))
        cur = wsm.current(con)
        if not cur:
            store.kv_set("ws.current", "")
        return {"ok": True, "current": cur}
    finally:
        con.close()


@app.get("/api/ws/{wid}/plans")
def api_ws_plans(wid: str):
    from . import workspaces as wsm
    con = store.connect()
    try:
        return {"ok": True, "items": wsm.plan_docs(con, wid)}
    finally:
        con.close()


@app.post("/api/ws/{wid}/plans")
async def api_ws_plan_add(wid: str, request: Request):
    """落一份计划文档（计划模式的产出物，markdown 存工作区目录）。"""
    _blk = _write_blocked()
    if _blk:
        return _blk
    from . import workspaces as wsm
    try:
        body = await request.json()
    except Exception:
        body = {}
    con = store.connect()
    try:
        if not wsm.one(con, wid):
            return {"ok": False, "error": "没有这个工作区"}
        d = wsm.plan_doc_add(con, wid, body.get("title") or "计划",
                             body.get("body") or "", status=body.get("status") or "draft")
        return {"ok": True, "doc": d}
    finally:
        con.close()


@app.get("/api/plan-doc/{pid}")
def api_plan_doc(pid: str):
    from . import workspaces as wsm
    con = store.connect()
    try:
        d = wsm.plan_doc_read(con, pid)
        return {"ok": bool(d), "doc": d, "error": "" if d else "没有这份计划"}
    finally:
        con.close()


@app.post("/api/plan-doc/{pid}/status")
async def api_plan_doc_status(pid: str, request: Request):
    """批准 / 丢弃 / 完成。状态机：draft→approved→done，或 draft→dropped。"""
    from . import workspaces as wsm
    try:
        body = await request.json()
    except Exception:
        body = {}
    st = (body or {}).get("status") or ""
    if st not in ("draft", "approved", "done", "dropped"):
        return {"ok": False, "error": "状态只能是 draft/approved/done/dropped"}
    con = store.connect()
    try:
        d = wsm.plan_doc_set_status(con, pid, st)
        return {"ok": bool(d), "doc": d, "error": "" if d else "没有这份计划"}
    finally:
        con.close()


@app.post("/api/tool/{name}")
async def api_tool(name: str, request: Request):
    """跑一个工具（非流式）。    tools.call 是**同步**的，而且很多工具本来就要跑好几秒（explain_coverage 实测
    6–7 秒、intake_pick 核课要几十秒）。直接在 async 里调它，整个事件循环在这几秒里
    一个请求都发不出去：实测那 6.2 秒里 /api/health 全部排在 6.3 秒才回，页面
    看起来就是「整站卡死」。所以丢进线程池 —— 一条慢工具只该占住它自己那条连接。
    """
    try:
        body = await request.json()
    except Exception:
        body = {}
    args = body.get("args") or {}
    confirmed = bool(body.get("confirm"))
    return await run_in_threadpool(tools.call, name, args, confirmed=confirmed)


@app.post("/api/tool/{name}/run")
async def api_tool_run(name: str, request: Request):
    """跑一个工具，**把过程推出来**（SSE）。

    为什么非要有这条：卡片上的按钮原来是一次静默 callTool —— 点下去界面只有
    「执行中…」三个字，而 intake_pick 要真跑三十秒核六门课。人盯着一动不动的字，
    除了「是不是卡了」没别的可判断。这里把开始 / 中间每一步 / 结果都推出去，
    界面照着画成一条时间线：调了什么、核到第几条、跑了几秒、成没成。

    事件：
      {t:"start", tool, desc, args}          开跑
      {t:"step",  msg, n, total}             中间一步（工具自己 tick 出来的）
      {t:"end",   ok, ms, data, error}       结束，data 是工具原样的回执
    """
    try:
        body = await request.json()
    except Exception:
        body = {}
    args = body.get("args") or {}
    confirmed = bool(body.get("confirm"))
    ent = tools.REGISTRY.get(name) or {}

    def _gen():
        import queue as _q
        import threading as _th

        q = _q.Queue()
        box = {}

        def work():
            try:
                r = tools.call(name, args, confirmed=confirmed,
                               progress=lambda d: q.put({"t": "step", **d}))
                box["r"] = r
            except Exception as e:
                import traceback
                traceback.print_exc()
                box["r"] = {"ok": False, "error": "工具炸了：%s" % str(e)[:200], "data": {}}

            q.put({"__end__": True})

        yield "data: " + json.dumps({"t": "start", "tool": name,
                                     "desc": ent.get("desc") or "",
                                     "perm": ent.get("perm") or "",
                                     "args": args},
                                    ensure_ascii=False) + "\n\n"
        th = _th.Thread(target=work, daemon=True)
        th.start()
        t0 = time.time()
        while True:
            try:
                ev = q.get(timeout=3)
            except Exception:
                # 工具自己没吭声也别让人干等：报一个「还在跑 + 真过了几秒」。
                # 这不是假进度 —— 秒数是从开跑算到现在的真实时间。
                yield "data: " + json.dumps({"t": "alive",
                                             "sec": int(time.time() - t0)},
                                            ensure_ascii=False) + "\n\n"
                continue
            if ev.get("__end__"):
                break
            yield "data: " + json.dumps(ev, ensure_ascii=False) + "\n\n"

        r = box.get("r") or {"ok": False, "error": "没有结果", "data": {}}
        data = r.get("data") if isinstance(r.get("data"), dict) else {}
        # 只读按钮也要有产出：搜课 / 拉分集 / 排今日 —— 结果得画成卡片，
        # 不能只报一句「调通了」。跟对话里走的是同一个摘要函数，口径一致。
        try:
            ui = agent._ui_of(name, data)
        except Exception:
            ui = None
        slim = dict(data)
        # intake 那类工具会把整份流水线状态塞回来，几十 KB —— 界面用不上，别顺着管子推。
        if len(json.dumps(slim, ensure_ascii=False)) > 8000:
            slim.pop("state", None)
        yield "data: " + json.dumps({"t": "end", "ok": bool(r.get("ok")),
                                     "ms": r.get("ms"), "data": slim,
                                     "ui": ui,
                                     "perm": ent.get("perm") or "",
                                     "error": r.get("error"),
                                     "need_confirm": bool(r.get("need_confirm"))},
                                    ensure_ascii=False) + "\n\n"

    return StreamingResponse(_gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache",
                                      "X-Accel-Buffering": "no"})


@app.post("/api/agent/stop")
async def api_agent_stop():
    """按停正在跑的那一轮：agent 在最近的检查点收口（当前这步跑完就停）。"""
    return agent.request_stop()


@app.post("/api/agent/compact")
async def api_agent_compact(request: Request):
    """上下文压缩开关。body {"on": true/false}，不给就默认打开。

    返回的是真折叠出来的数字（数出来的条数），不是"已优化"这种话。
    """
    try:
        body = await request.json()
    except Exception:
        body = {}
    on = body.get("on")
    if on is None:
        on = True
    return agent.set_compact(bool(on))


_CTX_LIMITS = {"page": 120, "lesson_id": 120, "lesson_title": 120, "chapter": 80,
               "subject_name": 80, "source": 120, "ref": 120,
               "shot_id": 120, "chosen": 16, "subject": 40, "question": 500}


def _sanitize_context(raw):
    """页面上下文白名单 + 截断（≤900 字符），非 dict 忽略。"""
    if not isinstance(raw, dict):
        return None
    out = {}
    for k, lim in _CTX_LIMITS.items():
        if k not in raw:
            continue
        v = raw.get(k)
        if v is None:
            continue
        sv = str(v).strip()
        if not sv:
            continue
        out[k] = sv[:lim]
    if "pos_sec" in raw and raw.get("pos_sec") is not None:
        try:
            ps = float(raw.get("pos_sec"))
            if ps == ps and ps >= 0:          # 非 NaN
                out["pos_sec"] = round(ps, 1)
        except (TypeError, ValueError):
            pass
    if not out:
        return None
    # 总序列化长度 ≤ 900：按字段累加裁剪
    while len(json.dumps(out, ensure_ascii=False)) > 900 and out:
        k = max(out.keys(), key=lambda x: len(str(out[x])))
        v = out[k]
        if isinstance(v, (int, float)):
            out.pop(k, None)
        elif len(str(v)) > 16:
            out[k] = str(v)[:max(8, len(str(v)) // 2)]
        else:
            out.pop(k, None)
    return out or None


@app.post("/api/agent/stream")
async def api_agent_stream(request: Request):
    """流式版 agent_turn。边算边推，前端做打字机。

    用 POST（body 里有 text），所以不能走 EventSource，前端用 fetch + ReadableStream。
    """
    try:
        body = await request.json()
    except Exception:
        body = {}
    text = (body.get("text") or "").strip()
    confirmed = body.get("confirmed") or None
    focus = body.get("focus") or None
    effort = body.get("effort") or None      # low/medium/high；不传就用上次存的那档
    resuming = bool(body.get("resume"))      # 续跑：把上一轮没干完的活接着干
    # 图片：本地路径数组，直接交给模型看（不在本机做 OCR）
    images = body.get("images") or None
    if images is not None and not isinstance(images, list):
        images = [str(images)]
    agent_ctx = _sanitize_context(body.get("context"))

    import queue as _q
    import threading as _th

    def _gen():
        q = _q.Queue()
        done = {}

        # 气泡：这一轮开始就登记（跨工作区要能看见，所以状态在后端）。
        # 这里同时知道「哪个工作区 + 哪个会话 + 什么时候开始」。
        _bid = None
        try:
            from . import bubbles as _bb
            _bid = _bb.start(workspace_id=(store.kv_get("ws.current") or None),
                             session_id=str(store.kv_get("agent.current_session") or "") or None,
                             title=(text or "接着干")[:40] if not resuming else "接着干")
        except Exception:
            _bid = None


        def sink(piece):
            # 两种东西都从这根管子过：模型吐的字（str）和工具轨迹（dict）。
            # 工具轨迹顺手记进气泡：界面上的「调了 N 个工具」就是它
            try:
                if _bid and isinstance(piece, dict) and piece.get('t') in ('tool', 'run'):
                    from . import bubbles as _bb2
                    _bb2.tool(_bid, str(piece.get('n') or piece.get('desc') or '')[:40])
            except Exception as _e:
                _silent.log_squash(__name__, _e)
            # 无脑包成 token 会把轨迹包坏，前端拿到一个既不是字也不是轨迹的东西。
            if isinstance(piece, dict):
                q.put(piece)
            elif piece:
                q.put({"t": "token", "d": piece})

        def work():
            try:
                if resuming:
                    # 续跑不带新话：agent.resume() 自己会把最后那句用户话重放一遍
                    r = agent.resume(sink=sink, effort=effort, context=agent_ctx)
                else:
                    r = agent.turn(text, confirmed=confirmed, focus=focus, sink=sink,
                                   effort=effort, images=images, context=agent_ctx)
                # 气泡收尾：要人答 → heavy（可展开直接回复，D21）；否则 done
                try:
                    from . import bubbles as _bb3
                    if _bid:
                        _ask = (r or {}).get('ask')
                        _pend = (r or {}).get('pending')
                        if _ask:
                            _bb3.need_answer(_bid, (_ask.get('question') or '有件事想问你'), _ask)
                        elif _pend:
                            _bb3.need_answer(_bid, '这一步要改本机：' + str(_pend.get('desc') or _pend.get('tool') or ''), None)
                        else:
                            _bb3.finish(_bid, ok=bool((r or {}).get('ok')),
                                        error=((r or {}).get('error') or None))
                except Exception as _e:
                    _silent.log_squash(__name__, _e)
                done["r"] = r
            except Exception as e:                      # 不让异常把连接掐死
                # 留一份完整堆栈：只回一句「算崩了：xxx」的话，
                # 这种 AttributeError 根本没法定位到是哪一行。
                try:
                    import traceback
                    traceback.print_exc()
                except Exception as _e:
                    _silent.log_squash(__name__, _e)
                done["r"] = {"ok": False, "error": "算崩了：%s" % str(e)[:200]}
                try:
                    from . import bubbles as _bb4
                    if _bid:
                        _bb4.finish(_bid, ok=False, error=str(e)[:80],
                                    title="出错了")
                except Exception as _e:
                    _silent.log_squash(__name__, _e)
            q.put({"__end__": True})

        th = _th.Thread(target=work, daemon=True)
        th.start()
        # 心跳：模型第一片可能要等好几秒，不发点东西浏览器/代理会以为连接死了
        while True:
            try:
                ev = q.get(timeout=12)
            except Exception:
                yield ": ping\n\n"
                continue
            if ev.get("__end__"):
                break
            yield "data: " + json.dumps(ev, ensure_ascii=False) + "\n\n"

        r = done.get("r") or {"ok": False, "error": "没有结果"}
        trace = r.get("trace") or []
        # 工具轨迹已经由 agent 的 sink 实时推过了（每调完一个立刻推一条），
        # 这里不再重复吐 —— 再吐一遍右栏每行会出现两次。
        end = {"t": "end", "ok": bool(r.get("ok")), "text": r.get("text") or "",
               "trace": trace, "pending": r.get("pending"),
               "provider": r.get("provider"), "model": r.get("model"),
               "rounds": r.get("rounds"), "error": r.get("error"),
               # 轮数上限由后端给，前端不再写死 20 —— 上限改了界面得跟着变
               "max_rounds": agent.MAX_ROUND,
               # 这一轮真跑出来的用量（上游没给就没有，界面据此留空）
               "usage": platform_ai.last_usage(),
               # 上下文怎么拼的：折叠几条、留几条、吃紧时有没有收紧（全是数出来的）
               "ctx": context.status(),
               "stopped": bool(r.get("stopped")),
               "note": r.get("note"), "ask": r.get("ask"),
               # 操作卡也必须推出去：漏了它，界面上就只剩那串 JSON
               "card": r.get("card"),
               "context_used": bool(agent_ctx)}
        # 收尾两件事：给会话起名 + 给 4 条下一步建议。
        # 放在这里而不是 turn 里：万一模型慢或失败，也**不拖累主回答** ——
        # 主回答已经完整吐出，这两项拿不到就是空，界面不显示而已。
        try:
            from . import finish as _fin
            _res, _why = _fin.finish_turn_text(text, r.get("text") or "")
            end["suggest"] = _res.get("suggest") or []
            _cur = str(store.kv_get(agent.KV_CUR) or "")
            if _res.get("title") and _cur:
                _fin.apply_title(_cur, _res["title"])
                end["title"] = _res["title"]
        except Exception:
            end["suggest"] = []
        # 计划模式下模型会写计划文档：把它带出去，界面渲染成卡片等人批准。
        # 从这一轮的 trace 里找 plan_doc_write 的结果 —— 不另外查库，
        # 免得把「以前写的旧方案」也翻出来挂到这一轮上。
        try:
            _plans = []
            for _t in (trace or []):
                if not isinstance(_t, dict):
                    continue
                if (_t.get("tool") or "") != "plan_doc_write":
                    continue
                _u = _t.get("ui") or {}
                if _u.get("id"):
                    _plans.append({"id": _u["id"], "title": _u.get("title") or "计划",
                                   "status": _u.get("status") or "draft"})
            if _plans:
                end["plans"] = _plans
        except Exception as _e:
            _silent.log_squash(__name__, _e)


        yield "data: " + json.dumps(end, ensure_ascii=False) + "\n\n"

    return StreamingResponse(_gen(), media_type="text/event-stream", headers={
        "Cache-Control": "no-store, no-transform",
        "X-Accel-Buffering": "no",
        "Connection": "keep-alive",
    })


@app.get("/api/xmind/status")
def api_xmind_status():
    """XMind 云端链路状态：连没连、scope、还有多久过期、token 落在哪。"""
    return xmind.status()


@app.post("/api/xmind/login")
def api_xmind_login():
    """开登录：动态注册 + PKCE，返回官方授权页 URL（同时试着拉起浏览器）。"""
    r = xmind.start_login()
    return r


@app.get("/oauth/xmind/callback")   # 必须跟 xmind.REDIRECT_PATH 一字不差，否则 XMind 跳回来 404
@app.get("/api/xmind/callback")        # 老地址留着兜底：人手工粘进来的可能是这一条
async def api_xmind_callback(request: Request):
    """XMind 授权完跳回来的落点。拿到 code 换 token，然后告诉用户可以关掉这个页。"""
    code = request.query_params.get("code")
    state = request.query_params.get("state")
    err = request.query_params.get("error")
    err_desc = request.query_params.get("error_description") or ""
    if err:
        return HTMLResponse(_xmind_cb_html(False, "XMind 那边没给授权：%s %s" % (err, err_desc)))
    if not code:
        return HTMLResponse(_xmind_cb_html(False, "回调里没有 code"))
    # 换 token 是一次同步外网请求（超时几十秒）。留在事件循环里，
    # 用户点「登录 XMind」的这几秒里整站都发不出请求。
    r = await run_in_threadpool(xmind.finish_login, code, state)
    if r.get("error"):
        return HTMLResponse(_xmind_cb_html(False, r["error"]))
    return HTMLResponse(_xmind_cb_html(True, "已连上 XMind（scope=%s）" % (r.get("scope") or "")))


@app.post("/api/xmind/code")
async def api_xmind_code(request: Request):
    """人工兜底：授权完如果浏览器没跳回来，把回调 URL（或只把 code）粘进来，这里照样换 token。
    redirect_uri 必须是 127.0.0.1 这个本机地址，公网地址 XMind 不给跳。"""
    try:
        body = await request.json()
    except Exception:
        body = {}
    raw = (body.get("url") or body.get("code") or "").strip()
    if not raw:
        return {"ok": False, "error": "没给回调 URL 或 code"}
    code2, state2 = raw, ""
    if "code=" in raw:
        q = urllib.parse.parse_qs(urllib.parse.urlparse(raw).query)
        code2 = (q.get("code") or [""])[0]
        state2 = (q.get("state") or [""])[0]
    # 同 api_xmind_callback：换 token 是同步外网请求，放线程池
    r = await run_in_threadpool(xmind.finish_login, code2, state2)
    if r.get("error"):
        return {"ok": False, "error": r["error"], "detail": r.get("detail") or ""}
    return {"ok": True, "status": xmind.status()}


def _xmind_cb_html(ok, msg):
    color = "#2e9e6b" if ok else "#c0504d"
    return ("<html><body style='font-family:system-ui;padding:40px;background:#faf7f2'>"
            "<div style='max-width:520px;margin:60px auto;background:#fff;border:1px solid #e6e0d6;"
            "border-radius:14px;padding:28px'>"
            "<h2 style='color:%s;margin:0 0 10px'>%s</h2>"
            "<p style='color:#5b5348;line-height:1.7'>%s</p>"
            "<p style='color:#8a8172;font-size:13px'>回到衡文点墨 HARNESS，点「拉 XMind 导图」就能同步。</p>"
            "</div></body></html>" % (color, "连上了" if ok else "没连上", msg))


@app.post("/api/xmind/logout")
def api_xmind_logout():
    """断开：只清本机 token，不动 XMind 云端任何东西。"""
    xmind.clear_token()
    return {"ok": True, "connected": False}


@app.post("/api/tour/pages")
async def api_tour_pages(request: Request):
    """让模型判断「这份方案要巡哪些页」，回结构化 JSON 页名数组。

    ★ 模型没接（ENABLE_LLM=false / 没 key）时**如实回 model:false**，
      前端会回落到关键词规则并在界面上标明「页序是规则推的」——
      绝不假装用了模型，也绝不编一份页清单。
    """
    try:
        body = await request.json()
    except Exception:
        body = {}
    text = str(body.get("text") or "").strip()
    allowed = body.get("allowed")
    if not isinstance(allowed, list):
        allowed = ["home", "today", "classroom", "schedule", "practice", "vocab",
                   "exam", "stats", "courses", "shots", "notesAll"]
    if not text:
        return {"ok": True, "model": False, "pages": [], "reason": "没给方案正文"}

    from . import llm
    ok, why = llm.available()
    if not ok:
        return {"ok": True, "model": False, "pages": [], "reason": why}

    sys_p = (
        "你是工作区巡游规划器。用户给你一份学习方案正文，和一组允许的页面名。\n"
        "只输出一个 JSON 数组，元素是页面名字符串，按阅读顺序排列。\n"
        "不要解释、不要 Markdown、不要输出数组以外的任何字符。\n"
        "只允许用给定列表里的名字，最多 8 个。至少包含 home。\n"
        "允许的页面名：" + ", ".join(str(x) for x in allowed)
    )
    try:
        r = await run_in_threadpool(
            llm.chat, sys_p, "方案正文：\n" + text[:2000],
            None, 300, 20, None)
    except Exception as e:
        return {"ok": True, "model": False, "pages": [], "reason": "模型调用失败：%s" % str(e)[:120]}
    raw = (r or {}).get("text") or ""
    m = re.search(r"\[[\s\S]*?\]", raw)
    if not (r or {}).get("ok") or not m:
        return {"ok": True, "model": False, "pages": [],
                "reason": "模型没回可解析的数组：%s" % (r or {}).get("reason", raw[:80])}
    try:
        pages = json.loads(m.group(0))
    except Exception:
        return {"ok": True, "model": False, "pages": [], "reason": "模型回的不是合法 JSON 数组"}
    if not isinstance(pages, list):
        pages = []
    allow_set = {str(x) for x in allowed}
    clean = [str(p) for p in pages if str(p) in allow_set][:8]
    if "home" not in clean:
        clean.insert(0, "home")
    return {"ok": True, "model": True, "pages": clean,
            "model_name": (r or {}).get("model") or ""}


@app.post("/api/event")
async def api_event(request: Request):
    """前端埋点（看视频的秒数、翻卡、切页）。只收白名单 kind，不收任意结构。"""
    try:
        body = await request.json()
    except Exception:
        body = {}
    kind = str(body.get("kind") or "")
    if kind not in ("play", "page", "word_card", "exam_tick", "search", "note"):
        return JSONResponse({"ok": False, "error": "不接受的 kind"}, status_code=400)
    # 写库是同步 sqlite（要拿锁、要 WAL 落盘）。放线程池：埋点是高频小请求，
    # 卡住事件循环会让「看视频上报秒数」这种请求排队，进而拖慢正在播的那一页。
    await run_in_threadpool(
        store.add_event, kind, body.get("subject"), body.get("lesson_id"),
        body.get("word"), body.get("part"), body.get("qno"),
        None, (body.get("seconds") or 0), body.get("payload"))
    return {"ok": True}


@app.get("/api/progress")
def api_progress():
    """把本机已完成讲次并回旧进度文件（先备份）。这是管理动作，不是页面数据。"""
    return tools.sync_progress_file()


MEDIA_TYPES = {
    ".mp4": "video/mp4", ".m4a": "audio/mp4", ".mp3": "audio/mpeg",
    ".pdf": "application/pdf", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
    ".png": "image/png", ".json": "application/json", ".txt": "text/plain",
}


# 词条素材（百词斩配图 / 变形图）落在 data/cache/word，由服务代理出去：
# 直接把 CDN 地址写进 <img> 会被 CDN 挡（它认 UA 和 Referer），所以先在服务端拉下来。
# 注意：这条必须定义在 /media/{rel:path} 之前，否则会被那条通配路由吃掉。
_WORD_ASSET_TYPES = {
    ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
    ".webp": "image/webp", ".dat": "audio/mpeg", ".mp3": "audio/mpeg",
    ".m4a": "audio/mp4",
}


@app.get("/media/word/{name}")
def word_asset(name: str):
    """只放行 data/cache/word 下的白名单扩展名文件，文件名不许带路径分隔符。"""
    if "/" in name or "\\" in name or ".." in name:
        raise HTTPException(status_code=400, detail="非法文件名")
    ext = os.path.splitext(name)[1].lower()
    if ext not in _WORD_ASSET_TYPES:
        raise HTTPException(status_code=403, detail="不允许的素材类型: %s" % ext)
    path = os.path.join(config.APP_DATA_DIR, "cache", "word", name)
    if not os.path.exists(path):
        raise HTTPException(status_code=404, detail="素材不存在: %s" % name)
    return FileResponse(path, media_type=_WORD_ASSET_TYPES[ext], headers={
        "Cache-Control": "public, max-age=604800",
    })


@app.get("/media/{rel:path}")
def media(rel: str):
    """本机课程文件（视频 / 音频 / 讲义 PDF）。只允许白名单扩展名，且锁在项目根目录内。"""
    try:
        path = tools.safe_media_path(rel)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    ext = os.path.splitext(path)[1].lower()
    if ext not in MEDIA_TYPES:
        raise HTTPException(status_code=403, detail="这个扩展名不允许通过服务读取: %s" % ext)
    if not os.path.exists(path):
        raise HTTPException(status_code=404, detail="文件不存在: %s" % rel)
    stat = os.stat(path)
    return FileResponse(path, media_type=MEDIA_TYPES[ext], headers={
        "Accept-Ranges": "bytes",
        "Content-Length": str(stat.st_size),
        "Cache-Control": "no-cache",
    })


# ---------------------------------------------------------------- 前端
_APP_DIST = os.path.join(config.WEB_DIR, "app-dist")

if os.path.isdir(_APP_DIST):
    app.mount("/app/assets", StaticFiles(directory=os.path.join(_APP_DIST, "assets")), name="app-assets")

    # haloflux 官方项目原样挂出来（web/halo/lab.html）。
    # 必须挂在 /app/{rel} 之前 —— 那个兜底路由会把一切路径都返回 index.html，
    # 挂晚了就永远拿不到真正的 lab.html。
    _HALO_DIR = os.path.join(config.WEB_DIR, "halo")
    if os.path.isdir(_HALO_DIR):
        app.mount("/app/halo", StaticFiles(directory=_HALO_DIR, html=True), name="halo")

    @app.get("/app", include_in_schema=False)
    @app.get("/app/{rel:path}", include_in_schema=False)
    def react_app(rel: str = ""):
        """前端静态入口。

        默认入口 `/app`、`/app/` 重定向到 v16 正式界面 `/app/v16.html`；
        构建产物里的独立入口/静态文件（v16.html、replica.html、v16/ 下嵌入页等）
        路径真实存在就直接送该文件；旧 React 界面仍保留在 `/app/index.html`，
        老的三件套（web/index.html + app.js/app.css）仍挂在 `/old/`。
        """
        idx = os.path.join(_APP_DIST, "index.html")
        if not os.path.exists(idx):
            raise HTTPException(status_code=404, detail="还没构建 React 前端：cd app && npm run build")
        if not rel:
            v16 = os.path.join(_APP_DIST, "v16.html")
            if os.path.isfile(v16):
                return RedirectResponse(url="/app/v16.html", status_code=302)
            return FileResponse(idx, headers={"Cache-Control": "no-store, must-revalidate"})
        target = os.path.normpath(os.path.join(_APP_DIST, rel))
        if target.startswith(_APP_DIST + os.sep) and os.path.isfile(target):
            return FileResponse(target, headers={"Cache-Control": "no-store, must-revalidate"})
        return FileResponse(idx, headers={"Cache-Control": "no-store, must-revalidate"})

app.mount("/img", StaticFiles(directory=os.path.join(config.WEB_DIR, "img")), name="img")

_OLD_HEADERS = {"Cache-Control": "no-store, must-revalidate"}


# 老界面原本把静态件挂在根上（/app.css 之类）。新版占了根，这里把裸路径
# 重定向到 /old/ 底下那份，免得旧书签或浏览器缓存拿到 404 白屏。
@app.get("/app.css", include_in_schema=False)
@app.get("/app.js", include_in_schema=False)
@app.get("/canvas.css", include_in_schema=False)
@app.get("/canvas.js", include_in_schema=False)
def old_root_asset(request: Request):
    return RedirectResponse(url="/old" + request.url.path, status_code=307)


# ---- 老界面（三件套 + 画布）：整套挪到 /old 底下，随时能回看对照 ----
# 具体的必须先注册，否则会被末尾的 /old/{rel:path} 吃掉。
@app.get("/old/app.css", include_in_schema=False)
def old_css():
    return FileResponse(os.path.join(config.WEB_DIR, "app.css"), media_type="text/css",
                        headers=_OLD_HEADERS)


@app.get("/old/app.js", include_in_schema=False)
def old_js():
    return FileResponse(os.path.join(config.WEB_DIR, "app.js"),
                        media_type="application/javascript", headers=_OLD_HEADERS)


@app.get("/old/canvas.css", include_in_schema=False)
def old_canvas_css():
    return FileResponse(os.path.join(config.WEB_DIR, "canvas.css"), media_type="text/css",
                        headers=_OLD_HEADERS)


@app.get("/old/canvas.js", include_in_schema=False)
def old_canvas_js():
    return FileResponse(os.path.join(config.WEB_DIR, "canvas.js"),
                        media_type="application/javascript", headers=_OLD_HEADERS)


app.mount("/old/img", StaticFiles(directory=os.path.join(config.WEB_DIR, "img")), name="old-img")


@app.get("/old", include_in_schema=False)
@app.get("/old/{rel:path}", include_in_schema=False)
def old_app(rel: str = ""):
    return FileResponse(os.path.join(config.WEB_DIR, "index.html"), headers=_OLD_HEADERS)


# ---- 默认入口：根路径跳到 v16 正式界面；旧界面保留 /old 与 /app/index.html ----
@app.get("/", include_in_schema=False)
def index():
    v16 = os.path.join(_APP_DIST, "v16.html")
    if os.path.exists(v16):
        return RedirectResponse(url="/app/v16.html", status_code=302)
    idx = os.path.join(_APP_DIST, "index.html")
    if not os.path.exists(idx):
        return PlainTextResponse(
            "还没构建 React 前端：cd app && npm run build\n"
            "老界面临时入口：http://127.0.0.1:%d/old" % config.PORT,
            status_code=404)
    return FileResponse(idx, headers=_OLD_HEADERS)


_SHOT_MIME = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
              ".webp": "image/webp", ".gif": "image/gif"}
# 缩略图能生成的源：gif 不进（动图缩成静帧会把「这是会动的」这一点也吃掉）
_SHOT_THUMB_SRC = (".png", ".jpg", ".jpeg", ".webp", ".bmp")
_THUMB_DIR = os.path.join(config.APP_DATA_DIR, "thumbs")


def _shot_path(rel):
    """把截图库的相对路径还原成绝对路径，锁死在 data/shots 内。

    单独抽出来是因为 /shots/ 和 /shots/thumb/ 必须用**同一把锁**：
    两条路由各写一份校验，早晚会有一份先被改松，而松的那份不报错、
    只会在某天让人从盘上读到不该读的文件。
    """
    root = os.path.abspath(os.path.join(config.APP_DATA_DIR, "shots"))
    p = os.path.abspath(os.path.join(root, str(rel or "").replace("\\", "/")))
    if not p.startswith(root + os.sep):
        raise HTTPException(status_code=400, detail="路径越界")
    return p


def _thumb_key(rel, w, src_stat):
    """缩略图缓存键：原图相对路径 + 宽度 + mtime + size。

    为什么不只用 mtime：同一秒里覆盖一张图很常见（截帧连着存两帧），
    mtime 秒级精度不够就永远不重建，界面一直显示上一张。
    带上 size 就把绝大多数「同一秒内换了内容」的情况分开了。
    """
    key = "%s|%d|%d|%d" % (rel.replace("\\", "/").lstrip("/"), int(w),
                           int(src_stat.st_mtime), int(src_stat.st_size))
    return hashlib.sha1(key.encode("utf-8")).hexdigest()


def _thumb_cached(key):
    """缓存里已经有的那一份（webp 优先，Pillow 没编 webp 时是 jpg）。"""
    for ext, mt in ((".webp", "image/webp"), (".jpg", "image/jpeg")):
        p = os.path.join(_THUMB_DIR, key + ext)
        if os.path.exists(p):
            return p, mt
    return None, None


def _make_thumb(src, key, w):
    """按宽 w 等比缩一张 WebP（Pillow 没编 webp 就退 JPEG），返回 (路径, media_type)。

    先写到临时文件再 os.replace：并发的两个请求同时进来了，
    一个读到的绝不能是另一个写了一半的文件（半张图在界面上就是灰块）。
    任何一步失败就抛 —— 由调用方退回原图，绝不在这里吞掉异常凑一张空白图：
    「有张图但糊成一片」比 404 更难查。
    """
    from PIL import Image
    os.makedirs(_THUMB_DIR, exist_ok=True)
    with Image.open(src) as im:
        im.load()
        # 只缩不放：原图本来就比 w 窄时按原样存，放大出来的糊图不如不给
        if im.width > w:
            h = max(1, int(round(im.height * (w / float(im.width)))))
            im = im.resize((w, h), Image.LANCZOS)
        if im.mode not in ("RGB", "RGBA"):
            im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
        tmp = os.path.join(_THUMB_DIR, key + ".part")
        try:
            im.save(tmp, "WEBP", quality=82, method=4)
            final = os.path.join(_THUMB_DIR, key + ".webp")
            os.replace(tmp, final)
            return final, "image/webp"
        except (KeyError, OSError, ValueError):
            try:
                os.remove(tmp)
            except OSError as _e:
                _silent.log_squash(__name__, _e)
            jpg = os.path.join(_THUMB_DIR, key + ".jpg")
            if im.mode == "RGBA":
                bg = Image.new("RGB", im.size, (255, 255, 255))
                bg.paste(im, mask=im.split()[-1])
                im = bg
            im.save(jpg, "JPEG", quality=82)
            return jpg, "image/jpeg"


@app.get("/shots/thumb/{rel:path}")
def shots_thumb(rel: str, w: int = 480):
    """截图缩略图：原图按宽等比缩，落 data/thumbs 缓存。

    为什么非要有这条：121 张原图平均 35KB，一屏 45 张就是 2.3MB 的原图解码量，
    列表页滑动像幻灯片。缩略图只读一次原图，之后都是 4–8KB 的静态文件。

    Pillow 不在、图坏了、磁盘写不进去 —— 一律退回原图，绝不 500：
    缩略图是加速手段，不是功能本身；为了它让整个截图库打不开是本末倒置。
    """
    w = int(w or 480)
    w = max(64, min(1280, w))            # 夹住上下界：w=1 会生成一堆没用的文件
    p = _shot_path(rel)
    ext = os.path.splitext(p)[1].lower()
    if ext not in _SHOT_MIME:
        raise HTTPException(status_code=403, detail="截图库只放图片")
    if not os.path.isfile(p):
        raise HTTPException(status_code=404, detail="截图不存在: %s" % rel)
    if ext not in _SHOT_THUMB_SRC:
        # gif 之类不做缩略：直接给原图（还是能显示，只是没变小）
        return FileResponse(p, media_type=_SHOT_MIME[ext], headers={
            "Cache-Control": "public, max-age=2592000"})
    try:
        key = _thumb_key(rel, w, os.stat(p))
    except OSError as e:
        # 刚刚还在，取 stat 时没了（另一处正在清盘）：老实用原图路径去报错
        raise HTTPException(status_code=404, detail="截图不存在: %s（%s）" % (rel, e))
    dst, mime = _thumb_cached(key)
    if not dst:
        try:
            dst, mime = _make_thumb(p, key, w)
        except ImportError:
            return FileResponse(p, media_type=_SHOT_MIME[ext], headers={
                "Cache-Control": "public, max-age=2592000",
                "X-Thumb-Fallback": "no-pillow"})
        except Exception as e:
            # 解码失败 / 目录写不进去 / 格式不认识 —— 当缩略图这条路不存在，退回原图。
            # 头里留一句原因：出来查的时候不用猜是「没生成」还是「生成了但错了」。
            return FileResponse(p, media_type=_SHOT_MIME[ext], headers={
                "Cache-Control": "public, max-age=2592000",
                # 头值只能是 latin-1，Pillow 的报错偶尔带中文/特殊字符，
                # 直接塞进去会让「退回原图」这件事本身变成 500 —— 那就白兜底了
                "X-Thumb-Fallback": "failed: " + str(e)[:80].encode(
                    "ascii", "replace").decode("ascii")})
    return FileResponse(dst, media_type=mime, headers={
        "Cache-Control": "public, max-age=2592000"})


@app.get("/shots/{rel:path}")
def shots_static(rel: str):
    """截图库里的图。锁死在 data/shots 内，任何 ../ 都出不去；
    截图是本机自己截的，不会变，所以给一天缓存，不跟其它静态文件那样 no-store。"""
    p = _shot_path(rel)
    ext = os.path.splitext(p)[1].lower()
    mime = _SHOT_MIME.get(ext)
    if not mime:
        raise HTTPException(status_code=403, detail="截图库只放图片")
    if not os.path.exists(p):
        raise HTTPException(status_code=404, detail="截图不存在: %s" % rel)
    return FileResponse(p, media_type=mime,
                        headers={"Cache-Control": "public, max-age=86400"})


@app.get("/assets/{name}")
def assets_static(name: str):
    """本机画布的图片资产（data/assets/）。文件名是哈希，不存在子目录。"""
    root = os.path.abspath(os.path.join(config.APP_DATA_DIR, "assets"))
    p = os.path.abspath(os.path.join(root, os.path.basename(name)))
    ext = os.path.splitext(p)[1].lower()
    mime = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
            ".webp": "image/webp", ".gif": "image/gif"}.get(ext)
    if not mime:
        raise HTTPException(status_code=403, detail="资产目录只放图片")
    if not os.path.exists(p):
        raise HTTPException(status_code=404, detail="资产不存在: %s" % name)
    return FileResponse(p, media_type=mime,
                        headers={"Cache-Control": "public, max-age=86400"})


@app.get("/noteimg/{src}")
def noteimg_static(src: str, p: str = ""):
    """外部笔记里的图，引用式预览（开发文档 6.1）：永远读原文件，不拷贝。

    p 是相对该笔记文件夹根的路径。路径必须落在配置的文件夹里出不去，
    只认图片扩展名。外部文件被删/改名时这里 404 —— 画布上显示破图，
    这就是「引用式」说清楚的代价，缓存缩略图是另一回事（data/thumbs，未做）。
    """
    if not p:
        raise HTTPException(status_code=400, detail="缺图片相对路径 ?p=")
    cfgp = notesrc.get_cfg(src).get("path")
    base = os.path.abspath(notesrc._expand(cfgp)) if cfgp else None
    # 配置的路径可能是单个 .md 文件 —— 相对引用是相对它所在的文件夹
    if base and os.path.isfile(base):
        base = os.path.dirname(base)
    if not base or not os.path.isdir(base):
        raise HTTPException(status_code=404, detail="%s 还没配文件夹" % src)
    q = os.path.abspath(os.path.join(base, p.replace("\\", "/")))
    if not q.startswith(base + os.sep):
        raise HTTPException(status_code=400, detail="路径越界")
    ext = os.path.splitext(q)[1].lower()
    mime = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
            ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml"}.get(ext)
    if not mime:
        raise HTTPException(status_code=403, detail="只代理图片文件")
    if not os.path.isfile(q):
        raise HTTPException(status_code=404, detail="原文件不在了: %s" % p)
    return FileResponse(q, media_type=mime,
                        headers={"Cache-Control": "public, max-age=3600"})


# ---------------------------------------------------------------- 视频代理
#
# 把 B 站直链挡在本机这一层后面，前端只认 /stream/<lesson_id>：
#   · 直链带签名、约 2 小时过期 —— 交给前端就是个会烂的地址
#   · 直链必须带 Referer: https://www.bilibili.com/ 才给流量，浏览器里带不了
#   · dash（1080P 只有 dash）音视频分离，得合流
#
# 合流为什么不在管道里做：ffmpeg 的 -headers 只对紧跟其后的第一个 -i 生效，
# 第二个输入照样 403（实测：server returned 403 Forbidden）。所以先把两条轨
# 落到本地缓存，再从本地文件合流 —— 顺带把「同一讲反复打开」变成零下载。
#
# 拖进度条必须能拖：合流产物是整个缓存文件，用 Range 回 206 + Content-Range。
# 不做这个，浏览器会把整个输出当直播流，进度条根本动不了。

_UP_HEADERS = {"Referer": "https://www.bilibili.com/",
               "User-Agent": ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                              "AppleWebKit/537.36 (KHTML, like Gecko) "
                              "Chrome/120.0.0.0 Safari/537.36")}
# 合流 / 缓存 / 预热队列都在 server/streamer.py：这里只管 HTTP 这一层。
# 以前「点播放才开始合」是本文件的一部分，现在合流能提前在后台跑，
# 逻辑挪走之后这一层只剩「有缓存就发、没有就合、合完发」。


@app.get("/stream/{lesson_id}")
async def stream_lesson(lesson_id: str, request: Request, q: int = 0):
    """本讲的播放文件。local 直接跳 /media；dash 先合流再当本地文件发。

    q 不传就跟用户在设置里选的那一档（play.qn）；都没有才 720P。
    """
    sub, les, bvid, pg = tools._lesson_point(lesson_id)
    if not les:
        raise HTTPException(status_code=404, detail="本机没有这一讲：%s" % lesson_id)
    if les.get("local"):
        return RedirectResponse("/media/" + str(les["local"]).lstrip("/"), status_code=302)
    if not bvid:
        raise HTTPException(status_code=404, detail="这一讲没记 B 站号，播不了")

    qq = int(q or 0) or int(store.kv_get("play.qn") or 0) or 64
    # 缓存里降级找：1080 没合过但 480 合过，就别再合一遍
    path, size, qq = streamer.ready_any(lesson_id, qq)

    if not path:
        pgs, err = bili.pages(bvid)
        if err:
            raise HTTPException(status_code=502, detail="取分集目录失败：" + err)
        hit = next((x for x in pgs if int(x.get("page") or 0) == pg), None)
        if not hit:
            raise HTTPException(status_code=404, detail="这个 bvid 上没有第 %d P" % pg)
        cookie = tools._bili_cookie()
        exe = ffmpeg.find_ffmpeg()
        if exe:
            # 有 ffmpeg：先要 dash（能到 1080P）；登录态失效再退免登录 480P
            tr, err = bili.track_url(bvid, hit["cid"], qq, cookie=cookie)
            if err or tr.get("kind") != "dash":
                tr, err = bili.track_url(bvid, hit["cid"], 32, cookie=None)
        else:
            # 没有 ffmpeg（目标机器常见）：直接要 480P 单文件 durl，浏览器可直接播，不需要合流
            want = min(qq, 64 if cookie else 32)
            tr, err = bili.track_url(bvid, hit["cid"], want, cookie=cookie, force_durl=True)
            if err and cookie:
                tr, err = bili.track_url(bvid, hit["cid"], 32, cookie=None, force_durl=True)
        if not err and tr.get("kind") == "dash" and not exe:
            tr2, err2 = bili.track_url(bvid, hit["cid"], 32, cookie=None, force_durl=True)
            if not err2 and tr2 and tr2.get("kind") == "durl":
                tr = tr2
            else:
                err = err2 or "没有 ffmpeg，480P 单文件直连也取不到"
        if err:
            raise HTTPException(status_code=502, detail=err)
        if tr.get("kind") == "durl":
            # 单文件，不用合流，直接回源透传
            rng = request.headers.get("range")
            try:
                up = _upstream_durl(tr["url"], rng)
            except Exception as e:
                bili.clear_play_cache()
                raise HTTPException(status_code=502, detail="回源失败（%s）" % str(e)[:80])
            hdr = {"Accept-Ranges": "bytes", "Cache-Control": "no-store"}
            for k, v in (("Content-Length", "content-length"), ("Content-Range", "content-range")):
                if up.headers.get(v):
                    hdr[k] = up.headers.get(v)

            def gen_durl():
                try:
                    while True:
                        chunk = up.read(65536)
                        if not chunk:
                            break
                        yield chunk
                finally:
                    up.close()

            return StreamingResponse(gen_durl(), status_code=206 if rng else 200,
                                     media_type="video/mp4", headers=hdr)
        if not ffmpeg.find_ffmpeg():
            raise HTTPException(status_code=502, detail=ffmpeg.hint())
        # 合流走 streamer.ensure：同一讲有锁 —— 后台正在合这一讲时这里等它做完，
        # 不会再下一次、也不会两个 ffmpeg 抢着写同一个临时文件。
        try:
            path = await asyncio.get_event_loop().run_in_executor(
                None, streamer.ensure, lesson_id, tr.get("quality") or qq, tr)
        except Exception as e:
            raise HTTPException(status_code=502, detail="合流失败：%s" % str(e)[:160])
        if not path:
            raise HTTPException(status_code=502, detail="这一讲合不出能播的文件")
        size = os.path.getsize(path)

    # 播放即「这条还在用」：缓存满了按 mtime 清最老的，正在看的不能被清。
    try:
        os.utime(path)
    except OSError as _e:
        _silent.log_squash(__name__, _e)
    return _send_range(path, size, request)


def _upstream_durl(url, rng=None):
    req = urllib.request.Request(url, headers={**_UP_HEADERS, **({"Range": rng} if rng else {})})
    return urllib.request.urlopen(req, timeout=20)


def _send_range(path, size, request):
    """按 Range 发本地文件。拖进度条全靠这里。"""
    rng = request.headers.get("range")
    hdr = {"Accept-Ranges": "bytes", "Cache-Control": "no-store"}
    if not rng:
        def gen_all():
            with open(path, "rb") as f:
                while True:
                    chunk = f.read(262144)
                    if not chunk:
                        break
                    yield chunk
        hdr["Content-Length"] = str(size)
        return StreamingResponse(gen_all(), media_type="video/mp4", headers=hdr)

    m = re.match(r"bytes=(\d*)-(\d*)", rng)
    if not m:
        raise HTTPException(status_code=416, detail="Range 读不出来")
    a = int(m.group(1)) if m.group(1) else 0
    b = int(m.group(2)) if m.group(2) else size - 1
    a = max(0, min(a, size - 1))
    b = max(a, min(b, size - 1))
    n = b - a + 1
    hdr.update({"Content-Range": "bytes %d-%d/%d" % (a, b, size),
                "Content-Length": str(n)})

    def gen_part():
        with open(path, "rb") as f:
            f.seek(a)
            left = n
            while left > 0:
                chunk = f.read(min(262144, left))
                if not chunk:
                    break
                left -= len(chunk)
                yield chunk

    return StreamingResponse(gen_part(), status_code=206, media_type="video/mp4", headers=hdr)


@app.get("/api/nav/current")
def api_nav_current():
    """读当前工作区的侧边栏配置；没生成过就回默认全量。"""
    from . import nav
    return nav.current()


@app.post("/api/nav/generate")
async def api_nav_generate(request: Request):
    """写一句需求 → WorkBuddy 生成侧边栏入口 → 双重过滤 → 落库。

    模型调用是同步阻塞的（platform_ai.chat），放线程池，别卡住事件循环。
    """
    try:
        body = await request.json()
    except Exception:
        body = {}
    from . import nav
    text = str(body.get("text") or "")
    return await run_in_threadpool(nav.generate, text)


@app.get("/favicon.ico")
def favicon():
    return PlainTextResponse("", status_code=204)


# v16 新增接口（N1–N14 + W1）：直接注册，导入失败就让启动失败（不静默 404）
from . import v16api as _v16api
app.include_router(_v16api.router)


def _open_browser(url: str):
    """服务起来后开一次浏览器（只有明确要开的时候才开）。开不了就算了，不该因为这事起不来服务。"""
    try:
        import threading, webbrowser
        threading.Timer(1.2, lambda: webbrowser.open(url)).start()
    except Exception as _e:
        _silent.log_squash(__name__, _e)


def _warm_kb():
    """后台预热语义检索的编码模型。

    不预热的下场：第一次搜要等 8–15 秒加载模型，用户以为「搜索坏了」。
    预热多占约 100MB 内存，换来第一次搜就是毫秒级 —— 这笔账划算。
    起在守护线程里、延后几秒，别跟启动抢 IO；预热失败也不影响服务
    （真用到的时候 kb 会自己再试一次，并把原因说出来）。
    """
    try:
        import time as _t
        _t.sleep(3)
        from . import kb
        r = kb.available()
        print("语义检索预热：%s" % ("就绪，%d 维" % (r.get("dim") or 0) if r.get("ok")
                                 else (r.get("why") or "不可用")))
    except Exception as _e:
        _silent.log_squash(__name__, _e)


def _quiet_loop():
    """Windows 上 asyncio 的已知噪音：客户端（浏览器/探针）突然断开时，
    proactor 在 `_call_connection_lost` 里对已关闭的 socket 再 shutdown 一次，
    抛 ConnectionResetError。这跟业务无关，但它会顺着事件循环冒到顶层把进程带走
    —— 实测 2026-10-30：跑完一次探针，服务自己没了。所以在这一层吃掉它。
    """
    loop = asyncio.new_event_loop()

    def handler(l, ctx):
        exc = ctx.get("exception")
        if isinstance(exc, (ConnectionResetError, ConnectionAbortedError, BrokenPipeError)):
            return
        l.default_exception_handler(ctx)

    loop.set_exception_handler(handler)
    return loop


def main():
    import threading
    import uvicorn
    root_url = "http://%s:%d/" % (config.HOST, config.PORT)
    v16_url = "http://%s:%d/app/v16.html" % (config.HOST, config.PORT)
    print("衡文点墨 HARNESS → %s" % v16_url)
    print("（旧界面还在：%sold；旧 React 入口：%sapp/index.html）" % (root_url, root_url))
    # 默认不开浏览器：自动化跑测试、起后台服务的时候，突然弹窗会把人从正在干的事上打断。
    # 要开就明确说 —— start.bat 会设 SD_OPEN_BROWSER=1，双击启动照旧弹。
    if os.environ.get("SD_OPEN_BROWSER") == "1":
        _open_browser(v16_url)
    threading.Thread(target=_warm_kb, daemon=True, name="kb-warm").start()
    srv = uvicorn.Server(uvicorn.Config(app, host=config.HOST, port=config.PORT,
                                        log_level="warning"))
    try:
        asyncio.run(srv.serve(), loop_factory=_quiet_loop)
    except TypeError:          # 老 Python 没有 loop_factory，退回默认跑法
        uvicorn.run(app, host=config.HOST, port=config.PORT, log_level="warning")


if __name__ == "__main__":
    main()
