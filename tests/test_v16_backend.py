# -*- coding: utf-8 -*-
"""v16 后端能力回归测试（N1–N14 + W1 + 必要 C 项）。

全部使用临时目录 / 临时数据库 / 临时配置，不触碰 data/study.db 与 server/config.local.json。
运行：python -m pytest -q tests/test_v16_backend.py
"""
import hashlib
import json
import os
import shutil
import sqlite3
import sys
import tempfile
import time

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

REAL_DB = os.path.join(ROOT, "data", "study.db")
REAL_CFG = os.path.join(ROOT, "server", "config.local.json")


def _stat(p):
    try:
        st = os.stat(p)
        with open(p, "rb") as f:
            h = hashlib.sha1(f.read()).hexdigest()
        return (st.st_size, int(st.st_mtime), h)
    except OSError:
        return None


_GUARD_PATHS = [REAL_DB, REAL_DB + "-wal", REAL_DB + "-shm",
                REAL_CFG, REAL_CFG + "-wal", REAL_CFG + "-shm"]
_GUARD_BEFORE = {p: _stat(p) for p in _GUARD_PATHS}

# ---------------------------------------------------------------- 测试 fixture 数据
_FIX = tempfile.mkdtemp(prefix="v16_fix_")


def _wjson(name, data):
    p = os.path.join(_FIX, name)
    with open(p, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)
    return p


PROTO_JSON = _wjson("proto.json", {
    "built_at": "test",
    "kpi": {"vocab_total": 10},
    "subjects": [
        {"id": "english", "name": "英语", "score": 2, "accent": "en", "kind": "video",
         "lessons": [
             {"id": "english-1", "title": "英语第一讲", "chapter": "第一章", "dur": 600},
             {"id": "english-2", "title": "英语第二讲", "chapter": "第二章", "dur": 600},
         ]},
        {"id": "math", "name": "高数", "score": 3, "kind": "video",
         "lessons": [
             {"id": "math-1", "title": "定积分入门", "chapter": "定积分", "dur": 1200},
             {"id": "math-2", "title": "定积分计算", "chapter": "定积分", "dur": 1200},
         ]},
        {"id": "cs", "name": "计算机", "score": 1.5, "kind": "video",
         "lessons": [
             {"id": "cs-1", "title": "计算机第一讲", "chapter": "第一章", "dur": 600},
             {"id": "cs-2", "title": "计算机第二讲", "chapter": "第二章", "dur": 600},
         ]},
    ],
    "resources": [
        {"label": "高数讲义", "file": "math.pdf", "kind": "pdf", "kb": 100, "pdf": 1},
        {"label": "英语讲义", "file": "eng.pdf", "kind": "pdf", "kb": 50, "pdf": 1},
    ],
    "vocab": {
        "current": {"key": "Unit 1|Lesson 1", "lesson_ids": ["english-1"],
                    "lesson_id": "english-1",
                    "words": [{"w": "apple", "ph": "/ˈæpl/", "pos": "n", "cn": "苹果"}]},
        "groups_words": {"Unit 1|Lesson 1": [
            {"w": "apple", "ph": "/ˈæpl/", "pos": "n", "cn": "苹果"}]},
        "lists": [{"id": "book1", "name": "核心词", "count": 10}],
        "by_unit": [{"unit": "Unit 1", "lessons": [{"name": "Lesson 1",
                                                     "key": "Unit 1|Lesson 1"}]}],
    },
    "wordmap": {"summary": {}, "lesson_index": {"english-1": "Unit 1|Lesson 1"}},
    "exercise_bank": {"id": "grammar", "name": "英语语法", "subject": "english",
                      "total": 2, "parts": [{"name": "P1", "n": 2}],
                      "questions": [
                          {"no": 1, "part": "P1", "stem": "定积分题干",
                           "ans": "A", "explain": "定积分的官方解析", "topic": "定积分",
                           "opts": {"A": "a", "B": "b", "C": "c", "D": "d"}},
                          {"no": 2, "part": "P1", "stem": "阅读理解题干",
                           "ans": "B", "explain": "阅读理解的官方解析", "topic": "阅读理解",
                           "opts": {"A": "a", "B": "b", "C": "c", "D": "d"}},
                      ]},
    "point_cards": [],
})

EXAM_JSON = _wjson("exam_papers.json", {"papers": [{
    "id": "ep1", "name": "测试真题卷", "region": "测试", "year": 2023,
    "subject": "english", "answers": True, "origin": "builtin",
    "groups": [
        {"type": "single", "label": "单项选择", "material": None, "questions": [
            {"no": 1, "orig": 1, "stem": "Q1", "opts": {"A": "a", "B": "b", "C": "c", "D": "d"}, "ans": "A"},
            {"no": 2, "orig": 2, "stem": "Q2 多选", "opts": {"A": "a", "B": "b", "C": "c", "D": "d"}, "ans": "AC"},
            {"no": 3, "orig": 3, "stem": "Q3 填空", "opts": {}, "ans": "正确"},
            {"no": 4, "orig": 4, "stem": "Q4 填空", "opts": {}, "ans": "错误"},
        ]},
        {"type": "blank", "label": "语法填空", "material": "Some material five.",
         "questions": [
             {"no": 5, "orig": 5, "stem": "Q5 无答案", "opts": {}, "ans": None},
             {"no": 6, "orig": 6, "stem": "Q6 非判分", "opts": {}, "ans": "x"},
         ]},
    ],
}]})

CARDS_JSON = _wjson("point_cards.json", {"lists": []})

WRITING_JSON = _wjson("writing_bank.json", {"items": [
    {"id": "w2021", "year": 2021, "kind": "邀请信", "max_score": 15, "min_words": 80,
     "prompt": "Write an invitation letter.", "points": ["时间"], "vocab": [["时间", "time"]]},
    {"id": "w2022", "year": 2022, "kind": "议论文", "max_score": 15, "min_words": 100,
     "prompt": "Write an argumentative essay.", "points": [], "vocab": []},
    {"id": "w2023", "year": 2023, "kind": "通知", "max_score": 15, "min_words": 80,
     "prompt": "Write a notice.", "points": [], "vocab": []},
]})

_INIT_TMP = tempfile.mkdtemp(prefix="v16_init_")
_INIT_CFG = {
    "APP_DATA_DIR": os.path.join(_INIT_TMP, "data"),
    "BACKUP_DIR": os.path.join(_INIT_TMP, "backup"),
    "PROTO_DATA": PROTO_JSON,
    "EXAM_PAPERS": EXAM_JSON,
    "POINT_CARDS": CARDS_JSON,
    "WRITING_BANK": WRITING_JSON,
    "SOURCE_DATA_DIR": _FIX,
    "PROGRESS_JSON": os.path.join(_INIT_TMP, "progress.json"),
    "PROGRESS_BACKUP_DIR": os.path.join(_INIT_TMP, "backup"),
    "LOCAL_CONFIG_PATH": os.path.join(_INIT_TMP, "config.local.json"),
    "COURSES_EXTRA": os.path.join(_FIX, "courses_extra.json"),
    "VOCAB_EXTRA": os.path.join(_FIX, "vocab_extra.json"),
    "PAPERS_EXTRA": os.path.join(_FIX, "papers_extra.json"),
    "GEN_QUESTIONS": os.path.join(_FIX, "gen_questions.json"),
    "ENABLE_LLM": False, "ENABLE_SEARCH": False, "ENABLE_BCZ": False,
    "SYNC_ENABLED": False, "HOST": "127.0.0.1", "PORT": 0,
}
_INIT_CFG_PATH = os.path.join(_INIT_TMP, "config.json")
with open(_INIT_CFG_PATH, "w", encoding="utf-8") as _f:
    json.dump(_INIT_CFG, _f, ensure_ascii=False)

# 必须在 import server.* 之前设置
os.environ["MDSA_CONFIG"] = _INIT_CFG_PATH

from fastapi.testclient import TestClient  # noqa: E402

from server import (agent, config, datahub, kb, llmcfg, main, mastery,  # noqa: E402
                    modes, perm, planner, store, tools, v16api, workspaces,
                    writing)
from server import redact  # noqa: E402

client = TestClient(main.app)


def _clear_caches():
    for name in ("_proto_cache", "_exam_cache", "_extra_cache", "_vocab_cache",
                 "_card_cache", "_paper_extra_cache", "_sent_cache", "_imp_cache",
                 "_gen_cache"):
        d = getattr(datahub, name, None)
        if isinstance(d, dict):
            for k in list(d.keys()):
                d[k] = None if k != "index" else None
    writing._BANK = None
    v16api._COVERAGE_CACHE.clear()
    c = getattr(kb._CONN, "c", None)
    if c is not None:
        try:
            c.close()
        except Exception:
            pass
        try:
            delattr(kb._CONN, "c")
        except Exception:
            pass


@pytest.fixture(autouse=True, scope="session")
def _guard_real_files():
    yield
    for _p, _before in _GUARD_BEFORE.items():
        assert _stat(_p) == _before, "测试期间真实数据/配置被改动了：%s" % _p
    shutil.rmtree(_FIX, ignore_errors=True)
    shutil.rmtree(_INIT_TMP, ignore_errors=True)


@pytest.fixture
def env(tmp_path, monkeypatch):
    data = tmp_path / "data"
    data.mkdir()
    monkeypatch.setattr(config, "DB_PATH", str(tmp_path / "study.db"))
    monkeypatch.setattr(config, "APP_DATA_DIR", str(data))
    monkeypatch.setattr(config, "BACKUP_DIR", str(tmp_path / "backup"))
    monkeypatch.setattr(config, "PROGRESS_BACKUP_DIR", str(tmp_path / "backup"))
    monkeypatch.setattr(config, "LOCAL_CONFIG_PATH", str(tmp_path / "config.local.json"))
    monkeypatch.setattr(config, "PROGRESS_JSON", str(tmp_path / "progress.json"))
    monkeypatch.setattr(config, "COURSES_EXTRA", str(data / "courses_extra.json"))
    monkeypatch.setattr(config, "VOCAB_EXTRA", str(data / "vocab_extra.json"))
    monkeypatch.setattr(config, "PAPERS_EXTRA", str(data / "papers_extra.json"))
    monkeypatch.setattr(config, "GEN_QUESTIONS", str(data / "gen_questions.json"))
    monkeypatch.setattr(config, "PROTO_DATA", PROTO_JSON)
    monkeypatch.setattr(config, "EXAM_PAPERS", EXAM_JSON)
    monkeypatch.setattr(config, "POINT_CARDS", CARDS_JSON)
    monkeypatch.setattr(config, "WRITING_BANK", WRITING_JSON)
    monkeypatch.setattr(config, "SOURCE_DATA_DIR", _FIX)
    monkeypatch.setattr(config, "ENABLE_LLM", False)
    monkeypatch.setattr(config, "ENABLE_SEARCH", False)
    monkeypatch.setattr(config, "ENABLE_BCZ", False)
    monkeypatch.setattr(config, "LLM_BASE_URL", "https://api.deepseek.com")
    monkeypatch.setattr(config, "LLM_MODEL", "deepseek-chat")
    monkeypatch.setattr(config, "LLM_API_KEY", "")
    monkeypatch.setattr(planner, "PLAN_FILE", str(tmp_path / "plan.json"))
    assert "v16_" in config.DB_PATH or str(tmp_path) in config.DB_PATH
    assert os.path.abspath(config.DB_PATH) != os.path.abspath(REAL_DB)
    assert os.path.abspath(config.LOCAL_CONFIG_PATH) != os.path.abspath(REAL_CFG)
    _clear_caches()
    store.init()
    # 默认权限/模式归位
    store.kv_set("perm.mode", "auto")
    store.kv_set("agent.mode", "standard")
    yield tmp_path


def make_ws(wid="w-t1", name="测试工作区", subjects=("english", "math"),
            exam_date="2027-03-15", minutes_per_day=120):
    con = store.connect()
    try:
        workspaces.create(con, name, wid=wid, subjects=list(subjects),
                          exam_date=exam_date, minutes_per_day=minutes_per_day)
        workspaces.set_current(con, wid)
    finally:
        con.close()
    return wid


def post_tool(name, args=None, confirm=False):
    r = client.post("/api/tool/%s" % name, json={"args": args or {}, "confirm": confirm})
    assert r.status_code == 200
    return r.json()


def counts():
    con = store.connect()
    try:
        return {t: con.execute("SELECT COUNT(*) c FROM %s" % t).fetchone()["c"]
                for t in ("events", "tool_calls", "kv", "answers", "notes",
                          "exam_sessions", "writings", "error_tags")}
    finally:
        con.close()


# ================================================================ notes 迁移
def _make_legacy_db(path):
    con = sqlite3.connect(path)
    con.executescript("""
        CREATE TABLE notes(
          lesson_id TEXT PRIMARY KEY,
          text TEXT,
          pos_sec REAL DEFAULT 0,
          updated_ts TEXT,
          alt_text TEXT,
          alt_ts TEXT,
          workspace_id TEXT
        );
        CREATE INDEX ix_notes_ws ON notes(workspace_id);
        INSERT INTO notes(lesson_id,text,pos_sec,updated_ts,workspace_id)
          VALUES('english-1','旧笔记一',12,'2026-01-01 10:00:00','w-old');
        INSERT INTO notes(lesson_id,text,pos_sec,updated_ts,workspace_id)
          VALUES('math-1','旧笔记二',0,'2026-01-02 10:00:00',NULL);
    """)
    con.commit()
    con.close()


def test_notes_migration_rollback_then_idempotent(env, monkeypatch):
    dbp = str(env / "legacy.db")
    _make_legacy_db(dbp)
    monkeypatch.setattr(config, "DB_PATH", dbp)
    store._NOTES_MIGRATE_HOOK = lambda mcon: (_ for _ in ()).throw(RuntimeError("boom"))
    try:
        store.init()
        assert "boom" in (store.notes_migrate_error() or "")
        con = sqlite3.connect(dbp)
        cols = {r[1] for r in con.execute("PRAGMA table_info(notes)").fetchall()}
        assert "id" not in cols
        assert con.execute("SELECT COUNT(*) FROM notes").fetchone()[0] == 2
        assert not con.execute("SELECT 1 FROM sqlite_master WHERE type='table' "
                               "AND name='notes_legacy_v1'").fetchone()
        con.close()
    finally:
        store._NOTES_MIGRATE_HOOK = None
    store.init()
    assert store.notes_migrate_error() is None
    con = sqlite3.connect(dbp)
    con.row_factory = sqlite3.Row
    cols = {r["name"] for r in con.execute("PRAGMA table_info(notes)").fetchall()}
    assert {"id", "created_at", "uid", "workspace_id"} <= cols
    rows = [dict(r) for r in con.execute("SELECT * FROM notes ORDER BY id").fetchall()]
    assert len(rows) == 2
    assert rows[0]["uid"] == "legacy-note-english-1"
    assert rows[0]["created_at"] == rows[0]["updated_ts"]
    assert con.execute("SELECT 1 FROM sqlite_master WHERE type='table' "
                       "AND name='notes_legacy_v1'").fetchone()
    idx = {r["name"]: r["tbl_name"] for r in con.execute(
        "SELECT name, tbl_name FROM sqlite_master WHERE type='index'").fetchall()}
    for name in ("ix_notes_lesson_v2", "ix_notes_ws_v2", "ux_notes_uid_v2"):
        assert idx.get(name) == "notes"
    con.close()
    backups = [x for x in os.listdir(config.BACKUP_DIR) if x.endswith(".db")]
    rowjs = [x for x in os.listdir(config.BACKUP_DIR) if x.endswith(".rows.json")]
    assert len(backups) == 1 and len(rowjs) == 1
    # 幂等：再跑一次不重复备份
    store.init()
    assert len([x for x in os.listdir(config.BACKUP_DIR) if x.endswith(".db")]) == 1
    assert store.get_note("english-1")["text"] == "旧笔记一"


def test_notes_merge_by_uid_and_kb_ref(env, monkeypatch):
    make_ws("w-a", subjects=("english",))
    n1 = store.create_note("english-1", "hello", 3, workspace_id="w-a")
    # merge 同 uid 新者赢 + 旧版本进 alt
    bundle = {"tables": {"notes": [
        {"uid": n1["uid"], "lesson_id": "english-1", "text": "hello v2",
         "pos_sec": 4, "updated_ts": "2099-01-01 00:00:00", "workspace_id": "w-a"},
        {"uid": "new-uid-x", "lesson_id": "english-2", "text": "新笔记",
         "pos_sec": 0, "created_at": "2026-01-01 00:00:00",
         "updated_ts": "2026-01-01 00:00:00", "workspace_id": "w-a"},
    ]}}
    res = store.merge_bundle(bundle)
    assert res["added"]["notes"] == 1
    assert res["updated"]["notes"] == 1
    got = store.get_note_by_id(n1["id"])
    assert got["text"] == "hello v2" and got["alt_text"] == "hello"
    # kb.index_note ref 用 lesson_id#n<id>，文本带讲次标题
    cap = {}

    def fake_put_many(items):
        cap["items"] = items
        return {"added": len(items)}
    monkeypatch.setattr(kb, "put_many", fake_put_many)
    kb.index_note("english-1", "hello v2", note_id=n1["id"])
    it = cap["items"][0]
    assert it["ref"] == "english-1#n%s" % n1["id"]
    assert "英语第一讲" in it["text"]


# ================================================================ W1 / N6 / N5
def test_w1_options_and_resources(env):
    make_ws("w-t1", name="测试工作区", subjects=("english", "math"),
            exam_date="2027-03-15", minutes_per_day=120)
    before = counts()
    r = client.get("/api/v16/workspaces/options").json()
    assert r["ok"] and r["current"]["id"] == "w-t1"
    w = r["workspaces"][0]
    assert w["subject_count"] == 2
    assert {s["subject_id"] for s in w["subjects"]} == {"english", "math"}
    assert w["lessons_total"] == 4 and w["lessons_done"] == 0
    assert any(c["id"] == "english" and c["source"] == "base" for c in r["catalog"])
    assert r["legacy_plan"]["source"] in ("none", "kv", "plan.json")
    assert counts() == before
    # N6 resources
    res = client.get("/api/resources").json()
    assert res["ok"] and res["total"] == 2 and res["scope"] == "global"
    res2 = client.get("/api/resources", params={"subject": "math"}).json()
    assert res2["ok"] and res2["total"] == 0 and "无法" in res2["note"]
    # /api/base.resources 也返回（旧前端修复）
    base = client.get("/api/base").json()
    assert len(base["resources"]) == 2
    assert base["ws"]["id"] == "w-t1"


def test_n5_explorables_match(env, monkeypatch):
    spec = json.load(open(os.path.join(ROOT, "explorables", "jifen", "spec.json"),
                          encoding="utf-8"))
    assert isinstance(spec.get("match"), dict) and spec["match"].get("topics")
    assert not hasattr(v16api.explorables, "DEFAULT_MATCH")
    r = client.get("/api/explorables/match", params={"topic": "定积分"}).json()
    assert r["ok"] and r["matched"] and r["artifact"]["id"] == "jifen"
    r = client.get("/api/explorables/match",
                   params={"topic": "定积分计算", "subject": "math"}).json()
    assert r["matched"]
    r = client.get("/api/explorables/match", params={"subject": "数学"}).json()
    assert r["matched"]
    r = client.get("/api/explorables/match",
                   params={"topic": "阅读理解", "subject": "math"}).json()
    assert not r["matched"]
    r = client.get("/api/explorables/match", params={"topic": "阅读理解"}).json()
    assert not r["matched"]
    r = client.get("/api/explorables/match",
                   params={"source": "grammar780", "ref": "1"}).json()
    assert not r["matched"]
    # 具体题（带 source+ref）不能按科目兜底，否则同科所有题都显示同一个定积分组件
    r = client.get("/api/explorables/match",
                   params={"source": "ai-gen-math", "ref": "1", "subject": "math"}).json()
    assert not r["matched"]
    r = client.get("/api/explorables/match",
                   params={"source": "ai-gen-math", "ref": "1", "subject": "math",
                           "topic": "函数的定义"}).json()
    assert not r["matched"]
    # 具体题即使 topic 命中「定积分」，只要题干不是同一道题，也不能套固定组件
    r = client.get("/api/explorables/match",
                   params={"source": "ai-gen-math", "ref": "1", "subject": "math",
                           "topic": "定积分", "stem": "求函数 f(x)=x^2 的导数"}).json()
    assert not r["matched"]
    # 题干与原题一致（∫ 与 2x+1 同时出现）才显示定积分动手件
    r = client.get("/api/explorables/match",
                   params={"source": "ai-gen-math", "ref": "1", "subject": "math",
                           "topic": "定积分", "stem": "计算 ∫₀¹ (2x+1)³ dx"}).json()
    assert r["matched"] and r["artifact"]["id"] == "jifen"
    # 主题匹配时才显示对应动手件（5 个已发布件各自匹配自己的主题）
    r = client.get("/api/explorables/match",
                   params={"topic": "单链表反转", "subject": "cs"}).json()
    assert r["matched"] and r["artifact"]["id"] == "list"
    r = client.get("/api/explorables/match",
                   params={"topic": "DNA半保留复制", "subject": "politics"}).json()
    assert r["matched"] and r["artifact"]["id"] == "dna"
    r = client.get("/api/explorables/match",
                   params={"topic": "化学平衡移动", "subject": "数学"}).json()
    assert r["matched"] and r["artifact"]["id"] == "balance"
    r = client.get("/api/explorables/match",
                   params={"topic": "地转偏向力", "subject": "politics"}).json()
    assert r["matched"] and r["artifact"]["id"] == "coriolis"
    # 没有任何参数 → 明确报缺少条件
    assert client.get("/api/explorables/match").json()["matched"] is False
    # artifact 不存在 → 永不匹配
    monkeypatch.setattr(v16api.explorables, "ARTIFACT_DIR", str(env / "nope"))
    r = client.get("/api/explorables/match", params={"topic": "定积分"}).json()
    assert r["matched"] is False


# ================================================================ exam N1/N2 + C11/C12/C13/C10
def test_exam_full_submit_result_and_legacy_fallback(env):
    wid = make_ws("w-t1", subjects=("english",))
    before = counts()
    r = client.get("/api/exam/papers/ep1/full").json()
    assert r["ok"] and r["count"] == 6 and r["answered_count"] == 0
    assert all(q["ans"] is None for q in r["questions"])
    assert r["groups"][0]["judgeable"] is True
    assert r["groups"][1]["judgeable"] is False
    r2 = client.get("/api/exam/papers/ep1/full", params={"with_answer": 1}).json()
    assert r2["questions"][0]["ans"] == "A"
    assert client.get("/api/exam/papers/nope/full").json()["ok"] is False

    # C11 grade_answer：多选 CA==AC、中文填空、无答案不写、reveal=False 不泄 ans/ok
    g = post_tool("grade_answer", {"kind": "exam", "part": "ep1", "qno": 2,
                                   "chosen": ["C", "A"]})
    assert g["ok"] and g["data"]["ok"] is True and g["data"]["ans"] == "AC"
    g = post_tool("grade_answer", {"kind": "exam", "part": "ep1", "qno": 3,
                                   "chosen": "正确", "reveal": False})
    assert g["ok"] and "ans" not in g["data"] and "ok" not in g["data"]
    assert g["data"]["judged"] is True
    ans_before = counts()["answers"]
    g = post_tool("grade_answer", {"kind": "exam", "part": "ep1", "qno": 5,
                                   "chosen": "x"})
    assert g["ok"] and g["data"]["judged"] is False and g["data"]["ok"] is None
    assert counts()["answers"] == ans_before
    # subject 取卷面（english），写入落在当前工作区
    con = store.connect()
    try:
        row = con.execute("SELECT subject, workspace_id FROM answers ORDER BY id DESC LIMIT 1").fetchone()
        assert row["subject"] == "english" and row["workspace_id"] == wid
    finally:
        con.close()

    # C12 批量交卷
    t_events_before = store.learning_seconds(workspace_id=wid)
    sub = post_tool("submit_exam", {"paper_id": "ep1", "seconds": 120, "answers": [
        {"qno": 1, "chosen": "A"}, {"qno": 2, "chosen": ["C", "A"]},
        {"qno": 3, "chosen": "正确"}, {"qno": 4, "chosen": "正确"},
        {"qno": 5, "chosen": "x"}, {"qno": 6, "chosen": "x"},
        {"qno": "bad", "chosen": "A"},
    ]})
    assert sub["ok"], sub
    d = sub["data"]
    assert d["totals"]["judgeable"] == 4 and d["totals"]["answered"] == 4
    assert d["totals"]["right"] == 3 and d["totals"]["wrong"] == 1
    assert d["totals"]["pending"] == 2 and d["totals"]["scored"] == 75.0
    assert len(d["wrong"]) == 1 and d["wrong"][0]["qno"] == 4
    assert {p["qno"] for p in d["pending_review"]} == {5, 6}
    assert d["skipped"] == 1
    # 无答案题不写 answers / 事件
    con = store.connect()
    try:
        q5 = con.execute("SELECT COUNT(*) c FROM answers WHERE part='ep1' AND qno=5").fetchone()["c"]
        assert q5 == 0
        sess = con.execute("SELECT * FROM exam_sessions WHERE id=?",
                           (d["session_id"],)).fetchone()
        assert sess["workspace_id"] == wid
    finally:
        con.close()
    # exam_tick 计入学习时长
    after_sec = store.learning_seconds(workspace_id=wid)
    assert after_sec["total"] == t_events_before["total"] + 120
    stats = post_tool("stats_overview")["data"]
    assert stats["time"]["total_minutes"] >= 2.0
    assert stats["words"]["due_total"] == stats["words"]["in_memory"]
    assert stats["exam_bank_total"] == 4

    # N2 结果回看（新会话）
    res = client.get("/api/exam/results/%s" % d["session_id"]).json()
    assert res["ok"] and res["session"]["workspace_id"] == wid
    assert res["totals"]["scored"] == 75.0
    assert res["totals"]["pending"] == 2
    assert len(res["wrong"]) == 1 and res["wrong"][0]["ref"] == "ep1|4"
    assert any(p["qno"] == 5 for p in res["pending"])
    assert all(x["chosen"] is not None for x in res["detail"])
    assert client.get("/api/exam/results/999999").json()["ok"] is False

    # 旧会话（无 chosen/ans、无 workspace_id）回查事件定序
    con = store.connect()
    try:
        cur = con.execute(
            "INSERT INTO exam_sessions(ts,paper_id,judgeable,answered,right,raw,"
            "max_raw,scored,seconds,detail,uid) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
            ("2026-01-01 10:00:00", "ep1", 4, 2, 1, 1.0, 4.0, 25.0, 60,
             json.dumps([{"qno": 1, "type": "single", "ok": 0, "each": 1.0},
                         {"qno": 2, "type": "single", "ok": 1, "each": 1.0}]),
             "old-sess-1"))
        sid_old = cur.lastrowid
        con.execute("INSERT INTO events(ts,kind,part,qno,ok,payload,uid,workspace_id)"
                    " VALUES('2026-01-01 09:59:00','exam_answer','ep1',1,0,'chosen=B','u-old-1',NULL)")
        con.execute("INSERT INTO events(ts,kind,part,qno,ok,payload,uid,workspace_id)"
                    " VALUES('2026-01-01 10:30:00','exam_answer','ep1',1,1,'chosen=A','u-old-2',NULL)")
        con.execute("INSERT INTO events(ts,kind,part,qno,ok,payload,uid,workspace_id)"
                    " VALUES('2026-01-01 09:58:00','exam_answer','ep1',2,1,'chosen=AC','u-old-3',NULL)")
        con.commit()
    finally:
        con.close()
    old = client.get("/api/exam/results/%d" % sid_old).json()
    assert old["ok"] and old["session"]["legacy"] is True
    d1 = next(x for x in old["detail"] if x["qno"] == 1)
    assert d1["chosen"] == "B"           # 只取 session 之前最近一条，不取 10:30 的
    assert d1["ans"] == "A"
    d2 = next(x for x in old["detail"] if x["qno"] == 2)
    assert d2["chosen"] == "AC"

    # 旧逐题 submit_exam（answers 省略）仍可用
    old_sub = post_tool("submit_exam", {"paper_id": "ep1"})
    assert old_sub["ok"] and old_sub["data"]["totals"]["judgeable"] == 4

    # C10 list_exam_papers attempts/best/last_session 按工作区
    lp = post_tool("list_exam_papers")["data"]
    p0 = lp["papers"][0]
    assert p0["attempts"] >= 2 and p0["best"] is not None
    assert p0["last_session"] and "answered" in p0["last_session"]

    # C13 list_errors tag / wrong_count / 工作区隔离
    post_tool("tag_error", {"qno": 4, "part": "ep1", "tag": "粗心"})
    le = post_tool("list_errors", {"limit": 50})["data"]
    e4 = next(e for e in le["errors"] if e["qno"] == 4)
    assert e4["tag"] == "粗心" and e4["wrong_count"] >= 1
    # 另一个工作区看不到（w-t2 没有作答，list_errors 必须为空）
    make_ws("w-t2", name="空工作区", subjects=("math",))
    le2 = post_tool("list_errors", {"limit": 50})["data"]
    assert le2["errors"] == [] and le2["count"] == 0
    con = store.connect()
    try:
        wid2 = store.current_workspace_id()
        assert wid2 == "w-t2"
        cnt = con.execute("SELECT COUNT(*) c FROM answers WHERE workspace_id=?",
                          ("w-t2",)).fetchone()["c"]
        assert cnt == 0
    finally:
        con.close()


# ================================================================ notes N3/N4 + C14/15/16
def test_notes_api_and_tools(env):
    make_ws("w-t1", subjects=("english", "math"))
    before = counts()
    r = client.post("/api/notes", json={"lesson_id": "english-1", "text": "第一条",
                                        "pos_sec": 12})
    assert r.status_code == 200
    d = r.json()
    assert d["ok"] and d["action"] == "created"
    nid = d["note"]["id"]
    assert d["note"]["subject"] == "english"
    assert d["note"]["lesson_title"] == "英语第一讲"
    assert d["note"]["chapter"] == "第一章"
    assert d["note"]["created_at"] and d["note"]["updated_at"] == d["note"]["updated_ts"]
    assert counts()["events"] == before["events"] + 1
    # 空文本新建拒绝
    r = client.post("/api/notes", json={"lesson_id": "english-1", "text": "  "}).json()
    assert r["ok"] is False and "空" in r["error"]
    # 更新
    r = client.post("/api/notes", json={"id": nid, "text": "第一条改", "pos_sec": 20}).json()
    assert r["ok"] and r["action"] == "updated"
    assert r["note"]["id"] == nid and r["note"]["text"] == "第一条改"
    assert r["note"]["created_at"] == d["note"]["created_at"]
    # 第二条（同讲多条）
    r2 = client.post("/api/notes", json={"lesson_id": "english-1", "text": "第二条"}).json()
    assert r2["ok"] and r2["note"]["id"] != nid
    # 跨工作区 workspace_id 被拒
    assert client.post("/api/notes", json={"lesson_id": "english-1", "text": "x",
                                           "workspace_id": "w-other"}).json()["ok"] is False
    # 其它工作区行不可改/删
    n_other = store.create_note("english-1", "别人", 0, workspace_id="w-other")
    assert client.post("/api/notes", json={"id": n_other["id"], "text": "改"}).json()["ok"] is False
    assert client.delete("/api/notes/%s" % n_other["id"]).json()["ok"] is False
    # 旧工具 C14：无 id/action 按讲更新最近一条（不新增）
    n_before = counts()["notes"]
    t = post_tool("save_note", {"lesson_id": "english-1", "text": "旧工具写",
                                "pos_sec": 5})
    assert t["ok"] and t["data"]["note"]["id"] in (nid, r2["note"]["id"])
    assert counts()["notes"] == n_before
    # action=create 新建
    t2 = post_tool("save_note", {"lesson_id": "english-2", "text": "新建一条",
                                 "action": "create"})
    assert t2["ok"] and t2["data"]["id"]
    c14_id = t2["data"]["id"]
    # C14 note_id 更新
    t3 = post_tool("save_note", {"note_id": c14_id, "text": "C14 改"})
    assert t3["ok"] and t3["data"]["note"]["text"] == "C14 改"
    # C15 lesson_notes：带 id/created_at、章节骨架（含 0 条）、按工作区
    ln = post_tool("lesson_notes", {"limit": 100})["data"]
    assert ln["total"] >= 3
    assert all(it.get("id") for it in ln["items"])
    assert any(ch["chapter"] == "第二章" and ch["n"] >= 1 for ch in ln["chapters"])
    assert any(ch["chapter"] == "第一章" for ch in ln["chapters"])
    assert all(it["id"] != n_other["id"] for it in ln["items"])
    # subject=english 时 chapters/subjects 也不得混入 math
    le = post_tool("lesson_notes", {"subject": "english", "limit": 100})["data"]
    assert le["items"] and all(it["subject"] == "english" for it in le["items"])
    assert all(ch["subject"] == "english" for ch in le["chapters"])
    assert [x["id"] for x in le["subjects"]] == ["english"]
    # C16 get_note：按 id、按讲次 items[]
    gn = post_tool("get_note", {"note_id": c14_id})["data"]
    assert gn["note"]["text"] == "C14 改"
    gn2 = post_tool("get_note", {"lesson_id": "english-1"})["data"]
    assert gn2["note"] and len(gn2["items"]) >= 2
    gn_other = post_tool("get_note", {"note_id": n_other["id"]})["data"]
    assert gn_other.get("error") == "not_found" and gn_other["note"] is None
    # N4 删除
    r = client.delete("/api/notes/%s" % c14_id).json()
    assert r["ok"] and r["deleted_id"] == int(c14_id) and r["remaining"] >= 2
    assert client.delete("/api/notes/%s" % c14_id).json()["ok"] is False
    # NULL 旧行：按 id 可读/改（改后认领当前工作区）/删
    con = store.connect()
    try:
        cur = con.execute(
            "INSERT INTO notes(lesson_id,text,pos_sec,created_at,updated_ts,"
            "workspace_id,uid) VALUES('english-2','NULL旧笔记',0,?,?,NULL,'null-uid-1')",
            ("2025-01-01 00:00:00", "2025-01-01 00:00:00"))
        null_id = cur.lastrowid
        cur = con.execute(
            "INSERT INTO notes(lesson_id,text,pos_sec,created_at,updated_ts,"
            "workspace_id,uid) VALUES('english-2','NULL待删',0,?,?,NULL,'null-uid-2')",
            ("2025-01-01 00:00:00", "2025-01-01 00:00:00"))
        null_del_id = cur.lastrowid
        con.commit()
    finally:
        con.close()
    gn_null = post_tool("get_note", {"note_id": null_id})["data"]
    assert gn_null["note"] and gn_null["note"]["text"] == "NULL旧笔记"
    up_null = client.post("/api/notes", json={"id": null_id, "text": "认领改"}).json()
    assert up_null["ok"] and up_null["note"]["workspace_id"] == "w-t1"
    assert up_null["note"]["text"] == "认领改"
    del_null = client.delete("/api/notes/%s" % null_del_id).json()
    assert del_null["ok"] is True
    # 写门禁：计划模式 / 只读档
    store.kv_set("agent.mode", "plan")
    assert client.post("/api/notes", json={"lesson_id": "english-1",
                                           "text": "x"}).json()["blocked"] is True
    assert client.delete("/api/notes/%s" % nid).json()["blocked"] is True
    store.kv_set("agent.mode", "standard")
    store.kv_set("perm.mode", "readonly")
    assert client.post("/api/notes", json={"lesson_id": "english-1",
                                           "text": "x"}).json()["blocked"] is True
    assert client.delete("/api/notes/%s" % nid).json()["blocked"] is True
    store.kv_set("perm.mode", "auto")
    # 没有当前工作区时写接口拒绝
    con = store.connect()
    try:
        con.execute("DELETE FROM workspace_subs")
        con.execute("UPDATE workspaces SET archived=1")
        con.commit()
    finally:
        con.close()
    assert client.post("/api/notes", json={"lesson_id": "english-1",
                                           "text": "x"}).json()["ok"] is False
    # 无当前工作区 / 显式跨工作区 workspace_id：C14/C16 工具也不得越权
    gn_x = post_tool("get_note", {"note_id": nid})["data"]
    assert gn_x.get("error") == "not_found" and gn_x["note"] is None
    con = store.connect()
    try:
        before_text = con.execute("SELECT text FROM notes WHERE id=?", (nid,)).fetchone()["text"]
    finally:
        con.close()
    sv_x = post_tool("save_note", {"note_id": nid, "text": "被无工作区工具改了"})
    assert sv_x["ok"] is False
    con = store.connect()
    try:
        after_text = con.execute("SELECT text FROM notes WHERE id=?", (nid,)).fetchone()["text"]
    finally:
        con.close()
    assert after_text == before_text
    con = store.connect()
    try:
        other_before = con.execute(
            "SELECT COUNT(*) c FROM notes WHERE workspace_id='w-other'"
        ).fetchone()["c"]
    finally:
        con.close()
    sv_cross = post_tool("save_note", {"workspace_id": "w-other",
                                       "lesson_id": "english-1", "text": "跨区写"})
    assert sv_cross["ok"] is False
    ln_cross = post_tool("lesson_notes", {"workspace_id": "w-other"})
    assert ln_cross["ok"] is False
    con = store.connect()
    try:
        assert con.execute("SELECT COUNT(*) c FROM notes WHERE workspace_id='w-other'"
                           ).fetchone()["c"] == other_before
        assert con.execute("SELECT COUNT(*) c FROM notes WHERE text='跨区写'"
                           ).fetchone()["c"] == 0
    finally:
        con.close()


# ================================================================ N7/N8 + 脱敏
def test_model_accounts_and_redaction(env, monkeypatch):
    r = client.get("/api/model-accounts").json()
    assert r["ok"] and {p["provider"] for p in r["providers"]} == {
        "apikey", "workbuddy", "trae"}
    deep = next(x for x in r["presets"] if x["id"] == "deepseek")
    assert deep["base_url"] == "https://api.deepseek.com" and "model" in deep
    assert set(deep) >= {"id", "name", "base_url", "model"}
    # C19：provider ctx / latency_ms / last_probe_at
    assert all("ctx" in p for p in r["providers"])
    store.kv_set("ai.probe.apikey", json.dumps(
        {"ok": True, "elapsed_ms": 321, "at": "2026-01-01 00:00:00"}))
    r1 = client.get("/api/model-accounts").json()
    ap = next(p for p in r1["providers"] if p["provider"] == "apikey")
    assert ap["latency_ms"] == 321 and ap["last_probe_at"] == "2026-01-01 00:00:00"
    tp = post_tool("ai_providers")["data"]
    ap2 = next(p for p in tp["providers"] if p["provider"] == "apikey")
    assert ap2["latency_ms"] == 321 and "ctx" in ap2
    # 非 apikey 拒绝
    assert client.put("/api/model-accounts/workbuddy",
                      json={"api_key": "x"}).json()["ok"] is False
    # 门禁在写盘之前
    store.kv_set("agent.mode", "plan")
    r = client.put("/api/model-accounts/apikey",
                   json={"base_url": "https://api.deepseek.com", "api_key": "sk-SECRET-SHOULD-NOT-WRITE",
                         "model": "deepseek-chat"}).json()
    assert r["blocked"] is True
    assert not os.path.exists(config.LOCAL_CONFIG_PATH)
    store.kv_set("agent.mode", "standard")
    store.kv_set("perm.mode", "readonly")
    assert client.put("/api/model-accounts/apikey",
                      json={"api_key": "sk-x"}).json()["blocked"] is True
    store.kv_set("perm.mode", "auto")
    # 正常写：只落临时 LOCAL_CONFIG_PATH，响应只回 mask，不写 tool_calls
    tc_before = counts()["tool_calls"]
    r = client.put("/api/model-accounts/apikey",
                   json={"base_url": "https://api.deepseek.com/", "model": "deepseek-chat",
                         "api_key": "sk-SECRET-1234567890abcd", "ctx": 64000}).json()
    assert r["ok"] and r["vendor"] == "apikey" and r["configured"] is True
    assert r["key_masked"] == "sk-…abcd"
    assert "sk-SECRET" not in json.dumps(r, ensure_ascii=False)
    # 保留其它键：先塞一个 BCZ_ACCESS_TOKEN 之类
    with open(config.LOCAL_CONFIG_PATH, "r", encoding="utf-8") as f:
        saved = json.load(f)
    assert saved["LLM_API_KEY"] == "sk-SECRET-1234567890abcd"
    saved["BCZ_ACCESS_TOKEN"] = "keepme"
    with open(config.LOCAL_CONFIG_PATH, "w", encoding="utf-8") as f:
        json.dump(saved, f)
    r2 = client.put("/api/model-accounts/apikey", json={"model": "m2"}).json()
    assert r2["ok"] and r2["model"] == "m2"
    with open(config.LOCAL_CONFIG_PATH, "r", encoding="utf-8") as f:
        after = json.load(f)
    assert after["BCZ_ACCESS_TOKEN"] == "keepme"
    assert after["LLM_API_KEY"] == "sk-SECRET-1234567890abcd"
    assert counts()["tool_calls"] == tc_before
    # tools.call 走 ai_apikey_set：审计参数脱敏为 ***
    store.kv_set("perm.mode", "auto")
    res = post_tool("ai_apikey_set", {"api_key": "sk-SECRET-999999999999",
                                      "model": "audited"}, confirm=True)
    assert res["ok"]
    con = store.connect()
    try:
        last = con.execute("SELECT args FROM tool_calls ORDER BY id DESC LIMIT 1").fetchone()
    finally:
        con.close()
    assert "sk-SECRET-999999999999" not in (last["args"] or "")
    assert '"api_key": "***"' in (last["args"] or "") or '"api_key":"***"' in (last["args"] or "")
    # 脱敏辅助函数
    assert redact.scrub_args("x", {"api_key": "k", "model": "m"}) == {
        "api_key": "***", "model": "m"}
    assert redact.scrub_args("x", {"nested": {"token": "t"}})["nested"]["token"] == "***"
    assert redact.scrub_args("bili_login_poll", {"qrcode_key": "K", "x": "y"}) == {
        "qrcode_key": "***", "x": "y"}


# ================================================================ N9/N10
def test_today_overview_advice_and_coverage_cache(env):
    wid = make_ws("w-t1", subjects=("english",))
    # 造一点数据：背词事件 + 到期词
    store.add_event("grade_word", word="apple", ok=True, workspace_id=wid)
    store.grade_word("apple", True)
    before = counts()
    r = client.get("/api/today/overview").json()
    assert r["ok"] and r["empty"] is False and r["ws"]["id"] == wid
    assert r["stats"]["lessons"]["total"] == 2
    assert "week_days" in r["checkin"] and len(r["checkin"]["week_days"]) == 7
    assert "tiers" in r["mastery"]
    assert [s["id"] for s in r["subjects"]] == ["english"]
    # 只挂 english 时 plan.rows 不含 math/cs
    ids = [row.get("subject") for row in r["plan"]["rows"]]
    assert "math" not in ids and "cs" not in ids
    assert counts() == before
    # workspace_id 非当前被拒
    assert client.get("/api/today/overview",
                      params={"workspace_id": "w-other"}).json()["ok"] is False
    # coverage 缓存（同进程第二次 cached=True 且不写库）；数值与 scope 都要对
    cov1 = client.get("/api/today/overview", params={"coverage": 1}).json()
    assert "coverage" in cov1, cov1.get("warnings")
    assert cov1["coverage"]["scope"] == "all_sources"
    assert cov1["coverage"]["total"] >= 6
    assert cov1["coverage"]["cached"] is False
    cov2 = client.get("/api/today/overview", params={"coverage": 1}).json()
    assert cov2["coverage"]["cached"] is True and cov2["coverage"]["total"] == cov1["coverage"]["total"]
    assert counts() == before
    # N10 advice
    adv = client.get("/api/today/advice").json()
    assert adv["ok"] and adv["source"] == "rule" and adv["rotate_sec"] == 7
    assert len(adv["items"]) <= 5
    assert any(it["id"].startswith("plan-") for it in adv["items"]), adv
    assert counts() == before
    # 空工作区（无当前工作区）
    con = store.connect()
    try:
        con.execute("UPDATE workspaces SET archived=1")
        con.commit()
    finally:
        con.close()
    ov = client.get("/api/today/overview").json()
    assert ov["ok"] and ov.get("reason") == "no_workspace" and ov["stats"]["lessons"]["total"] == 0
    adv0 = client.get("/api/today/advice").json()
    assert adv0["ok"] and adv0["items"] == []
    # 已挂 0 科的工作区：coverage 是全源口径（不再被 _ws_scope 早退成 0 并缓存）；
    # advice 不编「去背词」，空态给 empty_reason
    make_ws("w-zero", name="零科", subjects=(), exam_date=None, minutes_per_day=None)
    z1 = client.get("/api/today/overview", params={"coverage": 1}).json()
    assert z1["coverage"]["scope"] == "all_sources"
    assert z1["coverage"]["total"] >= 6   # 0 科工作区也必须是全源真实数字，不是 0
    con = store.connect()
    try:
        workspaces.set_subjects(con, "w-zero", ["english"])
    finally:
        con.close()
    z2 = client.get("/api/today/overview", params={"coverage": 1}).json()
    assert z2["coverage"]["total"] >= 6   # 挂科后不会读到旧的 0 缓存
    az = client.get("/api/today/advice").json()
    con = store.connect()
    try:
        workspaces.set_subjects(con, "w-zero", [])
    finally:
        con.close()
    az0 = client.get("/api/today/advice").json()
    assert az0["items"] == [] and az0["empty_reason"]
    assert counts() == before


# ================================================================ N11–N14 writing
def test_writing_endpoints(env):
    wid = make_ws("w-t1", subjects=("english",))
    q = client.get("/api/writing/questions").json()
    assert q["ok"] and q["total"] == 3
    assert q["counts"] == {"应用文": 1, "议论文": 1, "通知": 1,
                           "图表作文": 0, "演讲稿": 0}
    assert q["papers"][0]["type"] in ("应用文", "议论文", "通知")
    q2 = client.get("/api/writing/questions", params={"type": "议论文"}).json()
    assert q2["total"] == 1 and q2["papers"][0]["id"] == "w2022"
    q3 = client.get("/api/writing/questions", params={"year": "2021"}).json()
    assert q3["total"] == 1
    # 创建草稿
    before = counts()
    r = client.post("/api/writing/drafts",
                    json={"pid": "w2021", "essay": "Dear Li Hua, I invite you."}).json()
    assert r["ok"] and r["action"] == "created" and r["cleared_grade"] is False
    did = r["draft"]["id"]
    assert r["draft"]["kind"] == "邀请信" and r["draft"]["type"] == "应用文"
    assert r["draft"]["workspace_id"] == wid and r["draft"]["score"] is None
    # 空正文 / 缺 pid
    assert client.post("/api/writing/drafts", json={"pid": "w2021", "essay": " "}).json()["ok"] is False
    assert client.post("/api/writing/drafts", json={"essay": "x"}).json()["ok"] is False
    # 手工把这篇改成“已批改”
    con = store.connect()
    try:
        con.execute("UPDATE writings SET score=12.5, model='workbuddy',"
                    " model_json='{\"dims\":{\"content\":5}}' WHERE id=?", (did,))
        con.commit()
    finally:
        con.close()
    # 仅改 pid / 相同正文不丢分
    upd = client.post("/api/writing/drafts",
                      json={"id": did, "essay": "Dear Li Hua, I invite you."}).json()
    assert upd["ok"] and upd["action"] == "updated" and upd["cleared_grade"] is False
    assert upd["draft"]["score"] == 12.5
    # 改正文清旧判分
    upd2 = client.post("/api/writing/drafts",
                       json={"id": did, "essay": "Dear Li Hua, I invite you today."}).json()
    assert upd2["ok"] and upd2["cleared_grade"] is True
    assert upd2["draft"]["score"] is None and upd2["draft"]["model"] == "local"
    # 列表 / 分页 / 过滤
    c2 = client.post("/api/writing/drafts", json={"pid": "w2022", "essay": "Some essay."}).json()
    assert c2["ok"]
    lst = client.get("/api/writing/drafts").json()
    assert lst["ok"] and lst["total"] == 2 and len(lst["items"]) == 2
    assert "essay" not in lst["items"][0]
    assert lst["stats"]["total"] == 2 and lst["stats"]["unscored"] == 2
    assert lst["stats"]["by_type"] == {"应用文": 1, "议论文": 1}
    assert client.get("/api/writing/drafts", params={"type": "应用文"}).json()["total"] == 1
    assert client.get("/api/writing/drafts", params={"scored": "1"}).json()["total"] == 0
    assert client.get("/api/writing/drafts", params={"scored": "maybe"}).json()["ok"] is False
    # 详情
    one = client.get("/api/writing/drafts/%s" % did).json()
    assert one["ok"] and one["draft"]["essay"].endswith("today.")
    assert one["paper"]["id"] == "w2021" and one["paper"]["type"] == "应用文"
    assert client.get("/api/writing/drafts/99999").json()["ok"] is False
    # 跨工作区：非 NULL 行被拒
    make_ws("w-t2", name="另一个", subjects=("math",))
    assert client.post("/api/writing/drafts",
                       json={"id": did, "essay": "hack"}).json()["ok"] is False
    assert client.get("/api/writing/drafts/%s" % did).json()["ok"] is False
    assert client.get("/api/writing/drafts").json()["total"] == 0
    # NULL 旧行：默认列表不显示，include_legacy=1 显示并标 legacy；按 id 可读
    con = store.connect()
    try:
        cur = con.execute(
            "INSERT INTO writings(ts,pid,kind,essay,local_json,model,uid,workspace_id)"
            " VALUES('2025-01-01 00:00:00','w2023','通知','旧草稿','{}','local','old-uid-1',NULL)")
        legacy_id = cur.lastrowid
        con.commit()
    finally:
        con.close()
    # 回到 w-t1
    con = store.connect()
    try:
        workspaces.set_current(con, "w-t1")
    finally:
        con.close()
    lst2 = client.get("/api/writing/drafts").json()
    assert all(i["id"] != legacy_id for i in lst2["items"])
    lst3 = client.get("/api/writing/drafts", params={"include_legacy": 1}).json()
    leg = next(i for i in lst3["items"] if i["id"] == legacy_id)
    assert leg["legacy"] is True
    ld = client.get("/api/writing/drafts/%s" % legacy_id).json()
    assert ld["ok"] and ld["draft"]["legacy"] is True
    # 更新 NULL 旧行会认领到当前工作区
    up_leg = client.post("/api/writing/drafts",
                         json={"id": legacy_id, "essay": "旧草稿改"}).json()
    assert up_leg["ok"] and up_leg["draft"]["workspace_id"] == "w-t1"
    assert up_leg["draft"]["legacy"] is False
    # 写门禁
    store.kv_set("agent.mode", "plan")
    assert client.post("/api/writing/drafts",
                       json={"pid": "w2021", "essay": "x"}).json()["blocked"] is True
    store.kv_set("agent.mode", "standard")


# ================================================================ C3 / C2 / C26 / 其它 C 项
def test_explain_artifact_and_ask_ai_and_current_lesson(env):
    make_ws("w-t1", subjects=("english", "math"))
    # C3：explain_question 顶层 topic/refs/subject/artifact（定积分命中 jifen）
    ex = post_tool("explain_question", {"source": "grammar780", "ref": 1})["data"]
    assert ex.get("ok") and ex.get("topic") == "定积分"
    assert ex.get("refs") and ex["refs"][0]["source"] == "grammar780"
    basis = next(p for p in ex["parts"] if p.get("key") == "basis")
    ln0 = basis["lines"][0]
    assert ln0["ref_type"] == "question" and ln0["source"] == "grammar780"
    assert str(ln0["ref"]) == "1"
    # 这道题题干只是「定积分题干」，不是 jifen 组件对应的 ∫₀¹(2x+1)³dx，不再假匹配
    assert ex.get("artifact") is None
    # 主题不匹配（阅读理解）→ artifact 必须为 null
    ex_none = post_tool("explain_question", {"source": "grammar780", "ref": 2})["data"]
    assert ex_none.get("topic") == "阅读理解"
    assert ex_none.get("artifact") is None
    # C2：ask_ai 带 source/ref/chosen → citations
    ai = post_tool("ask_ai", {"source": "grammar780", "ref": 1, "chosen": "A",
                              "question": "为什么"})["data"]
    assert isinstance(ai.get("citations"), list) and ai["citations"]
    assert ai["citations"][0]["source"] == "grammar780"
    # C26：指定 lesson_id 只读（不写 kv / lesson_progress / 事件）
    before = counts()
    kv_before = store.kv_get("cur_lesson:english")
    cl = post_tool("get_current_lesson", {"lesson_id": "english-1"})["data"]
    assert cl.get("read_only") is True and cl["lesson"]["id"] == "english-1"
    after_c = counts()
    for k in ("events", "answers", "notes", "lesson_progress" if "lesson_progress" in after_c else "kv"):
        if k in after_c and k in before:
            assert after_c[k] == before[k], k
    assert store.kv_get("cur_lesson:english") == kv_before
    assert store.get_lesson("english-1") is None
    miss = post_tool("get_current_lesson", {"lesson_id": "nope"})["data"]
    assert "error" in miss
    # 不在当前工作区科目的讲次被拒（当前只有 english/math，都挂；再造只挂 english 的）
    con = store.connect()
    try:
        workspaces.set_subjects(con, "w-t1", ["english"])
    finally:
        con.close()
    cl2 = post_tool("get_current_lesson", {"lesson_id": "math-1"})["data"]
    assert "error" in cl2


def test_planner_workspace_isolation_and_c6_c7_c8(env):
    wid = make_ws("w-t1", subjects=("english",), exam_date="2027-03-15",
                  minutes_per_day=120)
    # 旧 plan.json 写 cs done，不应影响工作区口径
    with open(os.path.join(str(env), "plan.json"), "w", encoding="utf-8") as f:
        json.dump({"exam_date": "2027-03-15", "minutes_per_day": 120,
                   "per_subject": [{"subject": "cs", "lessons_per_day": 1}]}, f)
    b = planner.budget(wid)
    assert b["source"] == "workspace" and b["exam_date"] == "2027-03-15"
    pb = planner.plan_budget(wid)
    assert [s["id"] for s in pb["subjects"]] == ["english"]
    wk = planner.plan_week(7, workspace_id=wid)
    subj_ids = {blk.get("subject") for d in wk.get("days") or [] for blk in d.get("blocks") or []}
    assert "cs" not in subj_ids and "math" not in subj_ids
    # 空科目工作区：plan_week 仍带 set/source 等字段
    make_ws("w-empty", name="空", subjects=(), exam_date=None, minutes_per_day=None)
    pe = planner.budget("w-empty")
    assert pe["source"] == "workspace" and pe["set"] is False
    tw = post_tool("plan_week")["data"]
    assert tw.get("empty") is True and "source" in tw and tw.get("source") == "workspace"
    # C6 stats：时间分钟、due_total、exam_bank_total 工作区
    con = store.connect()
    try:
        workspaces.set_current(con, wid)
    finally:
        con.close()
    store.add_event("play", lesson_id="english-1", seconds=12, workspace_id=wid)
    st = post_tool("stats_overview")["data"]
    assert st["time"]["total_minutes"] == 0.2
    assert st["words"]["due_total"] == st["words"]["in_memory"]
    assert st["exam_bank_total"] == 4   # 4 道可判分 single 题
    con = store.connect()
    try:
        workspaces.set_current(con, "w-empty")
    finally:
        con.close()
    st2 = post_tool("stats_overview")["data"]
    assert st2["exam_bank_total"] == 0
    # C7 checkin 工作区隔离 + 本周字段
    store.add_event("grade_word", word="apple", ok=True, workspace_id=wid)
    con = store.connect()
    try:
        workspaces.set_current(con, wid)
    finally:
        con.close()
    ck = post_tool("checkin_calendar")["data"]
    assert ck["count"] == 1 and len(ck["week_days"]) == 7 and ck["week_start"]
    assert ck["week_checked_days"] == 1
    con = store.connect()
    try:
        workspaces.set_current(con, "w-empty")
    finally:
        con.close()
    ck2 = post_tool("checkin_calendar")["data"]
    assert ck2["count"] == 0 and ck2["week_checked_days"] == 0
    # C8 mastery tiers/weak；wid None 空
    con = store.connect()
    try:
        workspaces.set_current(con, wid)
        mastery.record("k1", item_kind="knowledge", subject="english",
                       rating="again", prompt="p", workspace_id=wid)
    finally:
        con.close()
    ml = post_tool("mastery_list")["data"]
    assert set(ml["tiers"]) == {"proficient", "mastered", "shaky", "unlearned"}
    assert sum(ml["tiers"].values()) == ml["total"]
    if ml["weak"]:
        assert "seen" in ml["weak"][0] and "right" in ml["weak"][0]
    assert mastery.handle_list(wid=None)["total"] == 0


def test_context_sanitize_and_base_ws_consistency(env):
    # C1 _sanitize_context
    c = main._sanitize_context({
        "page": "classroom.html", "lesson_id": "x" * 500, "pos_sec": "12.34",
        "chosen": "ABCDEFGHIJKLMNOPQRSTUV", "subject": "英语", "unknown": "drop",
    })
    assert c["page"] == "classroom.html" and len(c["lesson_id"]) == 120
    assert c["pos_sec"] == 12.3 and len(c["chosen"]) == 16
    assert "unknown" not in c and "subject" in c
    assert len(json.dumps(c, ensure_ascii=False)) <= 600
    assert main._sanitize_context("bad") is None
    # kv 指向归档/不存在工作区时，/api/base.ws 与工具同一 wid 且 kv 不改写
    make_ws("w-a", name="A", subjects=("english",))
    make_ws("w-b", name="B", subjects=("math",))
    con = store.connect()
    try:
        workspaces.set_current(con, "w-a")
        con.execute("UPDATE workspaces SET archived=1 WHERE id='w-a'")
        con.commit()
    finally:
        con.close()
    before = store.kv_get("ws.current")
    base = client.get("/api/base").json()
    assert base["ws"]["id"] == "w-b"
    assert store.kv_get("ws.current") == before  # 不改写 kv
    ls = post_tool("list_subjects")["data"]
    assert [s["id"] for s in ls["subjects"]] == ["math"]
    # /api/plan-doc status 在 plan/readonly 下仍放行（人间批准例外）
    con = store.connect()
    try:
        doc = workspaces.plan_doc_add(con, "w-b", "方案", "# body", status="draft")
    finally:
        con.close()
    store.kv_set("agent.mode", "plan")
    store.kv_set("perm.mode", "readonly")
    r = client.post("/api/plan-doc/%s/status" % doc["id"], json={"status": "approved"}).json()
    assert r["ok"] and r["doc"]["status"] == "approved"
    # /api/ws 写仍 blocked
    assert client.post("/api/ws", json={"name": "新"}).json()["blocked"] is True
    assert client.post("/api/plan-doc/%s/status" % doc["id"],
                       json={"status": "bogus"}).json()["ok"] is False
    store.kv_set("agent.mode", "standard")
    store.kv_set("perm.mode", "auto")
    # skills 元数据（C20/C21）：本仓库 skills/ 至少有 grill-me
    sk = client.get("/api/skills").json()
    assert sk["ok"] and len(sk.get("items") or []) >= 1
    it = sk["items"][0]
    assert "bytes" in it and "sections" in it and "path" in it
    one = client.get("/api/skills/%s" % it["name"]).json()
    assert one["ok"] and "bytes" in one and "sections" in one


def test_agent_context_route_and_redaction(env, monkeypatch):
    make_ws("w-t1", subjects=("english",))
    captured = {}

    def fake_turn(text, **kw):
        captured["text"] = text
        captured["context"] = kw.get("context")
        return {"ok": True, "text": "hi", "trace": [], "provider": "test",
                "model": "test", "rounds": 1}
    monkeypatch.setattr(agent, "turn", fake_turn)
    try:
        from server import finish as _fin
        monkeypatch.setattr(_fin, "finish_turn_text",
                            lambda *a, **k: ({"suggest": [], "title": ""}, None))
    except Exception:
        pass
    r = client.post("/api/agent/stream", json={
        "text": "你好", "context": {"page": "classroom.html", "lesson_id": "english-1",
                                    "pos_sec": "65.5", "unknown": "drop"}})
    assert r.status_code == 200
    assert captured["context"] == {"page": "classroom.html", "lesson_id": "english-1",
                                   "pos_sec": 65.5}
    assert "context_used" in r.text
    # 无 context 时不传
    captured.clear()
    client.post("/api/agent/stream", json={"text": "再问"})
    assert captured.get("context") is None

    # resume 也透传 context（无 context 时为 None）
    rcap = {}

    def fake_resume(sink=None, effort=None, context=None):
        rcap["context"] = context
        return {"ok": True, "text": "resumed", "trace": [], "provider": "t",
                "model": "t", "rounds": 1}
    monkeypatch.setattr(agent, "resume", fake_resume)
    client.post("/api/agent/stream", json={"resume": True,
                                           "context": {"page": "vocab.html"}})
    assert rcap.get("context") == {"page": "vocab.html"}
    rcap.clear()
    client.post("/api/agent/stream", json={"resume": True})
    assert rcap.get("context") is None

    # agent 工具轨迹 / pending / 事件全部脱敏
    secret = "sk-SECRET-XYZ-123456"
    evs = []
    out, card, pend = agent._run_tool(
        "ai_apikey_set", {"api_key": secret, "model": "m"}, confirmed=True,
        sink=evs.append)
    blob = json.dumps({"out": out, "card": card, "pend": pend, "evs": evs},
                      ensure_ascii=False, default=str)
    assert secret not in blob
    tool_ev = next(e for e in evs if e.get("t") == "tool")
    assert tool_ev["args"]["api_key"] == "***"
    assert card["args"]["api_key"] == "***" and card["args"]["model"] == "m"
    sid = store.session_new(workspace_id="w-t1")
    agent._emit_turn(sid, 1, "u", [{"k": "tool", "x": {
        "tool": "ai_apikey_set", "args": {"api_key": secret}}}], "", "done",
        card={"tool": "ai_apikey_set", "args": {"api_key": secret}})
    assert secret not in json.dumps(store.ev_list(sid), ensure_ascii=False)


def test_notes_migration_backup_failure_is_fatal(env, monkeypatch):
    dbp = str(env / "legacy_nobackup.db")
    _make_legacy_db(dbp)
    monkeypatch.setattr(config, "DB_PATH", dbp)
    blocked = env / "backup_is_a_file"
    blocked.write_text("x", encoding="utf-8")
    monkeypatch.setattr(config, "BACKUP_DIR", str(blocked))
    store.init()
    assert store.notes_migrate_error(), "备份失败时迁移必须中止并记录原因"
    con = sqlite3.connect(dbp)
    cols = {r[1] for r in con.execute("PRAGMA table_info(notes)").fetchall()}
    assert "id" not in cols
    assert con.execute("SELECT COUNT(*) FROM notes").fetchone()[0] == 2
    assert not con.execute("SELECT 1 FROM sqlite_master WHERE type='table' "
                           "AND name='notes_legacy_v1'").fetchone()
    con.close()


def test_n1_no_answer_paper_note(env, monkeypatch):
    make_ws("w-t1", subjects=("english",))
    p = env / "exam_noans.json"
    with open(p, "w", encoding="utf-8") as f:
        json.dump({"papers": [{
            "id": "ep2", "name": "无答案卷", "year": 2024, "subject": "english",
            "answers": False, "groups": [{
                "type": "single", "label": "单选", "material": None,
                "questions": [{"no": 1, "orig": 1, "stem": "Q",
                               "opts": {"A": "a", "B": "b"}, "ans": "A"}],
            }],
        }]}, f)
    monkeypatch.setattr(config, "EXAM_PAPERS", str(p))
    datahub._exam_cache["key"] = None
    datahub._exam_cache["data"] = None
    r = client.get("/api/exam/papers/ep2/full", params={"with_answer": 1}).json()
    assert r["ok"] and r["paper"]["has_answers"] is False
    assert r["questions"][0]["ans"] is None
    assert "没有标准答案" in r["note"]


def test_planner_cs_progress_json_isolation(env):
    with open(config.PROGRESS_JSON, "w", encoding="utf-8") as f:
        json.dump({"sections": {"cs-1": {"status": "done"},
                                "cs-2": {"status": "done"}}}, f)
    make_ws("w-cs", name="C语言", subjects=("cs",), exam_date="2027-03-15",
            minutes_per_day=120)
    st = post_tool("stats_overview")["data"]
    assert st["lessons"]["done"] == 0       # 全局 progress.json 的 cs done 不算工作区
    pb = planner.plan_budget("w-cs")
    cs = next(x for x in pb["subjects"] if x["id"] == "cs")
    assert cs["lessons_done"] == 0 and cs["keep"] >= 2
    wk = planner.plan_week(7, workspace_id="w-cs")
    lids = [b.get("lesson_id") for d in wk.get("days") or []
            for b in d.get("blocks") or [] if b.get("subject") == "cs"]
    assert "cs-1" in lids
    con = store.connect()
    try:
        workspaces.set_current(con, "w-cs")
    finally:
        con.close()
    store.set_lesson("cs-1", subject="cs", status="done")
    st2 = post_tool("stats_overview")["data"]
    assert st2["lessons"]["done"] == 1
    pb2 = planner.plan_budget("w-cs")
    cs2 = next(x for x in pb2["subjects"] if x["id"] == "cs")
    assert cs2["lessons_done"] == 1
    wk2 = planner.plan_week(7, workspace_id="w-cs")
    lids2 = [b.get("lesson_id") for d in wk2.get("days") or []
             for b in d.get("blocks") or [] if b.get("subject") == "cs"]
    assert "cs-1" not in lids2


def test_ws_filter_pure_semantics(env, monkeypatch):
    monkeypatch.setattr(tools, "_ws_scope", lambda: ("w-x", set()))
    out = tools._ws_filter({
        "items": [{"subject": "english", "a": 1}],
        "papers": [{"subject": "english"}],
        "groups": [{"name": "g", "items": [{"subject": "english"}]}],
        "days": {"2026-12-23": {"n": 4}},
        "subjects": [{"id": "english"}],
    })
    assert out["items"] == [] and out["papers"] == [] and out["groups"] == []
    assert out["subjects"] == [] and out["days"] == {"2026-12-23": {"n": 4}}
    monkeypatch.setattr(tools, "_ws_scope", lambda: ("w-x", {"english"}))
    out2 = tools._ws_filter({
        "items": [{"subject": "english", "a": 1}, {"subject": "math", "a": 2},
                  {"x": 3}],
        "groups": [{"name": "g", "items": [{"subject": "math"}]}],
        "days": {"d": {"n": 4}},
        "no_ws_filter": False,
    })
    assert [x.get("subject") for x in out2["items"]] == ["english", None]
    # 嵌套 groups[].items 不检查（现有语义）
    assert out2["groups"][0]["items"] == [{"subject": "math"}]
    assert out2["days"] == {"d": {"n": 4}}
    out3 = tools._ws_filter({"no_ws_filter": True, "items": [{"subject": "math"}]})
    assert out3["items"] == [{"subject": "math"}]


def test_v16_write_gate_fail_closed_and_event_rollback(env, monkeypatch):
    make_ws("w-t1", subjects=("english",))

    def boom(*a, **k):
        raise RuntimeError("boom")
    with monkeypatch.context() as m:
        m.setattr(main, "_write_blocked", boom)
        m.setattr(modes, "is_readonly", boom)
        m.setattr(perm, "mode", boom)
        r = client.post("/api/notes",
                        json={"lesson_id": "english-1", "text": "x"}).json()
        assert r["ok"] is False and r["blocked"] is True
    # 恢复环境后：新建笔记写 event 失败必须回滚笔记并返回诊断
    before = counts()["notes"]
    with monkeypatch.context() as m:
        m.setattr(store, "add_event", boom)
        r2 = client.post("/api/notes",
                         json={"lesson_id": "english-1", "text": "事件失败"}).json()
    assert r2["ok"] is False and "事件失败" in r2["error"]
    assert counts()["notes"] == before


def test_translate_tool_registered_and_api(env, monkeypatch):
    """免费翻译：工具在所有 AI 页面可用（CORE_CATS），/api/translate 走同一实现。"""
    assert "translate_text" in tools.REGISTRY
    assert "翻译·双语" in tools.CORE_CATS
    assert any(c[0] == "翻译·双语" and "translate_text" in c[3] for c in tools.CATS)
    from server import translate as tr
    monkeypatch.setattr(tr, "_my_translate", lambda q, s, t: "译文:" + q)
    r = client.post("/api/translate", json={"text": "hello world", "target": "zh-CN"}).json()
    assert r["ok"] and r["translation"] == "译文:hello world"
    assert r["target"] == "zh-CN"
    r2 = post_tool("translate_text", {"text": "hello", "target": "zh-CN"})["data"]
    assert r2.get("ok") and r2.get("translation") == "译文:hello"


def test_mcp_server_protocol(env):
    """MCP 适配层：initialize / tools/list / tools/call / ping 全走通，工具数与注册表一致。"""
    from server import mcp_server as M
    from server import tools as T
    r = M.handle({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}})
    assert r["result"]["protocolVersion"] == M.PROTOCOL_VERSION
    assert r["result"]["serverInfo"]["name"] == M.SERVER_NAME
    r = M.handle({"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}})
    names = [t["name"] for t in r["result"]["tools"]]
    assert len(names) == len(T.REGISTRY)
    assert "translate_text" in names
    r = M.handle({"jsonrpc": "2.0", "id": 3, "method": "tools/call",
                  "params": {"name": "list_subjects", "arguments": {}}})
    assert r["result"]["isError"] is False
    body = json.loads(r["result"]["content"][0]["text"])
    assert "subjects" in body
    assert M.handle({"jsonrpc": "2.0", "id": 4, "method": "ping", "params": {}})["result"] == {}
    assert M.handle({"jsonrpc": "2.0", "id": 5, "method": "tools/call",
                     "params": {"name": "nope", "arguments": {}}})["error"]["code"] == -32602


def test_ffmpeg_discovery_and_no_ffmpeg_durl_playback(env, tmp_path, monkeypatch):
    """目标机器没有 ffmpeg 也能播：自动 480P durl 直连，不再 501。"""
    import threading
    from http.server import BaseHTTPRequestHandler, HTTPServer
    from server import bili, ffmpeg

    # 1) 查找优先级：SD_FFMPEG 显式指定 → 可用；SD_NO_FFMPEG=1 强制视为没有
    fake = tmp_path / "fake-ffmpeg.exe"
    fake.write_bytes(b"MZ")
    monkeypatch.setenv("SD_FFMPEG", str(fake))
    monkeypatch.delenv("SD_NO_FFMPEG", raising=False)
    assert ffmpeg.find_ffmpeg() == str(fake)
    monkeypatch.setenv("SD_NO_FFMPEG", "1")
    assert ffmpeg.find_ffmpeg() is None
    monkeypatch.delenv("SD_NO_FFMPEG")
    monkeypatch.delenv("SD_FFMPEG")

    # 2) force_durl 只打 fnval=1，不请求 dash
    calls = []
    def fake_get(url, cookie=None):
        calls.append(url)
        if "fnval=1" in url:
            return {"code": 0, "data": {"durl": [{"url": "http://example.test/a.mp4", "size": 1}],
                                         "timelength": 1000, "accept_quality": [32]}}, None
        return {"code": 0, "data": {"dash": {"video": [{"id": 64, "baseUrl": "http://example.test/v.m4s"}],
                                              "audio": [{"baseUrl": "http://example.test/a.m4s"}],
                                              "duration": 1}}}, None
    bili.clear_play_cache()
    monkeypatch.setattr(bili, "_get", fake_get)
    tr, err = bili.track_url("BV1test", "123", 64, cookie=None, force_durl=True)
    assert not err and tr["kind"] == "durl" and tr["quality"] == 32
    assert len(calls) == 1 and "fnval=1" in calls[0] and "fnval=16" not in calls[0]

    # 3) 本地起一个假 durl 源，走真实 /stream 路由：没有 ffmpeg 也返回 200 video/mp4
    payload = b"fake-mp4-" * 100
    class H(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.send_header("Content-Type", "video/mp4")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
        def log_message(self, *a):
            pass
    srv = HTTPServer(("127.0.0.1", 0), H)
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    try:
        url = "http://127.0.0.1:%d/v.mp4" % srv.server_address[1]
        monkeypatch.setattr(ffmpeg, "find_ffmpeg", lambda: None)
        monkeypatch.setattr(tools, "_lesson_point",
                            lambda lid: ({"id": "english"}, {"id": "english-1", "title": "t", "page": 1},
                                         "BV1test", 1))
        monkeypatch.setattr(bili, "pages", lambda bvid: ([{"page": 1, "cid": 123}], None))
        monkeypatch.setattr(bili, "track_url",
                            lambda bvid, cid, qn=64, cookie=None, force_durl=False:
                            (({"kind": "durl", "quality": 32, "quality_name": "480P",
                               "dur_sec": 1, "url": url, "size": len(payload),
                               "qn": 32, "accept": [32]}, None) if force_durl else (None, "should force durl")))
        r = client.get("/stream/english-1")
        assert r.status_code == 200
        assert r.headers.get("content-type", "").startswith("video/mp4")
        assert r.content == payload
        assert r.headers.get("accept-ranges") == "bytes"

        # lesson_stream 工具也直接告诉前端走 durl 480P，并说明原因
        r2 = post_tool("lesson_stream", {"lesson_id": "english-1"})
        assert r2["data"]["ok"] and r2["data"]["kind"] == "durl"
        assert r2["data"]["quality_name"] == "480P"
        assert "480P" in r2["data"]["note"] and r2["data"].get("fallback") == "no_ffmpeg"

        # stream_status 如实报告 ffmpeg=false / mode=durl
        st = post_tool("stream_status", {"lesson_id": "english-1"})["data"]
        assert st["ffmpeg"] is False and st["mode"] == "durl"
        assert "480P" in st["say"]
    finally:
        srv.shutdown()
        srv.server_close()
        bili.clear_play_cache()
