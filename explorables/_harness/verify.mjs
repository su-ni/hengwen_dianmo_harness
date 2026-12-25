#!/usr/bin/env node
/**
 * explorables 验证器（零第三方依赖，仅用 Node 内置模块）
 *
 * 用法：
 *   node explorables/_harness/verify.mjs [rootDir]
 *   rootDir 默认 "explorables"（相对当前工作目录）。
 *
 * 对 rootDir 下（含 rootDir 自身）每个包含 artifact.html 的目录：
 *   1) Chrome headless 截图 → <该目录>/preview.png
 *   2) Chrome --dump-dom 取输出，从 /data-verify="([^"]+)"/ 中取值，
 *      decodeURIComponent 后 JSON.parse。
 *
 * artifact.html 内 data-verify 的约定负载（encodeURIComponent 后写入属性）：
 *   {
 *     "id": "可选，缺省用目录名",
 *     "checks": [
 *       { "name": "断言名", "pass": true },
 *       ...
 *     ]
 *   }
 * 兼容写法：
 *   - checks 为布尔数组：[true, false]
 *   - checks 为对象映射：{ "断言名": true, ... }
 *   - 断言项可用 "ok" 代替 "pass"
 * 判定规则：至少 1 条断言且全部通过（且未显式写 "ok": false）才算通过。
 *
 * 输出：
 *   - 终端对齐表格：id | verify ok/fail | checks 通过数/总数 | PNG 大小 KB
 *   - 报告写入脚本同目录 report.json：[{ id, ok, checks: { passed, total }, pngBytes }]
 *   - 退出码：全部 artifact 通过 → 0；有失败/缺失/无 artifact → 1
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const CHROME_PATH = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPORT_PATH = path.join(SCRIPT_DIR, "report.json");

const CHROME_TIMEOUT_MS = 60_000;
const VERIFY_RE = /data-verify="([^"]+)"/;

/** 遍历 rootDir（含自身），找出所有含 artifact.html 的目录。 */
function findArtifacts(rootDir) {
  const found = [];
  const skipDirs = new Set(["node_modules", ".git"]);

  function walk(dir) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (err) {
      return;
    }
    const entryNames = new Set(entries.map((e) => e.name));
    if (entryNames.has("artifact.html")) {
      found.push(path.join(dir, "artifact.html"));
    }
    for (const e of entries) {
      if (!e.isDirectory()) continue;
      if (skipDirs.has(e.name)) continue;
      walk(path.join(dir, e.name));
    }
  }

  walk(rootDir);
  found.sort((a, b) => a.localeCompare(b));
  return found;
}

/** 每次 Chrome 调用用独立临时 profile，避免与已运行的 Chrome 冲突。 */
function makeTempProfile() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "verify-chrome-"));
}

function cleanupProfile(dir) {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    /* 清理失败不影响结果 */
  }
}

function chromeBaseArgs(profileDir) {
  return [
    `--user-data-dir=${profileDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    "--virtual-time-budget=4000",
    "--window-size=1440,900",
  ];
}

/** 运行 Chrome；返回 { ok, stdout, stderr, error }。 */
function runChrome(extraArgs, fileUrl) {
  const profileDir = makeTempProfile();
  try {
    const res = spawnSync(CHROME_PATH, [...chromeBaseArgs(profileDir), ...extraArgs, fileUrl], {
      encoding: "utf8",
      timeout: CHROME_TIMEOUT_MS,
      maxBuffer: 64 * 1024 * 1024,
      windowsHide: true,
    });
    if (res.error) {
      return { ok: false, stdout: res.stdout || "", stderr: res.stderr || "", error: res.error.message };
    }
    if (res.status !== 0) {
      return {
        ok: false,
        stdout: res.stdout || "",
        stderr: res.stderr || "",
        error: `Chrome exit code ${res.status}`,
      };
    }
    return { ok: true, stdout: res.stdout || "", stderr: res.stderr || "", error: null };
  } finally {
    cleanupProfile(profileDir);
  }
}

/** 归一化 data-verify 负载 → { id, items: [{ name, pass }], explicitOk } */
function normalizePayload(payload, fallbackId) {
  const isObj = payload && typeof payload === "object" && !Array.isArray(payload);
  const id =
    isObj && typeof payload.id === "string" && payload.id.trim()
      ? payload.id.trim()
      : fallbackId;

  const items = [];
  const checks = isObj ? payload.checks : undefined;

  const pushBool = (name, val) => {
    if (typeof val === "boolean") items.push({ name, pass: val });
    else items.push({ name, pass: false });
  };

  if (Array.isArray(checks)) {
    checks.forEach((c, i) => {
      if (typeof c === "boolean") {
        pushBool(`check${i + 1}`, c);
      } else if (c && typeof c === "object") {
        const name = typeof c.name === "string" ? c.name : typeof c.label === "string" ? c.label : `check${i + 1}`;
        const pass = typeof c.pass === "boolean" ? c.pass : typeof c.ok === "boolean" ? c.ok : false;
        items.push({ name, pass });
      } else {
        items.push({ name: `check${i + 1}`, pass: false });
      }
    });
  } else if (checks && typeof checks === "object") {
    for (const [name, v] of Object.entries(checks)) {
      if (typeof v === "boolean") pushBool(name, v);
      else if (v && typeof v === "object") {
        const pass = typeof v.pass === "boolean" ? v.pass : typeof v.ok === "boolean" ? v.ok : false;
        pushBool(name, pass);
      } else pushBool(name, false);
    }
  }

  const explicitOk = isObj && typeof payload.ok === "boolean" ? payload.ok : null;
  return { id, items, explicitOk };
}

/** 处理单个 artifact.html。 */
function verifyOne(artifactPath) {
  const dir = path.dirname(artifactPath);
  const fallbackId = path.basename(dir);
  const fileUrl = pathToFileURL(path.resolve(artifactPath)).href;
  const pngPath = path.join(dir, "preview.png");

  const result = {
    id: fallbackId,
    ok: false,
    checks: { passed: 0, total: 0 },
    pngBytes: 0,
    error: null,
  };

  // 1) 截图
  try {
    if (fs.existsSync(pngPath)) fs.rmSync(pngPath, { force: true });
  } catch {
    /* ignore */
  }
  const shot = runChrome([`--screenshot=${pngPath}`], fileUrl);
  if (shot.ok) {
    try {
      const st = fs.statSync(pngPath);
      if (st.isFile()) result.pngBytes = st.size;
    } catch {
      result.pngBytes = 0;
    }
    if (result.pngBytes <= 0) {
      result.error = "screenshot not produced";
    }
  } else {
    result.error = `screenshot failed: ${shot.error}`;
  }

  // 2) --dump-dom 取 data-verify
  const dom = runChrome(["--dump-dom"], fileUrl);
  let payloadError = null;
  if (!dom.ok) {
    payloadError = `dump-dom failed: ${dom.error}`;
  } else {
    const m = dom.stdout.match(VERIFY_RE);
    if (!m) {
      payloadError = "data-verify attribute not found";
    } else {
      try {
        const raw = m[1].replace(/&amp;/g, "&");
        const decoded = decodeURIComponent(raw);
        const payload = JSON.parse(decoded);
        const { id, items, explicitOk } = normalizePayload(payload, fallbackId);
        result.id = id;
        const passed = items.filter((i) => i.pass).length;
        result.checks = { passed, total: items.length };
        const allPassed = items.length > 0 && passed === items.length;
        result.ok = allPassed && explicitOk !== false && result.pngBytes > 0;
        if (result.pngBytes <= 0) {
          if (!result.error) result.error = "preview.png missing or empty";
        } else if (items.length === 0) {
          result.error = "no checks declared";
        } else if (!allPassed) {
          result.error = `${items.length - passed} check(s) failed`;
        } else if (explicitOk === false) {
          result.error = "payload ok=false";
        }
      } catch (err) {
        payloadError = `invalid data-verify payload: ${err.message}`;
      }
    }
  }

  if (payloadError) {
    result.error = payloadError;
    result.ok = false;
  }

  return result;
}

/** 终端显示宽度：CJK 宽字符按 2 列计。 */
function displayWidth(str) {
  let w = 0;
  for (const ch of String(str)) {
    const cp = ch.codePointAt(0);
    const wide =
      (cp >= 0x1100 && cp <= 0x115f) ||
      (cp >= 0x2e80 && cp <= 0xa4cf) ||
      (cp >= 0xac00 && cp <= 0xd7a3) ||
      (cp >= 0xf900 && cp <= 0xfaff) ||
      (cp >= 0xfe30 && cp <= 0xfe4f) ||
      (cp >= 0xff00 && cp <= 0xff60) ||
      (cp >= 0xffe0 && cp <= 0xffe6) ||
      (cp >= 0x1f300 && cp <= 0x1faff) ||
      (cp >= 0x20000 && cp <= 0x3fffd);
    w += wide ? 2 : 1;
  }
  return w;
}

function padEndDisplay(str, width) {
  const pad = Math.max(0, width - displayWidth(str));
  return str + " ".repeat(pad);
}

function printTable(rows) {
  const headers = ["id", "verify", "checks", "PNG(KB)"];
  const cells = rows.map((r) => [
    String(r.id),
    r.ok ? "ok" : "fail",
    `${r.checks.passed}/${r.checks.total}`,
    (r.pngBytes / 1024).toFixed(1),
  ]);
  const widths = headers.map((h, i) =>
    Math.max(displayWidth(h), ...cells.map((c) => displayWidth(c[i]))),
  );
  const line = (cols) => cols.map((c, i) => padEndDisplay(c, widths[i])).join(" | ");
  console.log(line(headers));
  console.log(widths.map((w) => "-".repeat(w)).join("-+-"));
  for (const c of cells) console.log(line(c));
}

function main() {
  const rootArg = process.argv[2] || "explorables";
  const rootDir = path.resolve(process.cwd(), rootArg);

  if (!fs.existsSync(rootDir) || !fs.statSync(rootDir).isDirectory()) {
    console.error(`ERROR: root directory not found: ${rootDir}`);
    try {
      fs.writeFileSync(REPORT_PATH, JSON.stringify([], null, 2) + "\n", "utf8");
    } catch {
      /* ignore */
    }
    process.exit(1);
  }

  if (!fs.existsSync(CHROME_PATH)) {
    console.error(`ERROR: Chrome not found at ${CHROME_PATH}`);
    process.exit(1);
  }

  const artifacts = findArtifacts(rootDir);
  if (artifacts.length === 0) {
    console.error(`ERROR: no artifact.html found under ${rootDir}`);
    try {
      fs.writeFileSync(REPORT_PATH, JSON.stringify([], null, 2) + "\n", "utf8");
    } catch {
      /* ignore */
    }
    process.exit(1);
  }

  const results = artifacts.map((a) => verifyOne(a));
  printTable(results);

  const report = results.map((r) => ({
    id: r.id,
    ok: r.ok,
    checks: { passed: r.checks.passed, total: r.checks.total },
    pngBytes: r.pngBytes,
  }));
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + "\n", "utf8");

  const failed = results.filter((r) => !r.ok);
  console.log("");
  if (failed.length === 0) {
    console.log(`OK  ${results.length}/${results.length} artifacts passed`);
    console.log(`report: ${REPORT_PATH}`);
    process.exit(0);
  } else {
    for (const r of failed) {
      console.log(`FAIL  ${r.id}: ${r.error || "unknown error"}`);
    }
    console.log(`FAILED  ${results.length - failed.length}/${results.length} artifacts passed`);
    console.log(`report: ${REPORT_PATH}`);
    process.exit(1);
  }
}

main();
