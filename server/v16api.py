# -*- coding: utf-8 -*-
"""v16 松果工作台 · 新增 REST 接口（N1–N14 + W1）。

约定：
  · 只做参数校验 + 复用 datahub/store/planner/writing/mastery/explorables/llmcfg；
    不调用 tools.call（不写 tool_calls 审计、不触发 _ws_filter）；
  · 读接口零副作用（不写 events/kv/tool_calls/配置）；
  · 写接口（N3/N4/N8/N12）先过 main._write_blocked()（计划模式 / 只读档 → blocked）；
  · 工作区只允许「当前有效工作区」：query/body 传 workspace_id 且 != 当前 → 拒绝；
    没有当前工作区时读接口返回空数据 + reason:"no_workspace"，写接口 ok:false。
"""
from __future__ import annotations

import hashlib
import json
import threading
import time
import urllib.request
from pathlib import Path

from fastapi import APIRouter
from fastapi.responses import FileResponse, Response

from . import (config, datahub, explorables, llm, llmcfg, mastery, model_router,
               planner, presets, store, tools, writing, workspaces)
from . import silent as _silent

router = APIRouter()


# ---------------------------------------------------------------- 通用
def _write_gate():
    """写门禁：任何一门检查本身出错都必须 fail-closed（拒绝写入），绝不静默放行。"""
    _e1 = None
    try:
        from . import main as _m
        blk = _m._write_blocked()
        if blk:
            return blk
        return None
    except Exception as e:
        _e1 = e
    try:
        from . import modes, perm
        if modes.is_readonly():
            return {"ok": False, "blocked": True,
                    "error": "现在是「计划」模式，只读不改。"}
        if perm.mode() == "readonly":
            return {"ok": False, "blocked": True,
                    "error": "现在是「只看不改」档，改本机的操作被挡住了。"}
        return None
    except Exception as e2:
        return {"ok": False, "blocked": True,
                "error": "写门禁检查失败，已拒绝写入：%s / %s"
                         % (str(_e1)[:80], str(e2)[:80])}


def _cur_wid():
    try:
        return store.current_workspace_id() or None
    except Exception:
        return None


def _resolve_wid(workspace_id=None):
    """返回 (wid, err_dict)。workspace_id 只能是当前工作区。"""
    wid = _cur_wid()
    if workspace_id not in (None, ""):
        if str(workspace_id) != str(wid or ""):
            return wid, {"ok": False, "error": "workspace_id 不是当前工作区"}
    return wid, None


def _ws_one(wid):
    if not wid:
        return None
    con = store.connect()
    try:
        return workspaces.one(con, wid)
    except Exception:
        return None
    finally:
        con.close()


def _ws_brief(ws):
    if not ws:
        return None
    return {"id": ws.get("id"), "name": ws.get("name"),
            "exam_date": ws.get("exam_date"),
            "minutes_per_day": ws.get("minutes_per_day"),
            "subject_ids": [s.get("subject_id") for s in (ws.get("subjects") or [])]}


def _subject_name(subject_id):
    try:
        p = datahub.proto()
        s = datahub.subject(p, subject_id)
        if s:
            return s.get("name")
    except Exception:
        pass
    return datahub.canonical_subject_name(subject_id)


def _shape_by_no(paper_id):
    """{qno(int): {type,label,judgeable,each,group_index,nos}} + shape list。"""
    shape = datahub.exam_paper_shape(paper_id)
    out = {}
    for gi, grp in enumerate(shape):
        rule = config.EXAM_TYPE_RULES.get(grp.get("type")) or {}
        each = float(rule.get("each") or 1.0)
        for n in grp.get("nos") or []:
            try:
                ni = int(n)
            except (TypeError, ValueError):
                continue
            out[ni] = {"type": grp.get("type"), "label": grp.get("label") or rule.get("label"),
                       "judgeable": bool(grp.get("judgeable")), "each": each,
                       "group_index": gi}
    return shape, out


def _paper_brief(p):
    if not p:
        return None
    total = sum(len(g.get("questions") or []) for g in p.get("groups") or [])
    return {"id": p.get("id"), "name": p.get("name"), "year": p.get("year"),
            "region": p.get("region"), "subject": p.get("subject"),
            "subject_name": _subject_name(p.get("subject")),
            "total": total or p.get("total"),
            "types": sorted(set(g.get("type") for g in p.get("groups") or [])),
            "has_answers": p.get("answers", True) is not False,
            "origin": p.get("origin") or "builtin",
            "source_url": p.get("source_url") or ""}


def _find_paper(paper_id):
    for p in datahub.exam_papers().get("papers") or []:
        if p.get("id") == paper_id:
            return p
    return None


# ---------------------------------------------------------------- N1
@router.get("/api/exam/papers/{paper_id}/full")
def api_exam_paper_full(paper_id: str, with_answer: int = 0, workspace_id: str | None = None):
    wid, err = _resolve_wid(workspace_id)
    if err:
        return err
    p = _find_paper(paper_id)
    if not p:
        return {"ok": False, "error": "没有这套卷: %s" % paper_id}
    with_ans = bool(int(with_answer or 0))
    has_ans = p.get("answers", True) is not False
    shape, by_no = _shape_by_no(paper_id)
    state = (store.exam_state_all(workspace_id=wid).get(paper_id) or {}) if wid else {}
    chosen_map = store.exam_chosen_map(paper_id, workspace_id=wid) if wid else {}
    groups, questions = [], []
    for gi, g in enumerate(p.get("groups") or []):
        rule = config.EXAM_TYPE_RULES.get(g.get("type")) or {}
        label = g.get("label") or rule.get("label") or g.get("type")
        info = None
        for n in (g.get("questions") or [])[:1]:
            try:
                info = by_no.get(int(n.get("no")))
            except (TypeError, ValueError):
                info = None
        if info is None and gi < len(shape):
            info = {"type": shape[gi].get("type"), "label": shape[gi].get("label"),
                    "judgeable": bool(shape[gi].get("judgeable")),
                    "each": float((config.EXAM_TYPE_RULES.get(g.get("type")) or {}).get("each") or 1.0)}
        info = info or {"type": g.get("type"), "label": label,
                        "judgeable": bool(rule.get("judgeable")),
                        "each": float(rule.get("each") or 1.0)}
        judgeable = bool(info.get("judgeable"))
        each = float(info.get("each") or 1.0)
        qs = g.get("questions") or []
        groups.append({"index": gi, "type": g.get("type"), "label": label,
                       "judgeable": judgeable, "each": each,
                       "count": len(qs), "total": len(qs),
                       "material": g.get("material")})
        for q in qs:
            no = q.get("no")
            try:
                ni = int(no)
            except (TypeError, ValueError):
                ni = no
            state_v = state.get(ni)
            chosen_v = chosen_map.get(ni)
            questions.append({
                "no": no, "orig": q.get("orig"), "group": gi,
                "type": g.get("type"), "label": label, "judgeable": judgeable,
                "each": each, "stem": q.get("stem"), "opts": q.get("opts") or {},
                "material": g.get("material"),
                "answered": (ni in state) or (chosen_v is not None),
                "state": state_v, "chosen": chosen_v,
                "ans": (q.get("ans") if (with_ans and has_ans) else None),
            })
    answered_count = len([q for q in questions if q["answered"]])
    if with_ans and has_ans:
        _note = "答案已在 ans 字段返回"
    elif with_ans and not has_ans:
        _note = "这套卷没有标准答案（answers=false），ans 为 null，不编答案"
    else:
        _note = "答案只在 with_answer=1 时返回"
    return {
        "ok": True,
        "paper": _paper_brief(p),
        "groups": groups,
        "questions": questions,
        "count": len(questions),
        "answered_count": answered_count,
        "with_answer": with_ans,
        "note": _note,
    }


# ---------------------------------------------------------------- N2
def _chosen_from_events(paper_id, qno, workspace_id, session_ts):
    """旧会话回查 chosen（定序：workspace 过滤 → ts<=session.ts → 取最后一条；
    无候选才回退不限时间并标 legacy_fallback）。"""
    ev = store.exam_events(paper_id, workspace_id=workspace_id)
    mine = [e for e in ev if str(e.get("qno")) == str(qno)]
    if not mine:
        return None, False
    timed = [e for e in mine if (not session_ts or str(e.get("ts") or "") <= str(session_ts))]
    if timed:
        return store._chosen_of_payload(timed[-1].get("payload")), False
    return store._chosen_of_payload(mine[-1].get("payload")), True


@router.get("/api/exam/results/{session_id}")
def api_exam_result(session_id: str):
    s = store.get_exam_session(session_id)
    if not s:
        return {"ok": False, "error": "没有这次交卷记录: %s" % session_id}
    paper_id = s.get("paper_id")
    p = _find_paper(paper_id)
    shape, by_no = _shape_by_no(paper_id)
    detail_raw = s.get("detail") if isinstance(s.get("detail"), list) else []
    ws_for_fallback = s.get("workspace_id") or None
    detail_out, wrong, pending = [], [], []
    legacy_fallback_used = False
    for d in detail_raw:
        if not isinstance(d, dict):
            continue
        try:
            qno = int(d.get("qno"))
        except (TypeError, ValueError):
            continue
        info = by_no.get(qno) or {}
        gtype = d.get("type") or info.get("type")
        label = info.get("label") or (config.EXAM_TYPE_RULES.get(gtype) or {}).get("label") or gtype
        each = d.get("each") if d.get("each") is not None else info.get("each")
        chosen = d.get("chosen")
        fb_used = False
        if chosen is None:
            chosen, fb_used = _chosen_from_events(paper_id, qno, ws_for_fallback, s.get("ts"))
            if fb_used:
                legacy_fallback_used = True
        ans = d.get("ans")
        if ans is None:
            _, _, q = datahub.exam_question(paper_id, qno)
            ans = (q or {}).get("ans")
            if ans is not None:
                ans = tools._serialize_choice(ans)
        okv = d.get("ok")
        judgeable = d.get("judgeable")
        if judgeable is None:
            if info:
                judgeable = bool(info.get("judgeable"))
            else:
                judgeable = okv is not None
        entry = {"qno": qno, "type": gtype, "ok": okv,
                 "each": each if judgeable else None,
                 "chosen": chosen, "ans": ans, "judgeable": bool(judgeable)}
        if fb_used:
            entry["legacy_fallback"] = True
        detail_out.append(entry)
        if okv is None or not judgeable:
            pending.append({"qno": qno, "type": gtype,
                            "reason": "本机不判分，待人工评阅"})
        if okv == 0 or okv is False:
            _, _, q = datahub.exam_question(paper_id, qno)
            wrong.append({"qno": qno, "type": gtype, "label": label,
                          "stem": (q or {}).get("stem"), "opts": (q or {}).get("opts") or {},
                          "chosen": chosen, "ans": ans, "each": each,
                          "ref": "%s|%s" % (paper_id, qno)})
    # rows：有卷按题型骨架；卷被删则按 detail.type 聚合
    rows = []
    if shape:
        for gi, grp in enumerate(shape):
            rule = config.EXAM_TYPE_RULES.get(grp.get("type")) or {}
            each = float(rule.get("each") or 1.0)
            judgeable = bool(grp.get("judgeable"))
            nos = set()
            for n in grp.get("nos") or []:
                try:
                    nos.add(int(n))
                except (TypeError, ValueError):
                    pass
            ds = [d for d in detail_out if d["qno"] in nos]
            right = len([d for d in ds if d.get("ok") == 1])
            wrong_n = len([d for d in ds if d.get("ok") == 0])
            rows.append({
                "type": grp.get("type"),
                "label": grp.get("label") or rule.get("label") or grp.get("type"),
                "each": each, "judgeable": judgeable,
                "total": len(nos), "answered": len(ds),
                "right": right, "wrong": wrong_n,
                "got": (round(right * each, 2) if judgeable else None),
                "full": (round(len(nos) * each, 2) if judgeable else None),
                "src": rule.get("src") or "",
            })
    else:
        agg = {}
        for d in detail_out:
            t = d.get("type") or "unknown"
            agg.setdefault(t, []).append(d)
        for t, ds in agg.items():
            right = len([d for d in ds if d.get("ok") == 1])
            wrong_n = len([d for d in ds if d.get("ok") == 0])
            each = ds[0].get("each") if ds else None
            rows.append({"type": t, "label": t, "each": each or 1.0,
                         "judgeable": any(d.get("judgeable") for d in ds),
                         "total": len(ds), "answered": len(ds),
                         "right": right, "wrong": wrong_n,
                         "got": (round(right * (each or 1.0), 2) if each else None),
                         "full": None, "src": ""})
    judgeable_total = int(s.get("judgeable") or 0)
    answered = int(s.get("answered") or 0)
    right = int(s.get("right") or 0)
    scored = s.get("scored")
    totals = {
        "judgeable": judgeable_total, "answered": answered, "right": right,
        "wrong": max(0, answered - right),
        "unanswered": max(0, judgeable_total - answered),
        "raw": s.get("raw") or 0, "max_raw": s.get("max_raw") or 0,
        "scored": scored, "full": config.EXAM_TOTAL_SCORE,
        "pass": (None if scored is None else float(scored) >= config.EXAM_PASS_SCORE),
        "pass_line": config.EXAM_PASS_SCORE,
        "accuracy": (round(right * 100.0 / answered, 1) if answered else None),
        "pending": len(pending),
    }
    session = {"id": s.get("id"), "ts": s.get("ts"), "paper_id": paper_id,
               "judgeable": judgeable_total, "answered": answered, "right": right,
               "raw": s.get("raw") or 0, "max_raw": s.get("max_raw") or 0,
               "scored": scored, "seconds": s.get("seconds") or 0,
               "workspace_id": s.get("workspace_id"),
               "legacy": s.get("workspace_id") is None}
    note = "旧会话没有 chosen/ans，已按事件/卷面回查；查不到就是 null，不编。"
    if s.get("workspace_id") is None:
        note += " 这次交卷是旧数据（没有工作区归属），按 id 仍可读。"
    if not p:
        note += " 这套卷已不在题库里，按 detail 的题型聚合。"
    if legacy_fallback_used:
        note += " 部分 chosen 找不到 session 之前的作答，回退到最近一条并标 legacy_fallback。"
    return {"ok": True, "session": session, "paper": _paper_brief(p),
            "totals": totals, "rows": rows, "wrong": wrong,
            "detail": detail_out, "pending": pending, "note": note}


# ---------------------------------------------------------------- N3 / N4 notes
def _note_meta(lesson_id, fallback_subject=None):
    try:
        sub, les = datahub.find_lesson(datahub.proto(), lesson_id)
    except Exception:
        sub, les = None, None
    sid = (sub or {}).get("id") or datahub.canonical_subject_id(fallback_subject) or fallback_subject
    sname = (sub or {}).get("name") or datahub.canonical_subject_name(sid)
    return {"subject": sid, "subject_name": sname,
            "lesson_title": (les or {}).get("title"),
            "chapter": (les or {}).get("chapter")}


def _note_brief(row, fallback_subject=None):
    if not row:
        return None
    m = _note_meta(row.get("lesson_id"), fallback_subject=fallback_subject)
    return {"id": row.get("id"), "lesson_id": row.get("lesson_id"),
            "text": row.get("text") or "",
            "pos_sec": row.get("pos_sec") or 0,
            "subject": m["subject"], "subject_name": m["subject_name"],
            "lesson_title": m["lesson_title"], "chapter": m["chapter"],
            "created_at": row.get("created_at"),
            "updated_ts": row.get("updated_ts"),
            "updated_at": row.get("updated_ts"),
            "workspace_id": row.get("workspace_id"),
            "uid": row.get("uid")}


@router.post("/api/notes")
def api_notes_create(body: dict | None = None):
    blk = _write_gate()
    if blk:
        return blk
    body = body or {}
    wid, err = _resolve_wid(body.get("workspace_id"))
    if err:
        return err
    if not wid:
        return {"ok": False, "error": "还没有当前工作区"}
    if not isinstance(body, dict):
        return {"ok": False, "error": "请求体要是 JSON 对象"}
    lesson_id = body.get("lesson_id")
    text = body.get("text")
    if text is not None and not isinstance(text, str):
        return {"ok": False, "error": "text 要是字符串"}
    raw_pos = body.get("pos_sec")
    if raw_pos in (None, ""):
        pos_sec = None
    else:
        try:
            pos_sec = float(raw_pos)
        except (TypeError, ValueError):
            return {"ok": False, "error": "pos_sec 要是数字"}
    note_id = body.get("id")
    try:
        if note_id not in (None, ""):
            row = store.update_note(note_id, text=text, pos_sec=pos_sec,
                                    workspace_id=wid)
            if not row:
                return {"ok": False, "error": "这条笔记不存在或不属于当前工作区"}
            action = "updated"
            lesson_id = row.get("lesson_id")
            final_text = row.get("text") or ""
            pos_sec = row.get("pos_sec") or 0
        else:
            pos_sec = float(pos_sec or 0)
            lesson_id = str(lesson_id or "").strip()
            if not lesson_id:
                return {"ok": False, "error": "新建笔记要给 lesson_id"}
            final_text = text or ""
            if not final_text.strip():
                return {"ok": False, "error": "笔记内容是空的"}
            row = store.create_note(lesson_id, final_text, pos_sec,
                                    workspace_id=wid)
            action = "created"
    except RuntimeError as e:
        return {"ok": False, "error": str(e)}
    except Exception as e:
        return {"ok": False, "error": "写笔记失败：%s" % str(e)[:160]}
    warnings = []
    if action == "created":
        try:
            store.add_event("note", lesson_id=lesson_id, seconds=0,
                            workspace_id=wid,
                            payload="len=%d pos=%.0f" % (len(final_text), pos_sec))
        except Exception as e:
            # 新建必须写一条 events(kind='note')；写不进去就回滚刚建的笔记，不静默半成功
            try:
                store.delete_note(row.get("id"), workspace_id=wid)
            except Exception as _e2:
                _silent.log_squash(__name__, _e2)
            return {"ok": False,
                    "error": "写笔记事件失败，已回滚笔记：%s" % str(e)[:160]}
    try:
        from . import kb
        kb.index_note(lesson_id, final_text, note_id=row.get("id"))
    except Exception as e:
        msg = "搜索索引更新失败（笔记已保存）：%s" % str(e)[:160]
        warnings.append(msg)
        _silent.log_squash(__name__, e)
    note = _note_brief(row, fallback_subject=body.get("subject"))
    out = {"ok": True, "action": action, "note": note}
    if warnings:
        out["warnings"] = warnings
    return out


@router.delete("/api/notes/{note_id}")
def api_notes_delete(note_id: str):
    blk = _write_gate()
    if blk:
        return blk
    wid = _cur_wid()
    if not wid:
        return {"ok": False, "error": "还没有当前工作区"}
    try:
        ok = store.delete_note(note_id, workspace_id=wid)
    except RuntimeError as e:
        return {"ok": False, "error": str(e)}
    if not ok:
        return {"ok": False,
                "error": "这条笔记不存在或不属于当前工作区"}
    try:
        remaining = store.note_count(workspace_id=wid)
    except Exception:
        remaining = None
    deleted_id = int(note_id) if str(note_id).isdigit() else note_id
    return {"ok": True, "deleted_id": deleted_id, "remaining": remaining,
            "note": "搜索索引可能仍留旧文本，下次重建消除"}


# ---------------------------------------------------------------- N5
@router.get("/api/explorables/match")
def api_explorables_match(source: str | None = None, ref: str | None = None,
                          topic: str | None = None, subject: str | None = None,
                          stem: str | None = None):
    try:
        m = explorables.match(topic=topic, subject=subject, source=source, ref=ref, stem=stem)
    except Exception as e:
        return {"ok": False, "matched": False, "artifact": None,
                "reason": "匹配失败：%s" % str(e)[:160]}
    return {"ok": True, "matched": bool(m.get("matched")),
            "reason": m.get("reason") or "",
            "artifact": m.get("artifact")}


# ---------------------------------------------------------------- N6
@router.get("/api/resources")
def api_resources(subject: str | None = None):
    try:
        p = datahub.proto()
    except Exception as e:
        return {"ok": False, "error": "读本地资料失败：%s" % str(e)[:160], "items": []}
    raw = p.get("resources") or []
    items = [{"label": r.get("label"), "file": r.get("file"), "kind": r.get("kind"),
              "kb": r.get("kb"), "pdf": r.get("pdf"),
              "subject": r.get("subject")} for r in raw if isinstance(r, dict)]
    note = "本地资料清单来自 proto_data.json；无科目归属字段，按本机全局资料展示"
    if subject:
        items = [x for x in items if x.get("subject") == subject]
        note = ("本地资料没有科目归属字段，无法按 subject=%s 判断；未猜归属，返回空。"
                % subject)
    return {"ok": True, "items": items, "total": len(items),
            "scope": "global", "note": note}


# ---------------------------------------------------------------- N7 / N8
def _provider_rows(state):
    rows = []
    for p in (state.get("providers") or []):
        pid = p.get("provider")
        r = dict(p)
        r["kind"] = pid
        try:
            r["ctx"] = model_router.ctx_of(pid) or p.get("ctx") or None
        except Exception:
            r.setdefault("ctx", None)
        try:
            raw = store.kv_get("ai.probe.%s" % pid)
            pr = json.loads(raw) if raw else None
        except Exception:
            pr = None
        if not isinstance(pr, dict):
            pr = {}
        r["latency_ms"] = r.get("latency_ms", pr.get("elapsed_ms"))
        r["last_probe_at"] = r.get("last_probe_at", pr.get("at"))
        rows.append(r)
    return rows


@router.get("/api/model-accounts")
def api_model_accounts():
    try:
        st = model_router.state()
    except Exception as e:
        return {"ok": False, "error": "读模型通道状态失败：%s" % str(e)[:160],
                "providers": []}
    providers = _provider_rows(st)
    try:
        plist = [{"id": p.get("id"), "name": p.get("name"),
                  "base_url": p.get("base") or p.get("base_url") or "",
                  "model": p.get("model")}
                 for p in presets.all()]
    except Exception:
        plist = []
    return {"ok": True, "current": st.get("current"),
            "current_name": st.get("current_name"), "model": st.get("model"),
            "function": st.get("function"), "ctx": st.get("ctx"),
            "providers": providers, "presets": plist}


@router.put("/api/model-accounts/{vendor}")
def api_model_accounts_put(vendor: str, body: dict | None = None):
    blk = _write_gate()
    if blk:
        return blk
    if str(vendor or "").strip().lower() != "apikey":
        return {"ok": False,
                "error": "WorkBuddy / Trae 走登录态，不在这个接口写 Key；请用 ai_use 切换通道"}
    body = body if isinstance(body, dict) else {}
    if "api_key" in body and body.get("api_key") not in (None, "") and not isinstance(body.get("api_key"), str):
        return {"ok": False, "error": "api_key 要是字符串"}
    base_url = body.get("base_url")
    model = body.get("model")
    api_key = body.get("api_key")
    ctx = body.get("ctx")
    r = llmcfg.apply_apikey(base_url=base_url, model=model, api_key=api_key,
                            enable=True, ctx=ctx)
    if not r.get("ok"):
        return {"ok": False, "error": r.get("error") or "写配置失败"}
    configured = bool(config.LLM_API_KEY)
    try:
        usable, why = llm.available()
    except Exception:
        usable, why = False, ""
    key_masked = r.get("key_masked") or ""
    model_now = r.get("model") or config.LLM_MODEL or ""
    base_now = r.get("base_url") or config.LLM_BASE_URL or ""
    say_parts = ["已保存：模型 %s" % (model_now or "—")]
    if base_now:
        say_parts.append("地址 %s" % base_now)
    say_parts.append("Key %s" % (key_masked or ("已打码" if configured else "未设置")))
    return {"ok": True, "vendor": "apikey", "configured": configured,
            "usable": bool(usable), "why": why,
            "model": r.get("model"), "base_url": r.get("base_url"),
            "key_masked": r.get("key_masked"), "key_len": r.get("key_len"),
            "enable_llm": bool(getattr(config, "ENABLE_LLM", False)),
            "ctx": r.get("ctx"),
            "say": " · ".join(say_parts),
            "note": "Key 只存在本机配置文件里，响应只回打码后的 key_masked；未写 tool_calls 审计。"}


# ---------------------------------------------------------------- N9 / N10
_COVERAGE_CACHE = {}
_COVERAGE_LOCK = threading.Lock()
_COVERAGE_TTL = 600
_COVERAGE_MAX = 8


def _coverage(wid, subject=None):
    """全题源可讲率（不随工作区科目变化；scope 恒为 all_sources）。
    缓存 key 不含 wid —— 全源口径与工作区无关，挂/换科目不会读到旧工作区的假 0。"""
    key = hashlib.sha1(("all|%s" % (subject or "")).encode("utf-8")).hexdigest()
    now = time.time()
    with _COVERAGE_LOCK:
        hit = _COVERAGE_CACHE.get(key)
        if hit and hit[0] > now:
            d = dict(hit[1])
            d["cached"] = True
            return d
    res = tools.t_explain_coverage(sample=None, subject=subject,
                                   all_workspaces=True)
    res = dict(res)
    res["scope"] = "all_sources"
    res["cached"] = False
    with _COVERAGE_LOCK:
        _COVERAGE_CACHE[key] = (now + _COVERAGE_TTL, res)
        if len(_COVERAGE_CACHE) > _COVERAGE_MAX:
            oldest = sorted(_COVERAGE_CACHE.items(), key=lambda kv: kv[1][0])
            for k, _ in oldest[:len(_COVERAGE_CACHE) - _COVERAGE_MAX]:
                _COVERAGE_CACHE.pop(k, None)
    return res


def _empty_overview(wid=None):
    return {
        "ok": True, "empty": True, "reason": "no_workspace" if wid is None else None,
        "generated_at": store.now(), "ws": None,
        "stats": {"lessons": {"done": 0, "total": 0},
                  "words": {"in_memory": 0, "due_today": 0, "due_total": 0,
                            "total": 0, "boxes": {}},
                  "answers": {"answered": 0, "right": 0, "wrong": 0, "accuracy": None},
                  "time": {"total": 0, "today": 0, "total_minutes": 0,
                           "today_minutes": 0, "by_kind": {}},
                  "exam_papers": 0, "exam_bank_total": 0,
                  "vocab_books": [], "vocab_books_total": 0,
                  "point_cards": [], "days7": {}},
        "checkin": {"days": {}, "streak": 0, "checked_today": False, "last": None,
                    "count": 0, "week_start": None, "week_days": [],
                    "week_checked_days": 0},
        "mastery": {"total": 0, "avg_score": 0, "by_kind": {}, "samples": 0,
                    "due": 0, "buckets": [0, 0, 0, 0, 0],
                    "tiers": {"proficient": 0, "mastered": 0, "shaky": 0,
                              "unlearned": 0},
                    "weak": [], "top": []},
        "plan": {"rows": [], "due_today": 0, "rule": "",
                 "minutes_per_day": None, "days_left": None},
        "explain_stats": {"total": 0, "verified": 0, "votes_up": 0,
                          "votes_down": 0, "revisions": 0, "by_source": {},
                          "scope": "global"},
        "subjects": [], "warnings": [],
    }


@router.get("/api/today/overview")
def api_today_overview(days: int = 70, coverage: int = 0,
                       workspace_id: str | None = None):
    wid, err = _resolve_wid(workspace_id)
    if err:
        return err
    try:
        days = max(7, min(int(days or 70), 400))
    except (TypeError, ValueError):
        days = 70
    if not wid:
        return _empty_overview(None)
    out = _empty_overview(wid)
    out["empty"] = False
    out["reason"] = None
    warnings = []
    ws = _ws_one(wid)
    out["ws"] = _ws_brief(ws)
    try:
        out["stats"] = tools.t_stats(workspace_id=wid)
    except Exception as e:
        warnings.append("stats: %s" % str(e)[:120])
    try:
        out["checkin"] = tools.t_checkin(days=days, workspace_id=wid)
    except Exception as e:
        warnings.append("checkin: %s" % str(e)[:120])
    try:
        out["mastery"] = mastery.handle_list(wid=wid)
    except Exception as e:
        warnings.append("mastery: %s" % str(e)[:120])
    try:
        tr = planner.today_rows(wid)
        b = planner.budget(wid)
        out["plan"] = {"rows": tr.get("rows") or [],
                       "due_today": tr.get("due_today") or 0,
                       "rule": tr.get("rule") or "",
                       "minutes_per_day": b.get("minutes_per_day"),
                       "days_left": b.get("days_left")}
    except Exception as e:
        warnings.append("plan: %s" % str(e)[:120])
    try:
        es = store.explain_stats()
        es["scope"] = "global"
        out["explain_stats"] = es
    except Exception as e:
        warnings.append("explain_stats: %s" % str(e)[:120])
    try:
        p = datahub.proto()
        done = {r["lesson_id"] for r in store.lessons_done(workspace_id=wid)}
        subs = []
        sub_ids = [s.get("subject_id") for s in (ws.get("subjects") if ws else []) or []]
        for sid in sub_ids:
            s = datahub.subject(p, sid)
            if not s:
                continue
            ls = s.get("lessons") or []
            ids = {l.get("id") for l in ls}
            subs.append({"id": sid, "name": s.get("name"),
                         "lessons_done": len(ids & done),
                         "lessons_total": len(ls)})
        out["subjects"] = subs
    except Exception as e:
        warnings.append("subjects: %s" % str(e)[:120])
    if coverage:
        try:
            cov = _coverage(wid, subject=None)
            out["coverage"] = cov
        except Exception as e:
            warnings.append("coverage: %s" % str(e)[:160])
    out["warnings"] = warnings
    return out


_PAGE_MAP = {"classroom": "classroom.html", "vocab": "vocab.html",
             "practice": "practice.html", "exam": "exam.html",
             "stats": "stats.html", "notes": "notes.html"}


@router.get("/api/today/advice")
def api_today_advice(workspace_id: str | None = None):
    wid, err = _resolve_wid(workspace_id)
    if err:
        return err
    if not wid:
        return {"ok": True, "source": "rule", "rotate_sec": 7, "items": [],
                "empty_reason": "还没有当前工作区（先选一个工作区）"}
    warnings = []
    try:
        tr = planner.today_rows(wid)
    except Exception as e:
        tr = {"rows": []}
        warnings.append("plan: %s" % str(e)[:120])
    try:
        st = tools.t_stats(workspace_id=wid)
    except Exception as e:
        st = {}
        warnings.append("stats: %s" % str(e)[:120])
    try:
        ma = mastery.handle_list(wid=wid)
    except Exception:
        ma = {}
    try:
        ck = tools.t_checkin(workspace_id=wid)
    except Exception:
        ck = {}
    items = []
    try:
        _allow = store.workspace_subjects(wid)
    except Exception:
        _allow = set()
    has_english = _allow is None or ("english" in _allow)

    def _add(it):
        if len(items) < 5:
            items.append(it)

    for i, row in enumerate((tr.get("rows") or [])[:2]):
        page = _PAGE_MAP.get(row.get("page"), row.get("page") or "today.html")
        cta_params = {}
        for k in ("lesson_id", "group", "part"):
            if row.get(k) is not None:
                cta_params[k] = row.get(k)
        _add({"id": "plan-%d" % i,
              "text": "%s（%s）" % (row.get("title") or "今日任务",
                                   row.get("meta") or "按今日编排"),
              "cta": {"label": row.get("action") or "去学", "page": page,
                      "params": cta_params},
              "source": "rule"})
    due = ((st.get("words") or {}).get("due_today") or 0)
    if has_english and due > 0:
        _add({"id": "due-words",
              "text": "今天有 %d 个词到期，先过一遍" % due,
              "cta": {"label": "去背词", "page": "vocab.html"},
              "source": "rule"})
    weak = (ma.get("weak") or [])
    if weak:
        w0 = weak[0]
        sc = w0.get("score")
        _add({"id": "weak-%s" % (w0.get("item_id") or ""),
              "text": "「%s」掌握度%s，去练两道" % (
                  w0.get("item_id") or "薄弱项",
                  ("只有 %d%%" % round(float(sc) * 100)) if sc is not None else "偏低"),
              "cta": {"label": "去练习", "page": "practice.html",
                      "params": {"subject": w0.get("subject")}},
              "source": "rule"})
    if has_english and not ck.get("streak") and not ck.get("checked_today"):
        _add({"id": "checkin-start", "text": "今天还没打卡，先背一组词打个卡",
              "cta": {"label": "去背词", "page": "vocab.html"},
              "source": "rule"})
    return {"ok": True, "source": "rule", "rotate_sec": 7, "items": items,
            "empty_reason": (None if items else
                             "今天还没有可建议的事项（先挂科目或背一组词）"),
            "warnings": warnings}


# ---------------------------------------------------------------- N11–N14 writing
@router.get("/api/writing/questions")
def api_writing_questions(year: str | None = None, type: str | None = None,
                          workspace_id: str | None = None):
    wid, err = _resolve_wid(workspace_id)
    if err:
        return err
    base = {"ok": True, "total": 0, "count": 0,
            "counts": {t: 0 for t in writing.WRITING_TYPES},
            "years": [], "types": list(writing.WRITING_TYPES), "papers": [],
            "dims": config.WRITING_DIMS, "max_score": config.WRITING_MAX_SCORE,
            "local_dims": config.WRITING_LOCAL_DIMS}
    if not wid:
        base["note"] = "还没有当前工作区"
        return base
    try:
        papers = writing.list_papers(workspace_id=wid)
    except Exception as e:
        return {"ok": False, "error": "读作文题库失败：%s" % str(e)[:160],
                "papers": [], "total": 0, "count": 0}
    years = sorted({p.get("year") for p in papers if p.get("year")},
                   key=lambda x: -int(x) if str(x).isdigit() else 0)
    if year not in (None, ""):
        papers = [p for p in papers if str(p.get("year")) == str(year)]
    if type not in (None, ""):
        papers = [p for p in papers if p.get("type") == type]
    counts = {t: 0 for t in writing.WRITING_TYPES}
    unknown = 0
    for p in papers:
        t = p.get("type") or "其他"
        if t in counts:
            counts[t] += 1
        else:
            counts[t] = counts.get(t, 0) + 1
            unknown += 1
    note = ("题目为真卷原题，要点与中英对照表都是原卷自带的；题型由 kind 映射。"
            if papers else "这台机器上还没有作文题库或筛选后没有题目")
    if unknown:
        note += " 未知体裁按应用文显示。"
    return {"ok": True, "total": len(papers), "count": len(papers),
            "counts": counts, "years": years,
            "types": list(writing.WRITING_TYPES), "papers": papers,
            "dims": config.WRITING_DIMS,
            "max_score": config.WRITING_MAX_SCORE,
            "local_dims": config.WRITING_LOCAL_DIMS, "note": note}


def _draft_brief(row, essay_preview_len=80):
    if not row:
        return None
    pid = row.get("pid")
    paper = writing.get(pid) or {}
    kind = row.get("kind") or paper.get("kind")
    essay = row.get("essay") or ""
    return {"id": row.get("id"), "ts": row.get("ts"), "pid": pid, "kind": kind,
            "type": writing.type_of_kind(kind),
            "year": paper.get("year"), "title": writing.paper_title(paper) if paper else None,
            "essay": essay, "essay_chars": len(essay),
            "essay_preview": essay[:essay_preview_len],
            "local_json": row.get("local_json"),
            "model_json": row.get("model_json"),
            "model": row.get("model"), "score": row.get("score"),
            "scored": row.get("score") is not None,
            "max_score": paper.get("max_score"),
            "workspace_id": row.get("workspace_id"),
            "legacy": row.get("workspace_id") is None}


@router.post("/api/writing/drafts")
def api_writing_draft_save(body: dict | None = None):
    blk = _write_gate()
    if blk:
        return blk
    body = body if isinstance(body, dict) else {}
    wid, err = _resolve_wid(body.get("workspace_id"))
    if err:
        return err
    if not wid:
        return {"ok": False, "error": "还没有当前工作区"}
    essay = body.get("essay")
    if essay is not None and not isinstance(essay, str):
        return {"ok": False, "error": "essay 要是字符串"}
    pid = body.get("pid")
    kind = body.get("kind")
    did = body.get("id")
    try:
        if did not in (None, ""):
            row_old = store.get_writing(did)
            if not row_old:
                return {"ok": False, "error": "没有这篇作文存档"}
            if row_old.get("workspace_id") is not None and row_old.get("workspace_id") != wid:
                return {"ok": False, "error": "没有这篇作文存档或不属于当前工作区"}
            row, cleared = store.update_writing(
                did, essay=essay, workspace_id=wid,
                pid=pid if pid not in (None, "") else None,
                kind=kind if kind not in (None, "") else None,
                clear_grade=True)
            if not row:
                return {"ok": False, "error": "没有这篇作文存档"}
            action = "updated"
        else:
            if not pid:
                return {"ok": False, "error": "新建草稿要给 pid"}
            if not str(essay or "").strip():
                return {"ok": False, "error": "作文正文是空的"}
            paper = writing.get(pid) or {}
            use_kind = kind or paper.get("kind") or ""
            new_id = store.save_writing(pid, use_kind, essay or "", {}, None,
                                        "local", None, workspace_id=wid)
            row = store.get_writing(new_id)
            cleared = False
            action = "created"
    except Exception as e:
        return {"ok": False, "error": "保存草稿失败：%s" % str(e)[:160]}
    draft = _draft_brief(row)
    return {"ok": True, "action": action, "cleared_grade": bool(cleared),
            "draft": draft}


@router.get("/api/writing/drafts")
def api_writing_drafts(pid: str | None = None, type: str | None = None,
                       scored: str | None = None, limit: int = 20,
                       offset: int = 0, include_legacy: int = 0,
                       workspace_id: str | None = None):
    wid, err = _resolve_wid(workspace_id)
    if err:
        return err
    try:
        limit = max(1, min(int(limit or 20), 100))
    except (TypeError, ValueError):
        return {"ok": False, "error": "limit 要是 1–100 的整数"}
    try:
        offset = max(0, int(offset or 0))
    except (TypeError, ValueError):
        return {"ok": False, "error": "offset 要是非负整数"}
    scored_v = None
    if scored not in (None, ""):
        if str(scored).lower() in ("1", "true", "yes"):
            scored_v = True
        elif str(scored).lower() in ("0", "false", "no"):
            scored_v = False
        else:
            return {"ok": False, "error": "scored 只能是 0 或 1"}
    if not wid:
        return {"ok": True, "empty": True, "reason": "no_workspace",
                "total": 0, "offset": offset, "limit": limit, "has_more": False,
                "items": [],
                "stats": {"total": 0, "scored": 0, "unscored": 0,
                          "avg_score": None, "best": None, "by_type": {}}}
    try:
        pg = store.list_writings_page(
            pid=pid or None, type_=type or None, scored=scored_v,
            limit=limit, offset=offset, workspace_id=wid,
            include_legacy=bool(int(include_legacy or 0)),
            type_of=writing.type_of_kind)
    except Exception as e:
        return {"ok": False, "error": "读作文存档失败：%s" % str(e)[:160]}
    items = []
    for r in pg.get("items") or []:
        b = _draft_brief(r)
        items.append({k: b.get(k) for k in (
            "id", "ts", "pid", "kind", "type", "year", "title", "model",
            "score", "max_score", "essay_chars", "essay_preview", "scored",
            "legacy", "workspace_id")})
    return {"ok": True, "total": pg.get("total", 0), "offset": offset,
            "limit": limit, "has_more": bool(pg.get("has_more")),
            "items": items, "stats": pg.get("stats") or {}}


@router.get("/api/writing/drafts/{draft_id}")
def api_writing_draft_one(draft_id: str):
    wid = _cur_wid()
    row = store.get_writing(draft_id)
    if not row:
        return {"ok": False, "error": "没有这篇作文存档"}
    if wid is not None:
        if row.get("workspace_id") is not None and row.get("workspace_id") != wid:
            return {"ok": False, "error": "没有这篇作文存档"}
    else:
        if row.get("workspace_id") is not None:
            return {"ok": False, "error": "没有这篇作文存档"}
    note = None
    # 解析失败提示：直接读原始 JSON 列判断
    try:
        con = store.connect()
        try:
            raw = con.execute("SELECT local_json, model_json FROM writings WHERE id=?",
                              (int(draft_id),)).fetchone()
        finally:
            con.close()
        if raw:
            for k in ("local_json", "model_json"):
                v = raw[k]
                if v:
                    try:
                        json.loads(v)
                    except Exception:
                        note = (note or "") + "%s 解析失败，已置 null；" % k
    except Exception:
        pass
    draft = _draft_brief(row)
    draft["legacy"] = row.get("workspace_id") is None
    paper_obj = writing.get(row.get("pid"))
    paper = None
    if paper_obj:
        paper = {"id": paper_obj.get("id"), "year": paper_obj.get("year"),
                 "kind": paper_obj.get("kind"),
                 "type": writing.type_of_kind(paper_obj.get("kind")),
                 "title": writing.paper_title(paper_obj),
                 "prompt": paper_obj.get("prompt"),
                 "points": paper_obj.get("points") or [],
                 "vocab": paper_obj.get("vocab") or [],
                 "min_words": paper_obj.get("min_words"),
                 "max_score": paper_obj.get("max_score")}
    out = {"ok": True, "draft": draft, "paper": paper}
    if note:
        out["note"] = note
    return out


# ---------------------------------------------------------------- W1
@router.get("/api/v16/workspaces/options")
def api_v16_workspace_options():
    wid = _cur_wid()
    p = datahub.proto()
    proto_subs = {s.get("id"): s for s in (p.get("subjects") or [])}
    try:
        extra_ids = {s.get("id") for s in
                     (datahub.courses_extra().get("subjects") or [])}
    except Exception:
        extra_ids = set()
    con = store.connect()
    try:
        if wid:
            cur_ws = workspaces.one(con, wid)
            all_ws = workspaces.all_(con)
        else:
            cur_ws, all_ws = None, []
    finally:
        con.close()
    done_by_ws = {}
    items = []
    for w in all_ws:
        sub_ids = [s.get("subject_id") for s in (w.get("subjects") or [])]
        total = sum(len((proto_subs.get(sid) or {}).get("lessons") or [])
                    for sid in sub_ids)
        if w["id"] not in done_by_ws:
            try:
                done_by_ws[w["id"]] = {r["lesson_id"] for r in
                                       store.lessons_done(workspace_id=w["id"])}
            except Exception:
                done_by_ws[w["id"]] = set()
        done_n = 0
        for sid in sub_ids:
            ids = {l.get("id") for l in (proto_subs.get(sid) or {}).get("lessons") or []}
            done_n += len(ids & done_by_ws[w["id"]])
        items.append({
            "id": w.get("id"), "name": w.get("name"),
            "subject_count": len(sub_ids),
            "subjects": w.get("subjects") or [],
            "subject_ids": sub_ids,
            "lessons_total": total, "lessons_done": done_n,
            "exam_date": w.get("exam_date"),
            "minutes_per_day": w.get("minutes_per_day"),
            "archived": int(w.get("archived") or 0),
        })
    catalog = []
    for sid, s in proto_subs.items():
        catalog.append({"id": sid, "name": s.get("name"),
                        "lessons_total": len(s.get("lessons") or []),
                        "source": "extra" if sid in extra_ids else "base"})
    # legacy_plan：只读旧 plan.json / kv plan.*，不写
    legacy = {"exam_date": None, "minutes_per_day": None,
              "vocab_minutes": None, "source": "none"}
    try:
        fc = planner.plan_file()
    except Exception:
        fc = {}
    try:
        kd = store.kv_get(planner.KV_DATE)
        km = store.kv_get(planner.KV_MIN)
        kvv = store.kv_get(planner.KV_VOCAB)
    except Exception:
        kd = km = kvv = None
    ex = fc.get("exam_date") or kd
    mi = fc.get("minutes_per_day") if fc.get("minutes_per_day") is not None else km
    vo = fc.get("vocab_minutes") if fc.get("vocab_minutes") is not None else kvv
    try:
        mi = int(mi) if mi not in (None, "") else None
    except (TypeError, ValueError):
        mi = None
    try:
        vo = int(vo) if vo not in (None, "") else None
    except (TypeError, ValueError):
        vo = None
    legacy = {"exam_date": ex or None, "minutes_per_day": mi,
              "vocab_minutes": vo,
              "source": ("plan.json" if fc else ("kv" if (kd or km or kvv) else "none"))}
    return {"ok": True, "current": _ws_brief(cur_ws), "workspaces": items,
            "catalog": catalog, "legacy_plan": legacy}


# ---------------------------------------------------------------- 课堂视频封面
@router.get("/api/lesson/cover")
def api_lesson_cover(lesson_id: str = ""):
    """课堂 <video> 的预览图：优先本机 img/courses/<bvid>.jpg，其次缓存，最后联网抓 B 站封面。
    只读封面图，不改任何学习数据；查不到就返回 404，让前端保持黑底而不是假图。"""
    lid = str(lesson_id or "").strip()
    if not lid:
        return Response(status_code=404)
    try:
        p = datahub.proto()
        owner, hit = datahub.find_lesson(p, lid)
    except Exception:
        owner, hit = None, None
    if not owner:
        return Response(status_code=404)
    sid = str(owner.get("id") or "")
    bvid = str(owner.get("bvid") or "")
    cover = str(owner.get("cover") or "")
    if not sid:
        return Response(status_code=404)

    def serve(path: Path):
        media = "image/png" if path.suffix.lower() == ".png" else (
            "image/webp" if path.suffix.lower() == ".webp" else "image/jpeg")
        return FileResponse(str(path), media_type=media,
                            headers={"Cache-Control": "public, max-age=86400"})

    cache_dir = Path(config.APP_DATA_DIR) / "covers"
    for ext in (".jpg", ".png", ".webp"):
        f = cache_dir / (sid + ext)
        if f.is_file():
            return serve(f)
    cands = []
    if cover and not cover.lower().startswith(("http://", "https://")):
        cands.append(Path(config.APP_DIR) / "web" / cover.lstrip("/"))
    if bvid:
        cands.append(Path(config.APP_DIR) / "web" / "img" / "courses" / (bvid + ".jpg"))
    for f in cands:
        try:
            if f.is_file():
                return serve(f)
        except OSError:
            pass
    if cover.lower().startswith(("http://", "https://")):
        try:
            req = urllib.request.Request(cover, headers={
                "User-Agent": "Mozilla/5.0", "Referer": "https://www.bilibili.com/"})
            with urllib.request.urlopen(req, timeout=6) as r:
                data = r.read(3 * 1024 * 1024)
            if data:
                ext = ".png" if data[:8] == b"\x89PNG\r\n\x1a\n" else ".jpg"
                cache_dir.mkdir(parents=True, exist_ok=True)
                f = cache_dir / (sid + ext)
                f.write_bytes(data)
                return serve(f)
        except Exception:
            pass
    return Response(status_code=404)
