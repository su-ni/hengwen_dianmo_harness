# -*- coding: utf-8 -*-
"""轨迹 / 审计脱敏：把 Key、token、密码这类值替换成 ***，只留可诊断的非敏感字段。

所有「把工具参数写进日志/事件/推流/卡片」的边界都应该先过这里：
  · tools.call → store.log_tool(tool_calls.args)
  · agent._tool_pre / _tool_post / _run_tool 的 args / card / pending / sink 事件
  · agent._stamp / _emit_turn 入库前的兜底
"""
from __future__ import annotations

import copy

MASK = "***"

# 命中这些键（不区分大小写）就整值替换
SENSITIVE_KEYS = {
    "api_key", "apikey", "key", "token", "access_token", "refresh_token",
    "password", "passwd", "secret", "client_secret", "authorization",
    "cookie", "cookies", "sessdata", "credential", "credentials",
    "session_token", "x-api-key", "x-study-key",
}

# 这些工具的参数里出现敏感键同样处理（目前与上面的通用规则一致，
# 单独列出来是为了以后某家有特殊字段时不用改调用方）。
SENSITIVE_TOOLS = {
    "ai_apikey_set", "ai_apikey_clear", "ai_login", "ai_refresh",
    "bili_login_poll", "xmind_code",
}

# 工具专属的敏感参数名（不在通用集合里的）
TOOL_SENSITIVE_KEYS = {
    "bili_login_poll": {"qrcode_key", "qrcode", "auth_code"},
    "ai_login": {"credential", "credentials"},
    "xmind_code": {"code", "verifier"},
}


def _scrub_value(v, keys=None):
    keys = keys or SENSITIVE_KEYS
    if isinstance(v, dict):
        return {k: (MASK if str(k).lower() in keys else _scrub_value(x, keys))
                for k, x in v.items()}
    if isinstance(v, list):
        return [_scrub_value(x, keys) for x in v]
    if isinstance(v, tuple):
        return tuple(_scrub_value(x, keys) for x in v)
    return copy.deepcopy(v)


def scrub_obj(obj, extra_keys=None):
    """深拷贝一份并把敏感键的值换成 ***（不改入参）。"""
    keys = SENSITIVE_KEYS | set(extra_keys or ())
    if isinstance(obj, dict):
        return {k: (MASK if str(k).lower() in keys else scrub_obj(v, extra_keys))
                for k, v in obj.items()}
    if isinstance(obj, list):
        return [scrub_obj(x, extra_keys) for x in obj]
    if isinstance(obj, tuple):
        return tuple(scrub_obj(x, extra_keys) for x in obj)
    return obj


_KEY_HINTS = ("key", "token", "secret", "credential", "password", "passwd",
              "cookie", "sessdata", "authorization")


def _scrub_sensitive_tool(obj):
    """已知敏感工具（SENSITIVE_TOOLS）：任何键名带敏感词的值都打码（如 qrcode_key）。"""
    if isinstance(obj, dict):
        out = {}
        for k, v in obj.items():
            kl = str(k).lower()
            if any(h in kl for h in _KEY_HINTS):
                out[k] = MASK
            else:
                out[k] = _scrub_sensitive_tool(v)
        return out
    if isinstance(obj, list):
        return [_scrub_sensitive_tool(x) for x in obj]
    if isinstance(obj, tuple):
        return tuple(_scrub_sensitive_tool(x) for x in obj)
    return obj


def scrub_args(name, args):
    """给某个工具的参数做脱敏。

    通用敏感键 + 工具专属敏感键（TOOL_SENSITIVE_KEYS）+ 已知敏感工具
    （SENSITIVE_TOOLS：键名含 key/token/secret/credential/password 的都打码）；
    base_url / model / provider / ctx 这类诊断字段保留。
    """
    extra = set(TOOL_SENSITIVE_KEYS.get(name) or ())
    out = scrub_obj(args, extra)
    if name in SENSITIVE_TOOLS:
        out = _scrub_sensitive_tool(out)
    return out


def scrub_text(s):
    """把一段已经序列化成字符串的 JSON / 文本里可能残留的明文再扫一遍（简单兜底）。"""
    if not isinstance(s, str):
        return s
    # 不猜结构，只在已知敏感键后面紧跟的值上打码
    import re
    return re.sub(r'("(?:api_key|apikey|key|token|access_token|refresh_token|password|secret|credential|authorization)"\s*:\s*)"[^"]*"',
                  r'\1"***"', s)
