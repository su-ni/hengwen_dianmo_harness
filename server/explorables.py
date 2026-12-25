# -*- coding: utf-8 -*-
"""v16 动手件（explorables）匹配：GET /api/explorables/match。

规则（只认显式 match，不靠猜）：
  1. 扫描 explorables/<id>/spec.json；带 match 块且 artifact 文件真实存在才参与；
  2. match 结构 {"source":..., "refs":[...], "subjects":[...], "topics":[...]}；
  3. 判定顺序固定 topic → subject → source/ref（不做 AND 交叉）；
  4. 没有 match / artifact 缺失 → 永远 matched:false。

只认 spec.json 里的显式 `match` 块（数据驱动）；没有 match 或缺 artifact 的条目不参与匹配。
"""
from __future__ import annotations

import json
import os
import re

from . import config

ROOT = config.APP_DIR   # config.PROJECT_ROOT 是仓库的上一级；仓库根是 APP_DIR
SPECS_DIR = os.path.join(ROOT, "explorables")
ARTIFACT_DIR = os.path.join(ROOT, "app", "public", "v16", "explorables")

def _norm_topic(s):
    return re.sub(r"\s+", "", str(s or "").strip().lower())


def _norm_subject(s):
    raw = str(s or "").strip()
    if not raw:
        return ""
    try:
        from . import datahub
        return datahub.canonical_subject_id(raw) or raw.lower()
    except Exception:
        return raw.lower()


def _artifact_url(aid):
    return "/app/v16/explorables/%s/artifact.html" % aid


def _artifact_exists(aid):
    return os.path.isfile(os.path.join(ARTIFACT_DIR, str(aid), "artifact.html"))


def _load_specs():
    out = []
    if not os.path.isdir(SPECS_DIR):
        return out
    try:
        names = sorted(os.listdir(SPECS_DIR))
    except OSError:
        return out
    for name in names:
        p = os.path.join(SPECS_DIR, name, "spec.json")
        if not os.path.isfile(p):
            continue
        try:
            with open(p, "r", encoding="utf-8") as f:
                spec = json.load(f)
        except Exception:
            continue
        if not isinstance(spec, dict):
            continue
        aid = spec.get("id") or name
        match = spec.get("match")
        if not isinstance(match, dict) or not match:
            continue
        if not _artifact_exists(aid):
            continue
        out.append((aid, spec, match))
    return out


def _artifact_brief(aid, spec):
    subject = spec.get("subject")
    subject_name = subject
    try:
        from . import datahub
        sid = datahub.canonical_subject_id(subject)
        if sid:
            subject_name = datahub.canonical_subject_name(sid) or subject
            subject = sid
    except Exception:
        pass
    return {"id": aid, "title": spec.get("title") or aid,
            "subject": subject, "subject_name": subject_name,
            "question": spec.get("question") or "",
            "state": spec.get("state") or [],
            "artifact_url": _artifact_url(aid)}


def _norm_stem(s):
    t = str(s or "").lower()
    t = re.sub(r"\s+", "", t)
    # 上下标写法归一，避免「∫₀¹ (2x+1)³」与「∫01 (2x+1)^3」被当成两道题
    sub = str.maketrans("₀₁₂₃₄₅₆₇₈₉", "0123456789")
    sup = {"⁰": "^0", "¹": "^1", "²": "^2", "³": "^3", "⁴": "^4", "⁵": "^5", "⁶": "^6", "⁷": "^7", "⁸": "^8", "⁹": "^9"}
    t = t.translate(sub)
    for k, v in sup.items():
        t = t.replace(k, v)
    return t


def match(topic=None, subject=None, source=None, ref=None, stem=None):
    """返回 {matched, reason, artifact}。

    规则（2026-12-25 再次收紧，解决「为了可视化而可视化」）：
      - 具体题（带 source+ref）**只认与这道题本身绑定的证据**：
        ① spec.match.source + refs 显式题号；或
        ② spec.match.stem_contains 全部关键词都出现在这道题的题干里（如 jifen 要求
           题干同时含 ∫ 与 2x+1）。
        不再按 topic / subject 给具体题兜底 —— 同主题不同参数的题不该显示固定组件。
      - 纯主题浏览（没给 source/ref，例如 /api/explorables/match?topic=定积分）才按 topics；
      - 纯科目浏览才按 subjects。
    """
    q_topic = _norm_topic(topic)
    q_sub = _norm_subject(subject)
    q_src = str(source or "").strip()
    q_ref = str(ref or "").strip() if ref is not None else ""
    has_q = bool(q_src and q_ref)
    q_stem = _norm_stem(stem)
    if not q_topic and not q_sub and not has_q:
        return {"matched": False, "artifact": None,
                "reason": "缺少查询条件：至少给 topic / subject / source+ref"}
    specs = _load_specs()
    if not specs:
        return {"matched": False, "artifact": None,
                "reason": "本机没有可匹配的动手件（spec 未配置 match 或 artifact 未发布）"}
    last_reason = "主题不匹配" if q_topic else ("这道题没有对应的动手件" if has_q else "科目不匹配")
    for aid, spec, m in specs:
        topics = [t for t in (m.get("topics") or []) if str(t or "").strip()]
        subjects = [s for s in (m.get("subjects") or []) if str(s or "").strip()]
        m_src = str(m.get("source") or "").strip()
        refs = [str(r) for r in (m.get("refs") or []) if str(r or "").strip()]
        stems = [str(x) for x in (m.get("stem_contains") or []) if str(x or "").strip()]
        hit = False
        if has_q:
            # 具体题：只认显式题号或题干精确关键词；topic/subject 一律不兜底
            if stems:
                if not q_stem:
                    last_reason = "缺少题干，无法确认这道题与动手件是否对应"
                    continue
                norm_terms = [_norm_stem(x) for x in stems]
                if all(t and t in q_stem for t in norm_terms):
                    hit = True
                else:
                    last_reason = "题干与动手件不匹配"
                    continue
            elif m_src or refs:
                src_ok = (not m_src) or (m_src == q_src)
                ref_ok = (not refs) or any(q_ref == r or q_ref.startswith(r) for r in refs)
                hit = src_ok and ref_ok
                if not hit:
                    last_reason = "题源/题号不匹配"
                    continue
            else:
                last_reason = "这道题没有对应的动手件"
                continue
        elif q_topic and topics:
            for t in topics:
                tn = _norm_topic(t)
                if not tn:
                    continue
                if q_topic == tn or (len(tn) >= 2 and tn in q_topic):
                    hit = True
                    break
            if not hit:
                last_reason = "主题不匹配"
                continue
        elif q_sub and subjects:
            norm_subs = set()
            for s in subjects:
                norm_subs.add(_norm_subject(s))
                norm_subs.add(str(s).strip().lower())
            hit = q_sub in norm_subs
            if not hit:
                last_reason = "科目不匹配"
                continue
        else:
            last_reason = "科目不匹配" if q_sub else "这道题没有对应的动手件"
            continue
        if hit:
            return {"matched": True, "reason": "命中 %s" % aid,
                    "artifact": _artifact_brief(aid, spec)}
    return {"matched": False, "artifact": None, "reason": last_reason}
