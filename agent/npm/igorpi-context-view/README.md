# igorpi-context-view

Лёгкий аналог `pi-context-view` для pi 0.80.x (оригинал требует pi ≥ 1.3.0 и события, которых здесь нет).

**Ничего не инжектит** — только read-only хук `before_provider_request` (снимок payload) и `getSystemPromptOptions()`. Ноль новых инструментов в контексте.

## Команды

- `/context` — usage + injections одним отчётом
- `/context usage` — карта: системный промпт / tool definitions / история
- `/context injections` — базовые компоненты промпта по источникам + топ tools по размеру + дельта "база vs финал"

## Ограничения

- Токены оценены как chars/4 (кириллица — занижает; это пропорции, не абсолюты)
- Нет tracking compaction / cache-warming (событий нет в 0.80.x)
- Снимок in-memory: только последний запрос текущей сессии
