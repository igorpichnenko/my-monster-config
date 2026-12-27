/**
 * internal-paths.ts — Exclude для сохранения внутреннего кода pi в БД памяти.
 * 
 * Защита от "утечки": чтение/анализ собственных расширений (igorpi-*) и БД
 * не должно попадать в tool_outputs — это код, который агент читает осознанно,
 * а не рабочий вывод, к которому нужно возвращаться через ctx_search.
 */

import { join } from "node:path";

const HOME = process.env.HOME || "/tmp";

/** Директории, содержимое которых не сохраняем в БД */
const INTERNAL_PREFIXES = [
  join(HOME, ".pi", "agent", "npm"),
  join(HOME, ".pi", "memory"),
  join(HOME, ".pi", "logs"),
];

/**
 * Возвращает true, если путь указывает на внутренний код/БД pi.
 * Проверяет нормализованный абсолютный путь.
 */
export function isInternalPath(path: string): boolean {
  if (!path) return false;
  // Относительные пути типа "./.pi/..." или "~/.pi/..." — разворачиваем грубо
  let p = path;
  if (p.startsWith("~/")) p = join(HOME, p.slice(2));
  else if (!p.startsWith("/")) p = join(HOME, ".pi", p); // cwd обычно ~/.pi в этих сессиях
  return INTERNAL_PREFIXES.some((prefix) => p === prefix || p.startsWith(prefix + "/"));
}

/**
 * Возвращает true, если bash-команда явно обращается к внутренним путям
 * (grep/find/cat/sed/... по ~/.pi/agent/npm и т.п.). Эвристика: ищем
 * подстроки внутренних префиксов в команде.
 */
export function commandTouchesInternal(command: string): boolean {
  const needles = [
    ...INTERNAL_PREFIXES,
    // Свёрнутые формы, которые встречаются в командах
    "~/.pi/agent/npm",
    "~/.pi/memory",
    "~/.pi/logs",
    "$HOME/.pi/agent/npm",
    "$HOME/.pi/memory",
  ];
  return needles.some((n) => command.includes(n));
}