# my-monster-config

> Модульная коллекция расширений для [pi-coding-agent](https://www.npmjs.com/package/@earendil-works/pi-coding-agent): субагенты, persistent memory, контекстные инструменты, защита от зацикливания и веб-инструменты.

**Репозиторий:** https://github.com/igorpichnenko/my-monster-config

---

## 📦 Что входит

| Расширение | Назначение |
|---|---|
| **igorpi-context-tools** | Контекстно-осведомлённые bash/read/grep/find/ls + ctx_search: большие выводы сохраняются в БД, в контексте — summary |
| **igorpi-memory** | SQLite + FTS5 хранилище: tool outputs, субагент-результаты, факты сессий, compaction-summaries, сжатие |
| **igorpi-subagents** | Субагенты: tool `spawn_agent` (нативная делегация), `/agent-bg` (ручной запуск), turn-лимиты, виджет, KV-кэш-оптимизация промптов |
| **igorpi-loop-police** | Детекторы зацикливания (thinking/tool-вызовы/стагнация), recovery-режим |
| **igorpi-minimal-web** | web_search/web_get через Exa (+Bing fallback), SSRF-защита, guidance-слой |
| **igorpi-code-analysis** | LSP-анализ после edit/write (TS/Python/C++/Go), автофикс, tree-sitter (deps/unused/duplicates) |
| **igorpi-context-view** | `/context usage|injections`: что занимает контекст (системный промпт по источникам, tool definitions, история). Read-only, ноль инжектов; лёгкий аналог pi-context-view для pi 0.80.x |

Зависимости: context-tools → memory, subagents → memory + context-tools. Всё живёт в `agent/npm/`, подключается через `settings.json` → `packages`.

---

## 🎯 Ключевая идея: экономия контекста

1. **Большие выводы режутся.** read >2000 / bash >5000 символов → сохраняются в БД, в контекст идёт summary + `ctx_search "id:<N>"`.
2. **Результаты субагентов сжимаются** перед инъекцией (`quickCompress`), полный — в БД.
3. **Системный промпт адаптивный**: секция Context Preservation включается только после фактических сохранений в сессии; описания инструментов минимальны.
4. **Дедупликация**: повторные вызовы возвращают существующий ID (♻️), read-дедуп по файлу.

### Измеренная эффективность (A/B-тест, 6 задач × 5 прогонов)

| Сценарий | Экономия с context-tools |
|---|---|
| Простые задачи (1 tool call) | ~+4% (фикс-оверхед) |
| Чтение больших файлов (30K+) | **−36%** input-токенов |
| Смешанный набор | паритет (+3.5%) |

Вывод: расширение окупается на больших выводах и защищает от единичных выбросов по 30-40K символов.

---

## 🛠 Инструменты

### Контекстные (igorpi-context-tools)

| Tool | Отличия |
|---|---|
| `bash` | spawn + AbortSignal (Esc убивает процесс), timeout 30с, дедуп по хешу |
| `read` | images (png/jpg/gif/webp по magic bytes), offset/limit, дедуп по файлу |
| `grep` / `find` | rg/fd если установлены, shell-escaping всех аргументов |
| `ctx_search` | FTS5 по всем таблицам памяти; `id:<n>`/`id:<uuid>` — полный вывод |

### Субагенты (igorpi-subagents)

- **`spawn_agent` (tool)** — нативная делегация: основной агент передаёт задачу, получает сжатый результат (полный в БД). Использует живой lifecycle: turn-лимиты со steer+grace, факты из памяти в child-промпт, KV-кэш parent-префикса.
- **`/agent-bg <prompt>`** — ручной фоновый запуск (в TUI). Slash-команды не работают в headless `-p` режиме.
- `/agent-status`, `/agent-steer`, `/agent-result`, `/agents` (меню)

### Память (igorpi-memory)

Автоматика: извлечение фактов после каждого agent loop (решения/уроки/предпочтения), auto-purge раз в неделю (>50MB), auto-consolidation (>1000 фактов), secret-scanning перед сохранением, project isolation.

Команды: `/memory-stats`, `/memory-search`, `/memory-add`, `/memory-purge`, `/memory-consolidate`, `/memory-dedup`, `/memory-failures`, `/memory-subagents`

---

## 📊 Структура

```
agent/npm/
├── igorpi-context-tools/     # bash/read/grep/find/ls + ctx_search
│   ├── index.ts              # вход; без memory — неактивно
│   ├── register-tools.ts     # регистрация + renderCall/renderResult
│   ├── tools/                # ctx-bash, ctx-read, ctx-search, ctx-stats
│   └── utils/                # summary, analyzers, internal-paths, session-stats, fast-tools...
├── igorpi-memory/
│   ├── database.ts           # singleton, фасад над 10 репозиториями
│   ├── schema.ts             # 11 таблиц + FTS5 + триггеры
│   ├── session-memory.ts     # извлечение фактов (Unicode-aware паттерны)
│   ├── consolidation.ts      # Jaccard-слияние похожих
│   ├── result-compressor.ts  # quickCompress (LLM-путь не подключён)
│   ├── repositories/         # по таблице на репозиторий
│   └── commands/             # /memory-*, session-events (auto-purge, agent_end → facts)
├── igorpi-subagents/
│   ├── index.ts              # вход + wiring
│   ├── tool-spawn.ts         # spawn_agent tool (v18)
│   ├── agent-manager.ts      # lifecycle, очередь, maxConcurrent
│   ├── agent-runner.ts       # child-сессия: промпт, turn-лимиты, compaction
│   ├── custom-prompt.ts      # адаптивный системный промпт
│   ├── prompts.ts            # child-промпты, KV-кэш-оптимизация
│   └── commands/, ui/, renderers/
├── igorpi-loop-police/       # детекторы циклов
├── igorpi-minimal-web/       # web_search/web_get + SSRF-защита
├── igorpi-code-analysis/     # LSP + tree-sitter + автофикс
└── igorpi-context-view/      # /context usage|injections (read-only снимок payload)
```

---

## ⚙️ Настройка

`~/.pi/agent/settings.json` → `packages` (порядок важен: memory → context-tools → subagents):
```json
{
  "packages": [
    "npm:igorpi-minimal-web",
    "npm:igorpi-loop-police",
    "npm:igorpi-memory",
    "npm:igorpi-context-tools",
    "npm:igorpi-subagents",
    "npm:igorpi-code-analysis",
    "npm:pi-mcp-adapter",
    "npm:igorpi-context-view"
  ]
}
```

`~/.pi/agent/context-tools.json` (опционально): `{ "previewLength": 200 }`

Установка: `cd ~/.pi/agent/npm && npm install`, затем перезапуск pi.

---

## 🔍 Отладка

```bash
# Статистика памяти
sqlite3 ~/.pi/memory/unified.db "SELECT tool_name, COUNT(*), SUM(size) FROM tool_outputs GROUP BY tool_name;"
sqlite3 ~/.pi/memory/unified.db "SELECT COUNT(*) FROM session_facts;"
ls -lh ~/.pi/memory/unified.db

# Тест инструментов headless
pi -p --mode json "проверка" 
```

Бенчмарк контекстных инструментов: `~/pi-bench-harness/` (вне репо): `run_multi.py A|B` + `report`.

---

## 📝 Лицензия

MIT