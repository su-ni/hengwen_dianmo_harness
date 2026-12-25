# -*- coding: utf-8 -*-
"""本机模型配置读写（server/config.local.json）。

单独成模块的目的：
  · 写盘路径统一走 config.LOCAL_CONFIG_PATH（默认 server/config.local.json，
    MDSA_CONFIG 测试实例可把它指到临时目录，不会碰仓库里的真实配置）；
  · N8 REST 接口与旧工具 ai_apikey_set / ai_apikey_clear 共用同一写入逻辑；
  · 不写 tool_calls 审计（Key 不该出现在审计参数里），响应只回 key_masked。
"""
from __future__ import annotations

import io
import json
import os

from . import config


def mask_key(k):
    """Key 只回显头 3 位和尾 4 位：够认出是哪一把，不把整把写进界面/日志。"""
    s = str(k or "")
    if not s:
        return ""
    if len(s) <= 8:
        return "…"
    return s[:3] + "…" + s[-4:]


def config_path(path=None):
    return path or getattr(config, "LOCAL_CONFIG_PATH", "") or os.path.join(
        config.SERVER_DIR, "config.local.json")


def read_local_config(path=None):
    p = config_path(path)
    if not os.path.exists(p):
        return {}
    try:
        with io.open(p, encoding="utf-8") as f:
            cur = json.load(f)
        return cur if isinstance(cur, dict) else {}
    except Exception:
        return {}


def write_local_config(updates, path=None):
    """合并写入本机配置文件（保留 BCZ_ACCESS_TOKEN 等其它键），原子替换并热更新 config。"""
    p = config_path(path)
    cur = read_local_config(p)
    cur.update(updates or {})
    d = os.path.dirname(p)
    if d:
        os.makedirs(d, exist_ok=True)
    tmp = p + ".tmp"
    with io.open(tmp, "w", encoding="utf-8") as f:
        json.dump(cur, f, ensure_ascii=False, indent=1)
    os.replace(tmp, p)
    for k, v in (updates or {}).items():
        if hasattr(config, k):
            setattr(config, k, v)
    return p


def apply_apikey(base_url=None, model=None, api_key=None, enable=True, ctx=None):
    """写 apikey 通道配置：base_url/model/api_key（空=不改）/ctx（可选窗宽）。

    返回 {ok, base_url, model, key_masked, key_len, enable_llm, file, ctx?...}。
    """
    base = str(base_url or "").strip().rstrip("/")
    mod = str(model or "").strip()
    key = str(api_key or "").strip()
    if key.lower().startswith("bearer "):
        key = key[7:].strip()
    if base and not base.lower().startswith(("http://", "https://")):
        return {"ok": False, "error": "base_url 要以 http:// 或 https:// 开头"}
    if not base and not mod and not key and ctx in (None, "", 0, "0"):
        return {"ok": False, "error": "四样都没填：base_url / model / api_key / ctx 至少给一样"}
    upd = {}
    if base:
        upd["LLM_BASE_URL"] = base
    if mod:
        upd["LLM_MODEL"] = mod
    if key:
        upd["LLM_API_KEY"] = key
        if enable is not False:
            upd["ENABLE_LLM"] = True
    try:
        path = write_local_config(upd)
    except Exception as e:
        return {"ok": False, "error": "写 config.local.json 失败：%s" % e}
    ctx_note = ""
    ctx_val = None
    if ctx not in (None, "", 0, "0"):
        try:
            from . import model_router
            c = model_router.set_ctx("apikey", ctx)
            ctx_val = c.get("ctx") if c.get("ok") else None
            ctx_note = ("，窗宽记成 %d" % ctx_val) if c.get("ok") else (
                "，窗宽没记上：%s" % c.get("error"))
        except Exception as e:
            ctx_note = "，窗宽没记上：%s" % str(e)[:120]
    there = len(config.LLM_API_KEY or "")
    return {"ok": True, "base_url": config.LLM_BASE_URL,
            "model": config.LLM_MODEL,
            "key_masked": mask_key(config.LLM_API_KEY), "key_len": there,
            "enable_llm": bool(getattr(config, "ENABLE_LLM", False)),
            "file": path, "ctx": ctx_val, "ctx_note": ctx_note}


def clear_apikey():
    try:
        path = write_local_config({"LLM_API_KEY": ""})
    except Exception as e:
        return {"ok": False, "error": "写 config.local.json 失败：%s" % e}
    return {"ok": True, "file": path, "base_url": config.LLM_BASE_URL,
            "model": config.LLM_MODEL, "key_masked": ""}
