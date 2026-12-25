# -*- coding: utf-8 -*-
"""ffmpeg 查找与可用性检测（集中一处，别再把 F:/ 写死）。

B 站 dash 是音视频分离的，要 ffmpeg 合流；但目标机器不一定装过 ffmpeg。
这里的策略：
  1. 环境变量 SD_FFMPEG 指定了就用它（用户显式覆盖优先）；
  2. 项目自带便携版 tools/ffmpeg/bin/ffmpeg.exe（或同目录 ffmpeg）；
  3. 常见安装位置 + PATH；
  4. imageio-ffmpeg（pip 安装的 wheel 自带一份 ffmpeg，requirements 已收录）；
  5. 都没有 → 返回 None。调用方不应报「播放不了」，而是走 durl 480P 单文件直连。

调试开关：SD_NO_FFMPEG=1 强制当作没有 ffmpeg（验证降级路径用）。
"""
from __future__ import annotations

import os
import shutil
import sys

from . import config


def _candidates():
    env = os.environ.get("SD_FFMPEG")
    if env:
        yield env
    root = getattr(config, "APP_DIR", "") or getattr(config, "PROJECT_ROOT", "") or ""
    if root:
        for rel in (
            os.path.join("tools", "ffmpeg", "bin", "ffmpeg.exe"),
            os.path.join("tools", "ffmpeg", "bin", "ffmpeg"),
            os.path.join("tools", "ffmpeg", "ffmpeg.exe"),
            os.path.join("tools", "ffmpeg", "ffmpeg"),
        ):
            yield os.path.join(root, rel)
    if sys.platform.startswith("win"):
        # 老版本默认位置保留兼容；不再只认 F 盘
        yield r"F:\ffmpeg\bin\ffmpeg.exe"
        yield r"C:\ffmpeg\bin\ffmpeg.exe"
        yield os.path.expandvars(r"%LOCALAPPDATA%\Microsoft\WinGet\Links\ffmpeg.exe")
        yield os.path.expandvars(r"%ProgramFiles%\ffmpeg\bin\ffmpeg.exe")
    w = shutil.which("ffmpeg")
    if w:
        yield w
    try:
        import imageio_ffmpeg  # type: ignore
        p = imageio_ffmpeg.get_ffmpeg_exe()
        if p:
            yield p
    except Exception:
        pass


def find_ffmpeg():
    """返回可用的 ffmpeg 路径；没有返回 None。"""
    if str(os.environ.get("SD_NO_FFMPEG") or "").strip().lower() in ("1", "true", "yes", "on"):
        return None
    for p in _candidates():
        try:
            if p and os.path.isfile(p):
                return p
        except OSError:
            continue
    return None


def available():
    return bool(find_ffmpeg())


def hint():
    """给用户看的排查提示（不泄露本机无关路径）。"""
    return ("没找到 ffmpeg：可设置环境变量 SD_FFMPEG 指向 ffmpeg，"
            "或把便携版放到 tools/ffmpeg/bin/ffmpeg.exe，"
            "或执行 pip install imageio-ffmpeg（会自动带一份）。"
            "没有 ffmpeg 时也能看：会自动降级为 480P 单文件播放。")


def status():
    p = find_ffmpeg()
    return {"ok": bool(p), "path": p or "",
            "mode": "dash" if p else "durl",
            "note": "dash 合流可用" if p else "没有 ffmpeg，自动 480P 单文件播放"}
