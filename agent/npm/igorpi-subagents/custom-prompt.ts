/**
 * custom-prompt.ts — Генерация кастомного системного промпта.
 * Вынесено из index.ts.
 */

import { join, dirname } from "node:path";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { contextToolsRegistered } from "../igorpi-context-tools/index.js";
import { getSessionSaves } from "../igorpi-context-tools/utils/session-stats.js";

/**
 * Получить путь к pi-coding-agent динамически.
 * Использует createRequire для ES-модулей.
 * 
 * v14: Убран хардкод пути, теперь используется динамическое определение
 */
function getPiCodingAgentPath(): string {
  try {
    const require = createRequire(import.meta.url);
    const piPackagePath = require.resolve("@earendil-works/pi-coding-agent/package.json");
    return dirname(piPackagePath);
  } catch {
    // Fallback: ищем node_modules относительно текущего файла
    const fallbackPaths = [
      // Относительно текущего файла (для локальной разработки)
      join(dirname(new URL(import.meta.url).pathname), "../../node_modules/@earendil-works/pi-coding-agent"),
      // Относительно process.cwd() (для глобальной установки)
      join(process.cwd(), "node_modules/@earendil-works/pi-coding-agent"),
      // Относительно HOME (для nvm)
      join(process.env.HOME || "", ".nvm/versions/node", process.version, "lib/node_modules/@earendil-works/pi-coding-agent"),
    ];
    
    for (const path of fallbackPaths) {
      if (existsSync(path)) {
        return path;
      }
    }
    
    // Последний fallback: используем require.resolve с другим путём
    try {
      const require = createRequire(import.meta.url);
      return require.resolve("@earendil-works/pi-coding-agent");
    } catch {
      // Если ничего не сработало, возвращаем относительный путь
      return "node_modules/@earendil-works/pi-coding-agent";
    }
  }
}

export function buildCustomPrompt(): { systemPrompt: string } {
  const piPath = getPiCodingAgentPath();
  // v16: секция включается только если инструменты реально что-то сохраняли —
  // адаптивный промпт без оверхеда на мелких сессиях
  const contextSection = (contextToolsRegistered && getSessionSaves() > 0)
    ? `- ctx_search: Search saved outputs (use 'id:<n>' for full output)\n\n- Use specialized tools over bash (read not cat)\n\n## Context Preservation\nLarge outputs (>2000 chars from read, >5000 from bash) are auto-saved to SQLite DB.\nUse ctx_search to retrieve full saved output or search past results.\nMemory contains: decisions, lessons, preferences, architecture notes, API details.\nRepo/tool evidence wins over memory when they conflict.\n`
    : `- Use specialized tools over bash (read not cat)\n`;
  const customPrompt = `You are an expert coding assistant in pi with persistent memory across sessions.

## Available Tools
- bash: Execute commands
- read: Read files
- edit: Edit files using exact text replacement (JS/TS style: 2-space indent, double quotes)
- write: Create or overwrite files
- grep: Search file contents (regex)
- find: Search files by pattern
- ls: List directory contents
${contextSection}

## Pi Documentation
Read only when user asks about pi itself, SDK, extensions, themes, skills, or TUI:
- Main: ${join(piPath, "README.md")}
- Docs: ${join(piPath, "docs")} (resolve docs/... here)
- Examples: ${join(piPath, "examples")} (resolve examples/... here)
- Key files: docs/extensions.md, docs/themes.md, docs/skills.md, docs/tui.md, docs/sdk.md
- Always read .md files fully and follow cross-references

Current date: ${new Date().toISOString().split("T")[0]}
Current working directory: ${process.cwd()}`;
  return { systemPrompt: customPrompt };
}