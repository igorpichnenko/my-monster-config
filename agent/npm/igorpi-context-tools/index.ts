/**
 * igorpi-context-tools — Context-aware tools extension for pi-coding-agent.
 * 
 * Предоставляет контекстно-осведомлённые инструменты:
 * - bash, read, grep, find, ls (с сохранением в БД)
 * - ctx_search (полнотекстовый поиск)
 * 
 * Зависит от: igorpi-memory (для MemoryDatabase)
 * 
 * Если igorpi-memory не загружен — ничего не делает (не падает).
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { registerTools } from "./register-tools.js";

// ============================================================
// Точка входа — расширяет API при загрузке расширения
// ============================================================

export default async function(pi: ExtensionAPI) {
  // Пытаемся получить БД из igorpi-memory
  let memoryDb: any = null;
  
  try {
    // v19: динамический import() вместо createRequire.
    // createRequire — нативный require, он обходит jiti (moduleCache: false в pi loader),
    // и нативно не может загрузить igorpi-memory: его index.ts импортирует .js-пути,
    // а на диске лежат .ts (ERR_MODULE_NOT_FOUND). Динамический import() внутри
    // jiti-трансформированного модуля резолвится jiti-ем (.js → .ts), как статические
    // импорты. factory в pi вызывается через await (loader.js: await factory(api)),
    // поэтому async export безопасен.
    const pm: any = await import("igorpi-memory");
    const MemoryDatabase = pm.MemoryDatabase ?? pm.default?.MemoryDatabase;
    if (MemoryDatabase) {
      memoryDb = MemoryDatabase.getInstance();
    }
  } catch {
    // igorpi-memory не загружен — инструменты не регистрируем
    console.log('[igorpi-context-tools] ⚠️ igorpi-memory not available — tools not registered');
    return;
  }
  
  if (!memoryDb) {
    console.log('[igorpi-context-tools] ⚠️ MemoryDatabase not initialized — tools not registered');
    return;
  }
  
  // Регистрируем инструменты
  registerTools(pi, memoryDb);
  contextToolsRegistered = true;
  console.log('[igorpi-context-tools] ✅ Context tools registered (bash, read, grep, find, ls, ctx_search)');
}

/**
 * Возвращает список названий зарегистрированных контекстных инструментов.
 */
export function getContextToolNames(): string[] {
  return ["bash", "read", "grep", "find", "ls", "ctx_search"];
}

/**
 * Флаг успешной регистрации — используется igorpi-subagents,
 * чтобы не упоминать ctx_search в промпте, когда инструменты не загружены.
 */
export let contextToolsRegistered = false;
