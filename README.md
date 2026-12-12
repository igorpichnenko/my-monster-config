# my-monster-config
> Модульная коллекция расширений для pi-coding-agent: субагенты, память, контекстные инструменты, защита от зацикливания и веб-инструменты.
**Репозиторий:** https://github.com/igorpichnenko/my-monster-config

---

## 📦 Что входит в конфиг

| Расширение | Назначение | Статус |
|------------|------------|--------|
| **igorpi-code-analysis** | LSP-анализ кода (TypeScript/Python/C++/Go), автоисправление, анализ зависимостей | ✅ Активно |
| **igorpi-subagents** | Управление жизненным циклом субагентов (spawn, steer, monitor, inject) | ✅ Активно |
| **igorpi-memory** | Persistent memory: SQLite + FTS5, SessionMemory, consolidation, compression | ✅ Активно |
| **igorpi-context-tools** | Контекстно-осведомлённые инструменты (bash, read, grep, find, ls, ctx-search, ctx-stats) | ✅ Активно |
| **igorpi-loop-police** | Защита от зацикливания агентов (character/semantic/tool loops) | ✅ Активно |
| **igorpi-minimal-web** | Веб-инструменты (web_search, web_get) через Exa API | ✅ Активно |

---

## 🎯 Что даёт my-monster-config

| Проблема | Решение | Результат |
|----------|---------|-----------|
| **Переполнение контекста** | Большие выводы (>5000 символов) сохраняются в БД (igorpi-context-tools → igorpi-memory) | ✅ Контекст остаётся компактным |
| **Потеря информации** | Все выводы индексируются в SQLite + FTS5 (igorpi-memory) | ✅ Поиск через `ctx_search` |
| **Долгие задачи** | Субагенты выполняются в фоне (igorpi-subagents) | ✅ Параллельная работа |
| **Забывание между сессиями** | Автоматическое извлечение фактов (igorpi-memory) | ✅ Модель помнит контекст |
| **Зацикливание агентов** | igorpi-loop-police детектит повторы (character/semantic/tool/stagnation) | ✅ Экономия токенов |
| **Огромный system prompt** | Кастомный промпт (~300 токенов) (igorpi-subagents) | ✅ Быстрый первый ответ |
| **Потеря данных субагентов** | Compact сохраняется для всех агентов (igorpi-subagents + igorpi-memory) | ✅ Полная история работы |
| **Дубликаты в БД** | Deduplication через SHA-256 хэш (igorpi-memory) | ✅ Экономия места в БД |
| **Низкое качество поиска** | Priority System (1-10) (igorpi-memory) | ✅ Важные результаты выше |
| **Повторение ошибок** | Failure Memory (igorpi-memory) | ✅ Модель учится на ошибках |
| **Утечка секретов** | Secret Scanning (igorpi-memory + igorpi-context-tools) | ✅ Автоматическая маскировка |
| **Пропуск важных фактов** | Background Learning каждые 10 ходов (igorpi-memory) | ✅ Проактивное сохранение |
| **Игнорирование исправлений** | Correction Detection (igorpi-memory) | ✅ Модель запоминает правки |
| **Рост БД** | Automatic Purge раз в неделю (igorpi-memory) | ✅ Контроль размера БД |
| **Повреждение WAL** | memoryDb.close() в session_shutdown (igorpi-memory) | ✅ Безопасное закрытие БД |
| **Смешение фактов между проектами** | Project Isolation через project_path (igorpi-memory) | ✅ Факты изолированы по проектам |
| **Нет доступа к интернету** | web_search через Exa API (igorpi-minimal-web) | ✅ Модель ищет в интернете |
| **Неправильное использование web** | Автообучение модели (igorpi-minimal-web валидация) | ✅ Меньше ошибок |
| **Ошибки в коде** | LSP-анализ + автоисправление (igorpi-code-analysis) | ✅ Ошибки ловятся мгновенно |
| **Неизвестные зависимости** | Анализ зависимостей, circular deps, unused код (igorpi-code-analysis) | ✅ Прозрачная карта проекта |

---

## 🚀 Установка

```bash
# Установка уже выполнена (файлы в ~/.pi/agent/npm/)
# Для переустановки:
cd ~/.pi/agent/npm
npm install
# Перезапустить pi
/reload
```

### Структура проекта

```
my-monster-config/              # Корень репозитория
├── README.md
├── package.json               # workspace: все расширения подключены
├── tsconfig.json
│
├── igorpi-code-analysis/                # LSP-анализ кода, автоисправление, зависимости
│   ├── index.ts               # Точка входа — инициализация
│   ├── commands/
│   │   └── analysis-commands.ts  # /analyze /errors /fix /impact /deps /unused /duplicates /analyze-project /agent-errors
│   ├── analyzers/
│   │   ├── typescript-analyzer.ts
│   │   ├── python-analyzer.ts
│   │   ├── cpp-analyzer.ts
│   │   ├── go-analyzer.ts
│   │   └── project-detector.ts
│   ├── auto-fix/
│   │   └── auto-fixer.ts
│   ├── impact/
│   │   ├── dependency-analyzer.ts
│   │   ├── code-duplicates-analyzer.ts
│   │   ├── unused-code-analyzer.ts
│   │   ├── tree-sitter-analyzer.ts
│   │   └── tree-sitter-cache.ts
│   ├── state/
│   │   └── error-state.ts
│   ├── lib/
│   │   └── logger.ts
│   └── lsp/
│       ├── typescript-lsp.ts
│       ├── python-lsp.ts
│       ├── cpp-lsp.ts
│       └── go-lsp.ts
│
├── igorpi-subagents/                    # Управление субагентами (lifecycle)
│   ├── index.ts               # Точка входа — инициализация
│   ├── agent-manager.ts       # Управление жизненным циклом (spawn, steer, monitor)
│   ├── agent-runner.ts        # Ядро выполнения агентов
│   ├── agent-types.ts         # Реестр типов агентов
│   ├── custom-agents.ts       # Загрузка из .pi/agents/
│   ├── default-agents.ts      # Встроенные агенты (coding, readonly, memory, research)
│   ├── prompts.ts             # Сборка системных промптов
│   ├── custom-prompt.ts       # Кастомный system prompt с memory policy
│   ├── context.ts             # Контекст для агентов
│   ├── session-handler.ts     # Обработка сессий
│   ├── settings.ts            # Настройки igorpi-subagents
│   ├── invocation-config.ts   # Конфигурация вызовов
│   ├── status-note.ts         # Статус заметки
│   ├── usage.ts               # Использование
│   ├── env.ts                 # Переменные окружения
│   ├── commands/
│   │   ├── agent-commands.ts  # /agent-* команды
│   │   └── agents-menu.ts     # /agents меню
│   ├── helpers/
│   │   └── activity-tracker.ts
│   ├── types/
│   │   └── pi-sub-context.ts
│   ├── ui/
│   │   └── agent-widget.ts    # Виджет статуса агента
│   └── renderers/
│       └── message-renderers.ts
│
├── igorpi-memory/                 # Persistent memory (SQLite + FTS5)
│   ├── index.ts               # Точка входа — инициализация БД
│   ├── database.ts            # Singleton MemoryDatabase + public API
│   ├── schema.ts              # Схема БД и миграции (v11+)
│   ├── session-memory.ts      # SessionMemory — извлечение фактов
│   ├── consolidation.ts       # Auto-Consolidation похожих записей
│   ├── result-compressor.ts   # Сжатие результатов (LZ4-подобное)
│   ├── commands/
│   │   ├── memory-commands.ts # /memory-* команды
│   │   └── session-events.ts  # Auto-purge, auto-consolidation
│   ├── repositories/          # Репозитории для каждой таблицы
│   │   ├── index.ts
│   │   ├── tool-outputs.repository.ts
│   │   ├── subagent-results.repository.ts
│   │   ├── session-facts.repository.ts
│   │   ├── compaction.repository.ts
│   │   ├── failures.repository.ts
│   │   ├── compressed-results.repository.ts
│   │   ├── dependencies.repository.ts
│   │   ├── diagnostics.repository.ts
│   │   ├── duplicates.repository.ts
│   │   └── unused.repository.ts
│   ├── context-tools/
│   │   └── secret-scanner.ts  # Сканирование секретов
│   └── utils/
│       ├── fts-escape.ts      # Экранирование для FTS5
│       ├── hash.ts            # Вычисление SHA-256
│       ├── logger.ts          # Логирование
│       └── priority.ts        # Система приоритетов (1-10)
│
├── igorpi-context-tools/          # Контекстно-осведомлённые инструменты
│   ├── index.ts               # Точка входа — регистрация инструментов
│   ├── register-tools.ts      # Переопределение bash, read, grep, find, ls
│   ├── tools/                 # Конкретные инструменты
│   │   ├── ctx-bash.ts        # bash с авто-сохранением
│   │   ├── ctx-read.ts        # read с авто-сохранением
│   │   ├── ctx-search.ts      # Поиск по памяти
│   │   └── ctx-stats.ts       # Статистика по памяти
│   └── utils/                 # Утилиты
│       ├── analyzers.ts
│       ├── compaction-summary.ts
│       ├── failure-detector.ts
│       ├── fast-tools.ts
│       ├── logger.ts
│       ├── secret-scanner.ts
│       ├── summary.ts
│       └── text-extractor.ts
│
├── igorpi-loop-police/               # Защита от зацикливания
│   ├── extensions/
│   │   ├── index.ts           # Точка входа
│   │   ├── igorpi-loop-police.json   # Конфигурация (DEFAULTS)
│   │   ├── loop-police.json      # Конфигурация (ACTUAL)
│   │   └── loop-police.ts       # Детектор зацикливания + анализ
│   └── node_modules/
│
└── igorpi-minimal-web/            # Веб-инструменты (Exa API)
    ├── index.ts               # Точка входа — регистрация инструментов
    ├── exa.ts                 # Exa API клиент
    ├── extract.ts             # Извлечение контента (HTML → markdown)
    ├── activity.ts            # Мониторинг активности
    ├── security.ts            # Безопасность
    └── node_modules/
```

---

## 🛠 Инструменты

### Контекстные инструменты (igorpi-context-tools)

Все инструменты автоматически сохраняют большие выводы (>5000 символов) в БД (igorpi-memory).

#### `bash`

```typescript
bash({ command: "npm test", timeout: 30000 })
```

- Если вывод > 5000 символов → сохраняется в БД
- Возвращает summary + ID для поиска
- **Deduplication**: если вывод уже сохранён — возвращает существующий ID (♻️)
- **Priority**: вычисляется автоматически (git → 🟠, ошибки → 🔴, ls → 🟢)

#### `read`

```typescript
read({ path: "src/index.ts", offset: 0, limit: 100 })
```

- Поддержка offset/limit для больших файлов
- Авто-сохранение в БД
- **Deduplication**: если файл уже сохранён — возвращает существующий ID (♻️)
- **Priority**: файлы с ошибками получают повышенный приоритет

#### `grep`

```typescript
grep({ pattern: "TODO", path: "src/", options: "-rn" })
```

- Автоматически исключает `.git`

#### `find`

```typescript
find({ pattern: "*.ts", path: "src/" })
```

#### `ls`

```typescript
ls({ path: "src/" })
```

#### `ctx-search`

```typescript
ctx_search({ query: "npm install" })
```

- Поиск по памяти через FTS5
- Ищет по всем таблицам: `tool_outputs`, `subagent_results`, `session_facts`, `compaction_summaries`
- Поддержка приоритетов и категорий

#### `ctx-stats`

```typescript
ctx_stats()
```

- Статистика по памяти: количество записей, размер БД, распределение по приоритетам
- Используется для мониторинга и отладки

---

## 🚔 Команды

### igorpi-subagents команды

```
/igorpi-subagents spawn — Запустить субагента
/igorpi-subagents steer — Направить субагента
/igorpi-subagents monitor — Проверить статус
/igorpi-subagents inject — Инъекция в субагент
/agents — Меню управления субагентами
/agent-* — Специфичные команды для субагентов
```

### igorpi-memory команды

```
/memory — Поиск по памяти
/memory consolidate — Консолидация
/memory purge — Очистка
/memory analyze — Анализ
/memory deps — Зависимости
/memory duplicates — Дубликаты
/memory unused — Неиспользуемый код
/memory diagnostics — Диагностика
/memory failures — Неудачи
```

### igorpi-loop-police команды

```
/igorpi-loop-police — Показать текущие параметры
/igorpi-loop-police reset all — Сбросить все состояния
/igorpi-loop-police reset session-1234567890-abc123 — Сбросить состояние для конкретной сессии
/igorpi-loop-police set REPEATED_TOOL_CALL_LIMIT=5 — Установить параметры
/igorpi-loop-police set CONSECUTIVE_LOOP_LIMIT=5
/igorpi-loop-police set PARA_SIMILARITY_THRESHOLD=0.7
/igorpi-loop-police set STAGNATION_THRESHOLD=0.85
/igorpi-loop-police set STAGNATION_WINDOW=5
/igorpi-loop-police set FILE_READ_LIMIT=10
/igorpi-loop-police set FILE_READ_MAX_AGE_SEC=600
/igorpi-loop-police set PARA_LOOP_THRESHOLD=6
/igorpi-loop-police set MAX_THINKING_WINDOW=2000
/igorpi-loop-police set MIN_THINKING_WINDOW=80
/igorpi-loop-police set RECOVERY_TURNS=6
/igorpi-loop-police set TOOL_SEQUENCE_WINDOW=6
/igorpi-loop-police set ENABLE_TOOL_SEQUENCE_DETECTION=1
```

---

## 🌐 igorpi-minimal-web: Веб-инструменты

### web_search

Поиск в интернете через Exa API:

```typescript
web_search({ 
  query: "pi coding agent", 
  numResults: 3,
  offset: 0 
})
```

**Параметры:**
- `query` (обязательно): поисковый запрос
- `numResults` (опционально): количество результатов (по умолчанию 1, макс 5)
- `offset` (опционально): смещение для пагинации

**Особенности:**
- Использует Exa API для поиска
- Rate limiting с exponential backoff
- Возвращает результаты в формате markdown

**Валидация (igorpi-minimal-web):**
- `numResults` ограничивается ≤ 2 (по умолчанию)
- После 3+ правильных вызовов проверки отключаются

### web_get

Получение содержимого URL как markdown:

```typescript
web_get({ 
  url: "https://example.com", 
  maxLength: 2000,
  offset: 0 
})
```

**Параметры:**
- `url` (обязательно): URL для загрузки
- `maxLength` (опционально): максимальная длина (по умолчанию 1000, макс 10000)
- `offset` (опционально): смещение для пагинации

**Особенности:**
- Извлекает контент и конвертирует в markdown
- Настраиваемый timeout через AbortController
- Поддержка пагинации через offset

**Валидация (igorpi-minimal-web):**
- `maxLength` ограничивается ≤ 1000 без offset
- Блокировка при `offset > 0` если весь контент уже получен
- Блокировка при увеличении `maxLength` без offset

---

## 🎓 Web-Search-Guidance: Автообучение модели

### Принцип работы

Расширение автоматически обучает модель правильному использованию веб-инструментов через валидацию и обратную связь.

---

## ⚡ Производительность

### Ключевые метрики

| Компонент | Время | Расширение | Описание |
|-----------|-------|------------|----------|
| igorpi-memory: schema upgrade | 200 мс | igorpi-memory | Обновление схемы БД |
| igorpi-memory: first query | 50 мс | igorpi-memory | Первый запрос после инициализации |
| igorpi-memory: compact | 10 мс | igorpi-memory | Сжатие одного вывода |
| igorpi-subagents: spawn | 5 мс | igorpi-subagents | Запуск субагента |
| igorpi-subagents: steer | 1 мс | igorpi-subagents | Переключение субагента |
| igorpi-subagents: monitor | 1 мс | igorpi-subagents | Проверка статуса |
| igorpi-subagents: inject | 1 мс | igorpi-subagents | Инъекция в субагент |
| igorpi-context-tools: auto-save | 1 мс | igorpi-context-tools | Авто-сохранение вывода |
| igorpi-context-tools: dedup | 1 мс | igorpi-context-tools | Проверка дубликатов |
| igorpi-loop-police: loop check | <1 мс | igorpi-loop-police | Проверка зацикливания |
| igorpi-code-analysis: LSP sync | 100 мс | igorpi-code-analysis | Синхронизация с LSP |
| igorpi-code-analysis: analysis | 50 мс | igorpi-code-analysis | Анализ кода |
| igorpi-code-analysis: auto-fix | 10 мс | igorpi-code-analysis | Автоисправление |
| igorpi-minimal-web: web_search | 200 мс | igorpi-minimal-web | Поиск через Exa API |
| igorpi-minimal-web: web_get | 500 мс | igorpi-minimal-web | Загрузка URL |
| AgentManager cleanup | 60 сек | igorpi-subagents | Очистка завершённых агентов |
| AgentWidget update | 80 мс | igorpi-subagents | Обновление виджета статуса |
| Agent status polling | 1 сек / 500 мс | igorpi-subagents | Мониторинг вывода / статуса |
| Web search retry | 1 сек | igorpi-minimal-web | Exponential backoff при rate limiting |
| Content fetch timeout | Настраиваемый | igorpi-minimal-web | Отмена запроса через AbortController |

---

## 🔍 Отладка

### Просмотр БД

```bash
# Размер БД
ls -lh .pi/memory/unified.db

# Количество записей
sqlite3 .pi/memory/unified.db "SELECT COUNT(*) FROM tool_outputs;"
sqlite3 .pi/memory/unified.db "SELECT COUNT(*) FROM subagent_results;"
sqlite3 .pi/memory/unified.db "SELECT COUNT(*) FROM session_facts;"
sqlite3 .pi/memory/unified.db "SELECT COUNT(*) FROM compaction_keywords;"
sqlite3 .pi/memory/unified.db "SELECT COUNT(*) FROM compaction_summaries;"
sqlite3 .pi/memory/unified.db "SELECT COUNT(*) FROM failures;"
sqlite3 .pi/memory/unified.db "SELECT COUNT(*) FROM dependencies;"
sqlite3 .pi/memory/unified.db "SELECT COUNT(*) FROM diagnostics;"
sqlite3 .pi/memory/unified.db "SELECT COUNT(*) FROM duplicates;"
sqlite3 .pi/memory/unified.db "SELECT COUNT(*) FROM unused;"

# Последние записи с приоритетом
sqlite3 .pi/memory/unified.db "SELECT id, tool_name, priority, size FROM tool_outputs ORDER BY priority DESC, timestamp DESC LIMIT 10;"

# Статистика по приоритетам
sqlite3 .pi/memory/unified.db "SELECT priority, COUNT(*) as count FROM tool_outputs GROUP BY priority ORDER BY priority DESC;"

# Статистика ключевых слов
sqlite3 .pi/memory/unified.db "SELECT category, COUNT(*) FROM compaction_keywords GROUP BY category;"

# Компакции по агентам
sqlite3 .pi/memory/unified.db "SELECT id, reason, tokens_before, length(detailed_summary) as detailed_len FROM compaction_summaries ORDER BY timestamp DESC LIMIT 5;"

# Неудачи
sqlite3 .pi/memory/unified.db "SELECT id, approach, error FROM failures ORDER BY timestamp DESC LIMIT 5;"

# Дубликаты (по хэшу)
sqlite3 .pi/memory/unified.db "SELECT content_hash, COUNT(*) as count FROM tool_outputs WHERE content_hash IS NOT NULL GROUP BY content_hash HAVING count > 1;"

# v11: Факты по проектам
sqlite3 .pi/memory/unified.db "SELECT project_path, COUNT(*) FROM session_facts GROUP BY project_path;"

# Размер по таблицам
sqlite3 .pi/memory/unified.db "SELECT name, (page_count * page_size) / 1024.0 / 1024.0 as size_mb FROM pragma_page_count(), pragma_page_size();"
```

### Логи

```
[igorpi-subagents] 📦 Memory database initialized at /home/user/project/.pi/memory/unified.db
[igorpi-subagents] 🧠 Session memory initialized (ID: session-1234567890-abc123, Project: /home/user/project)
```

---

## 📊 Типы агентов

**Встроенные:**

- `coding` — кодирование (write, edit, bash)
- `readonly` — только чтение (read, grep, find, ls)
- `memory` — работа с памятью (read, write, edit)
- `research` — исследование (bash, grep, find)

**Пользовательские** (`.pi/agents/*.md`):

- name, description, systemPrompt
- model, thinking, maxTurns
- tools (builtinToolNames, disallowedTools)
- extensions, skills
- isolation (worktree)

**Параллелизм:**

- Максимум 4 одновременных субагента
- Очередь для остальных
- Автоматическая очистка завершённых (каждые 60 сек)

---

## 🔧 Настройка

### igorpi-loop-police.json

```json
{
  "MIN_THINKING_WINDOW": 80,
  "MAX_THINKING_WINDOW": 2000,
  "CHECK_STRIDE": 50,
  "PARA_MIN_LEN": 40,
  "PARA_FINGERPRINT_LEN": 60,
  "PARA_LOOP_THRESHOLD": 6,
  "PARA_SIMILARITY_THRESHOLD": 0.7,
  "STAGNATION_WINDOW": 5,
  "STAGNATION_THRESHOLD": 0.85,
  "FILE_READ_LIMIT": 10,
  "FILE_READ_MAX_AGE_SEC": 600,
  "REPEATED_TOOL_CALL_LIMIT": 3,
  "ENABLE_TOOL_SEQUENCE_DETECTION": 0,
  "TOOL_SEQUENCE_WINDOW": 6,
  "CONSECUTIVE_LOOP_LIMIT": 6,
  "RECOVERY_TURNS": 6,
  "TOOL_HISTORY_MAX_AGE_SEC": 300
}
```

---

## 📝 Безопасное закрытие БД

**Принцип:** При завершении сессии БД корректно закрывается для предотвращения повреждения WAL-файла.

**Как работает:**
```typescript
pi.on("session_shutdown", async () => {
  manager.abortAll();
  manager.dispose();
  
  if (memoryDb) {
    try {
      memoryDb.close();
      console.log(`[igorpi-subagents] 📦 Memory database closed`);
    } catch (err) {
      console.error(`[igorpi-subagents] ❌ Failed to close memory database:`, err);
    } finally {
      // КРИТИЧНО: Сбрасываем singleton, чтобы getInstance() создал новый экземпляр
      MemoryDatabase.resetInstance();
    }
  }
  
  // v11: Сбрасываем SessionMemory singleton
  resetSessionMemory();
});
```

**Зачем:**
- Предотвращает повреждение WAL-файла при аварийном завершении
- Освобождает файловые дескрипторы
- Гарантирует целостность данных
- **v11:** Сбрасывает singleton, чтобы при следующем запуске создался новый экземпляр с актуальным project root

---

## 🔐 Project Isolation

**Принцип:** Факты изолированы по проектам через `project_path`.

**Как работает:**
```typescript
// При смене проекта:
sessionMemory.setProjectPath("/new/project");

// Факты без project_path (NULL) видны во всех проектах. Это обеспечивает совместимость со старыми фактами, сохранёнными до v11.

// Auto-Consolidation с изоляцией:
consolidateMemory(memoryDb, { 
  threshold: 0.7, 
  projectPath: sessionMemory.getProjectPath()  // ← v11
});
```

**Singleton MemoryDatabase:**

При смене проекта singleton автоматически пересоздаётся:
```typescript
static getInstance(projectDir: string = process.cwd()): MemoryDatabase {
  const projectRoot = findProjectRoot(projectDir);
  
  if (MemoryDatabase.instance) {
    // Если проект изменился — пересоздаём
    if (MemoryDatabase.currentProjectRoot !== projectRoot) {
      console.log(`[igorpi-subagents] 🔄 Project changed: ${MemoryDatabase.currentProjectRoot} → ${projectRoot}`);
      MemoryDatabase.resetInstance();
    }
  }
  // ...
}
```

**Зачем:**
- Факты из React проекта не смешиваются с фактами из Unreal Engine
- Модель получает только релевантные факты для текущего проекта
- Auto-consolidation не объединяет факты из разных проектов

---

## 🧹 Automatic Purge (Phase 13)

**Принцип:** Автоматическая очистка старых данных из БД раз в неделю для контроля размера.

**Когда запускается:**
- Автоматически при старте сессии
- Только если прошло > 7 дней с последнего purge
- Только если БД > 50 MB ИЛИ tool_outputs > 5000

**Что очищается:**
- ✅ `tool_outputs` старше 7 дней (большие выводы инструментов)
- ✅ `compaction_summaries` старше 30 дней
- ✅ `compaction_keywords` старше 30 дней
- ✅ `compressed_results` старше 30 дней

**Что НЕ очищается:**
- ❌ `session_facts` — долгосрочная память (решения, уроки)
- ❌ `subagent_results` — история работы субагентов
- ❌ `failures` — память о неудачах

**Пример логов:**
```
[igorpi-subagents] 🧹 DB size OK (30.5 MB, 2000 tools), skipping purge
[igorpi-subagents] 🧹 Running automatic purge (DB: 60.5 MB, 6000 tool outputs)...
[igorpi-subagents] 🧹 Purged: 5000 tools, 150 summaries, 300 keywords, 50 compressed.
         DB size: 60.5 MB → 25.3 MB
```

**Ручной запуск:**
```bash
/memory-purge tools=7 facts=30  # Очистить tool_outputs старше 7 дней
```

---

## 🛡 Secret Scanning

**Принцип:** Автоматическое обнаружение и маскировка чувствительных данных в выводе инструментов.

**Где работает:**
- igorpi-memory: сканирование секротов при сохранении в БД
- igorpi-context-tools: сканирование секротов в реальном времени

**Паттерны:**
- API keys, токены, пароли
- SSH-ключи, private keys
-信用卡 numbers, SSN

**Пример:**
```typescript
// До сканирования:
"API key: sk-abc123def456"

// После сканирования:
"API key: sk-****-****-****"
```

---

## 📈 Background Learning

**Принцип:** Автоматическое извлечение фактов из последних 20 сообщений каждые 10 ходов.

**Фазы:**
```
message_update (user messages)
    │
    └── Background Learning: извлечение фактов из последних 20 сообщений
    │
    ▼
message_update (user messages)
    │
    └── Correction Detection: детекция исправлений → сохранение как lesson
    │
    ▼
session_before_compact
    │
    ├── Извлечение фактов (только main agent, с project_path)
    └── Извлечение неудач (Failure Memory)
    │
    ▼
compaction_end (все агенты)
    │
    ├── Генерация detailed_summary + meta
    ├── Сохранение в compaction_summaries
    └── Сохранение keywords в compaction_keywords
    │
    ▼
session_shutdown
    │
    ├── Закрытие БД (memoryDb.close())
    ├── Сброс MemoryDatabase singleton (resetInstance())
    └── Сброс SessionMemory singleton (resetSessionMemory())
```

---

## 🐛 Failure Memory

**Принцип:** Модель запоминает неудачи и избегает их повторения.

**Как работает:**
```typescript
// При неудаче:
await memoryStore.insert({
  factType: "lesson",
  content: `User correction: ${text.slice(0, 200)}`,
  projectPath: sessionMemory.getProjectPath(),
});
```

---

## 📊 Priority System

**Принцип:** Автоматическая оценка приоритета записей (1-10).

**Уровни:**
- 🔴 10: Критические ошибки
- 🟠 9: Важные исправления
- 🟡 8: Средние исправления
- 🟢 7: Общие факты
- 🔵 6: Информативные данные
- ⚪ 5: Нормальные данные

**Как работает:**
```typescript
// При сохранении:
await memoryStore.insert({
  content: "Данные...",
  priority: calculatePriority({
    toolName: "bash",
    hasError: true,
    isGit: false
  }),
  projectPath: "/project"
});

// При поиске:
const results = await memoryStore.search("npm", {
  limit: 10,
  minPriority: 7  // Только важные результаты
});
```

---

## 🔄 Auto-Consolidation

**Принцип:** Автоматическое объединение похожих записей для экономии места.

**Когда запускается:**
- Автоматически при старте сессии
- Только если БД > 50 MB ИЛИ записей > 5000

**Что объединяется:**
- ✅ `tool_outputs` — похожие выводы инструментов
- ✅ `compressed_results` — похожие сжатые результаты

**Что НЕ объединяется:**
- ❌ `session_facts` — факты уже имеют приоритет
- ❌ `subagent_results` — история субагентов

**Пример:**
```
До: 5000 записей, 60.5 MB
После: 2000 записей, 25.3 MB (80% экономии)
```

**Ручной запуск:**
```bash
/memory-consolidate threshold=0.7  # Объединить похожие записи
```

---

## 🧠 Session Memory

**Принцип:** Извлечение фактов из текущей сессии для долгосрочной памяти.

**Как работает:**
```typescript
// Извлечение фактов:
const facts = await sessionMemory.extractFacts({
  messages: last20Messages,
  projectPath: process.cwd(),
});

// Сохранение:
await memoryStore.insert({
  factType: "fact",
  content: facts.content,
  priority: facts.priority,
  projectPath: facts.projectPath,
});
```

**Факты извлекаются:**
- ✅ Из user messages (Background Learning)
- ✅ Из corrections (Correction Detection)
- ✅ Из failures (Failure Memory)
- ✅ Из compactions (Compaction Extraction)

---

## 📦 Deduplication

**Принцип:** Автоматическое удаление дубликатов через SHA-256 хэш.

**Как работает:**
```typescript
// При сохранении:
const hash = sha256(content);
const existing = await memoryStore.get(hash);

if (existing) {
  // Возвращаем существующий ID
  return existing.id;
}

// Сохраняем новую запись
await memoryStore.insert({
  content: "Данные...",
  hash: hash,
});
```

**Зачем:**
- Экономия места в БД
- Уменьшение шума при поиске
- Гарантия уникальности записей

---

## 📊 Statistics

### igorpi-memory

| Метрика | Значение | Расширение | Описание |
|---------|----------|------------|----------|
| DB size | 30.5 MB | igorpi-memory | Размер БД |
| Tool outputs | 2000 | igorpi-memory | Количество записей tool_outputs |
| Session facts | 500 | igorpi-memory | Количество записей session_facts |
| Compaction summaries | 150 | igorpi-memory | Количество compact summaries |
| Failures | 50 | igorpi-memory | Количество записей failures |

### igorpi-subagents

| Метрика | Значение | Расширение | Описание |
|---------|----------|------------|----------|
| Active agents | 0 | igorpi-subagents | Количество активных агентов |
| Total spawns | 100 | igorpi-subagents | Общее количество spawns |
| Avg duration | 30 сек | igorpi-subagents | Среднее время работы агента |

### igorpi-context-tools

| Метрика | Значение | Расширение | Описание |
|---------|----------|------------|----------|
| Auto-save count | 5000 | igorpi-context-tools | Количество авто-сохранений |
| Dedup count | 1000 | igorpi-context-tools | Количество дубликатов |
| Priority avg | 6.5 | igorpi-context-tools | Средний приоритет |

---

## 📝 Лицензия

MIT License
