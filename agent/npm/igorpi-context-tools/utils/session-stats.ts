/**
 * session-stats.ts — счётчик сохранений в БД для адаптивного промпта.
 * 
 * v16: igorpi-subagents включает секцию "Context Preservation" в промпте
 * только когда контекстные инструменты что-то реально сохраняли —
 * на мелких сессиях промпт не платит ~500 токенами за неиспользуемую функцию.
 */

let savesThisSession = 0;

export function recordSave(): void {
  savesThisSession++;
}

export function getSessionSaves(): number {
  return savesThisSession;
}

export function resetSessionSaves(): void {
  savesThisSession = 0;
}