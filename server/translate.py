# -*- coding: utf-8 -*-
"""衡文点墨 HARNESS · 免费翻译（不依赖模型 Key）。

为什么单独一层：
  - 用户要求翻译是「AI 共有能力」，不只是讲题页按钮：所有 AI 页面都要能调。
  - 用免费的 MyMemory 接口（实测本机可直连；Google gtx 在当前网络超时）。
  - 长材料按段落/句子切块，保留换行；有内存缓存，重复翻译不重复打接口。
  - 失败就如实返回错误，不编译文；模型仍可自行翻译，不会卡死。

对外：
  translate_text(text, target=None, source=None) -> dict
  detect_target(text) / detect_source(text, target)
"""
from __future__ import annotations

import concurrent.futures
import re
import threading
import urllib.parse
import urllib.request

MYMEMORY_URL = "https://api.mymemory.translated.net/get"
MAX_CHARS = 12000
CHUNK_CHARS = 420          # MyMemory 单次上限 500 字节，留余量给 URL 编码
TIMEOUT = 14

_CACHE: dict[tuple[str, str, str], str] = {}
_CACHE_ORDER: list[tuple[str, str, str]] = []
_CACHE_MAX = 240
_LOCK = threading.Lock()


def _cjk_ratio(text: str) -> float:
    s = re.sub(r"\s+", "", str(text or ""))
    if not s:
        return 0.0
    n = sum(1 for ch in s if "\u4e00" <= ch <= "\u9fff")
    return n / float(len(s))


def detect_target(text: str) -> str:
    """默认方向：中文内容译成英文，其他内容译成简体中文。"""
    return "en" if _cjk_ratio(text) >= 0.22 else "zh-CN"


def detect_source(text: str, target: str) -> str:
    if target == "en":
        return "zh-CN"
    return "en"


def _cache_get(key):
    with _LOCK:
        return _CACHE.get(key)


def _cache_put(key, val):
    with _LOCK:
        if key not in _CACHE and len(_CACHE_ORDER) >= _CACHE_MAX:
            old = _CACHE_ORDER.pop(0)
            _CACHE.pop(old, None)
        if key not in _CACHE:
            _CACHE_ORDER.append(key)
        _CACHE[key] = val


def _split_chunks(text: str) -> list[str]:
    """按行/句切块，尽量保持原文换行与标点，不把一个句子拦腰截断。"""
    text = str(text or "").replace("\r\n", "\n").replace("\r", "\n")
    out: list[str] = []
    for line in text.split("\n"):
        if not line.strip():
            out.append("\n")
            continue
        if len(line) <= CHUNK_CHARS:
            out.append(line)
            continue
        # 先按句末标点切，再合并到块上限
        pieces = re.split(r"(?<=[.!?。！？;；])\s*", line)
        buf = ""
        for p in pieces:
            if not p:
                continue
            if len(p) > CHUNK_CHARS:
                if buf:
                    out.append(buf)
                    buf = ""
                # 超长无标点片段硬切
                for i in range(0, len(p), CHUNK_CHARS):
                    out.append(p[i:i + CHUNK_CHARS])
                continue
            if len(buf) + len(p) + 1 <= CHUNK_CHARS:
                buf = (buf + " " + p).strip() if buf else p
            else:
                if buf:
                    out.append(buf)
                buf = p
        if buf:
            out.append(buf)
    return out


def _my_translate(q: str, source: str, target: str) -> str:
    langpair = "%s|%s" % (source, target)
    params = urllib.parse.urlencode({"q": q, "langpair": langpair})
    req = urllib.request.Request(
        MYMEMORY_URL + "?" + params,
        headers={
            "User-Agent": "HengwenDianmo/1.0 (local study app; free translation)",
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
        raw = resp.read().decode("utf-8", errors="replace")
    import json
    data = json.loads(raw)
    if not isinstance(data, dict):
        raise RuntimeError("翻译接口返回格式不对")
    if data.get("quotaFinished"):
        raise RuntimeError("免费翻译额度已用完，请稍后再试")
    status = data.get("responseStatus")
    if status is not None and str(status) not in ("200", "403"):
        raise RuntimeError("翻译接口返回 %s" % status)
    rd = data.get("responseData") or {}
    txt = rd.get("translatedText") if isinstance(rd, dict) else ""
    txt = str(txt or "").strip()
    if not txt or txt.upper().startswith("MYMEMORY WARNING") or "QUERY LENGTH LIMIT" in txt.upper():
        raise RuntimeError(txt or "翻译接口没有返回译文")
    # MyMemory 偶尔把 HTML 实体带回来
    import html
    return html.unescape(txt)


def _translate_chunk(q: str, source: str, target: str) -> str:
    key = (q, source, target)
    hit = _cache_get(key)
    if hit is not None:
        return hit
    txt = _my_translate(q, source, target)
    _cache_put(key, txt)
    return txt


def translate_text(text=None, target=None, source=None) -> dict:
    """翻译一段文本。返回 dict（ok / translation / text / target / source / chunks / chars / provider）。"""
    raw = str(text or "").strip()
    if not raw:
        return {"ok": False, "error": "没有要翻译的文字", "translation": "", "text": ""}
    if len(raw) > MAX_CHARS:
        raw = raw[:MAX_CHARS]
    tgt = str(target or "").strip() or detect_target(raw)
    # 常见别名归一
    alias = {"zh": "zh-CN", "zh-cn": "zh-CN", "zh_CN": "zh-CN", "cn": "zh-CN",
             "chinese": "zh-CN", "中文": "zh-CN", "en-us": "en", "en": "en",
             "english": "en", "英文": "en"}
    tgt = alias.get(tgt.lower(), tgt)
    src = str(source or "").strip() or detect_source(raw, tgt)
    if src.lower() in ("auto", "detect"):
        src = detect_source(raw, tgt)
    src = alias.get(src.lower(), src)
    if src == tgt:
        return {"ok": True, "translation": raw, "text": raw, "source": src, "target": tgt,
                "chunks": 1, "chars": len(raw), "provider": "noop", "note": "源语言和目标语言相同"}
    chunks = _split_chunks(raw)
    # 纯换行块不请求接口
    work_idx = [i for i, c in enumerate(chunks) if c.strip()]
    if not work_idx:
        return {"ok": True, "translation": raw, "text": raw, "source": src, "target": tgt,
                "chunks": 1, "chars": len(raw), "provider": "noop"}
    results = [""] * len(chunks)
    try:
        # 最多 4 路并发，长材料也能在可接受时间内回来；保持原顺序拼接
        with concurrent.futures.ThreadPoolExecutor(max_workers=min(4, len(work_idx))) as ex:
            futs = {ex.submit(_translate_chunk, chunks[i], src, tgt): i for i in work_idx}
            for fut in concurrent.futures.as_completed(futs):
                i = futs[fut]
                results[i] = fut.result()
    except Exception as e:
        msg = str(e) or "翻译服务暂时不可用"
        return {"ok": False, "error": msg, "translation": "", "text": "", "source": src,
                "target": tgt, "chunks": len(work_idx), "chars": len(raw),
                "provider": "mymemory", "hint": "可以让 AI 直接翻译这段内容，或稍后重试"}
    out_lines: list[str] = []
    for i, c in enumerate(chunks):
        if not c.strip():
            out_lines.append("")
        else:
            out_lines.append(results[i])
    translated = "\n".join(out_lines).strip()
    return {"ok": True, "translation": translated, "text": translated,
            "source": src, "target": tgt, "chunks": len(work_idx), "chars": len(raw),
            "provider": "mymemory", "note": "免费机器翻译（MyMemory），专业文本建议再让 AI 校一遍"}
