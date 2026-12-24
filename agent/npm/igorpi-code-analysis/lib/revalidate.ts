/**
 * revalidate.ts — Повторная проверка файлов и обновление БД
 *
 * v1.0:
 * - Severity-хелперы (единые для index.ts / commands)
 * - analyzerForFile — выбор анализатора по расширению файла
 * - resolveFilePath — разрешение пути пользователя (абсолютный / относительно cwd /
 *   поиск по суффиксу: "server/chat_attachments.go" → "internal/server/chat_attachments.go")
 * - revalidateFile — повторный анализ файла и синхронизация БД:
 *   устаревшие записи удаляются, актуальные сохраняются.
 *   Это убирает «залипшие» предупреждения после ручных правок / промежуточных
 *   состояний рефакторинга.
 */

import { existsSync, readdirSync, statSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import type { MemoryDatabase } from "../../igorpi-memory/index.js";
import { getCppAnalyzer } from "../analyzers/cpp-analyzer.js";
import { getGoAnalyzer } from "../analyzers/go-analyzer.js";
import { getPythonAnalyzer } from "../analyzers/python-analyzer.js";
import { getTypeScriptAnalyzer } from "../analyzers/typescript-analyzer.js";
import { log } from "./logger.js";

export function isRealError(d: any) {
  const s = typeof d.severity === "string" ? d.severity.toLowerCase() : d.severity;
  return s === "error" || s === 1;
}

export function isWarning(d: any) {
  const s = typeof d.severity === "string" ? d.severity.toLowerCase() : d.severity;
  return s === "warning" || s === 2;
}

export function isHint(d: any) {
  const s = typeof d.severity === "string" ? d.severity.toLowerCase() : d.severity;
  return s === "hint" || s === "information" || s === 3 || s === 4;
}

export function isSignificant(d: any) {
  return isRealError(d) || isWarning(d);
}

/** Анализатор по расширению файла (не по типу проекта — проект может быть мультиязычным). */
export function analyzerForFile(
  filePath: string,
  cwd: string,
): { analyzer: any; lang: string } | null {
  const ext = filePath.split(".").pop()?.toLowerCase();
  if (!ext) return null;

  if (["ts", "tsx", "js", "jsx"].includes(ext))
    return { analyzer: getTypeScriptAnalyzer(cwd), lang: "typescript" };
  if (["py", "pyi"].includes(ext))
    return { analyzer: getPythonAnalyzer(cwd), lang: "python" };
  if (["cpp", "c", "cc", "cxx", "h", "hpp"].includes(ext))
    return { analyzer: getCppAnalyzer(cwd), lang: "cpp" };
  if (ext === "go") return { analyzer: getGoAnalyzer(cwd), lang: "go" };
  return null;
}

const SKIP_DIRS = ["node_modules", ".git", "dist", "build", ".pi"];

/** Разрешает путь из аргумента команды: абсолютный, относительно cwd или поиск по суффиксу. */
export function resolveFilePath(projectPath: string, p: string): string | null {
  if (!p) return null;
  if (isAbsolute(p) && existsSync(p)) return p;

  const joined = join(projectPath, p);
  if (existsSync(joined)) return joined;

  const target = p.replace(/^\.\//, "").replace(/\/+$/, "");
  if (!target) return null;

  let found: string | null = null;
  const walk = (dir: string) => {
    if (found) return;
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const entry of entries) {
      if (SKIP_DIRS.includes(entry)) continue;
      const full = join(dir, entry);
      let st;
      try {
        st = statSync(full);
      } catch {
        continue;
      }
      if (st.isDirectory()) walk(full);
      else if (full.endsWith(`/${target}`)) {
        found = full;
        return;
      }
    }
  };
  walk(projectPath);
  return found;
}

export interface RevalidateResult {
  total: number;
  errors: number;
  warnings: number;
}

/**
 * Повторно анализирует файл и синхронизирует БД:
 * удаляет ВСЕ записи файла, затем сохраняет актуальные significant-диагностики.
 * Файл исчез с диска / не поддерживается / чист — записи удаляются (предупреждение гаснет).
 */
export async function revalidateFile(
  memoryDb: MemoryDatabase,
  projectPath: string,
  filePath: string,
): Promise<RevalidateResult> {
  const empty: RevalidateResult = { total: 0, errors: 0, warnings: 0 };

  if (!existsSync(filePath)) {
    log(`🗑️ revalidate: файл исчез, чистим БД: ${filePath}`);
    memoryDb.deleteDiagnosticsByFile(projectPath, filePath);
    return empty;
  }

  const info = analyzerForFile(filePath, projectPath);
  if (!info) {
    memoryDb.deleteDiagnosticsByFile(projectPath, filePath);
    return empty;
  }

  try {
    const { analyzer } = info;
    if (!analyzer.isInitialized()) await analyzer.initialize();
    const diagnostics = await analyzer.analyzeFile(filePath);
    const significant = diagnostics.filter(isSignificant);

    memoryDb.deleteDiagnosticsByFile(projectPath, filePath);
    for (const diag of significant) {
      memoryDb.saveDiagnostic({
        projectPath,
        filePath: diag.filePath,
        line: diag.line,
        column: diag.column,
        endLine: diag.endLine,
        endColumn: diag.endColumn,
        severity: isRealError(diag) ? "error" : "warning",
        source: diag.source,
        ruleId: diag.ruleId,
        message: diag.message,
        suggestion: diag.suggestion,
        sessionId: "current",
      });
    }

    const errors = significant.filter(isRealError).length;
    const warnings = significant.filter(isWarning).length;
    log(`🔁 revalidate ${filePath}: ${errors} error(s), ${warnings} warning(s) (БД синхронизирована)`);
    return { total: significant.length, errors, warnings };
  } catch (err) {
    log(`❌ revalidate failed for ${filePath}: ${err}`);
    return empty;
  }
}