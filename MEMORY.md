# Память проектов и решений

## igorpi-subagents v18 (2026-12-24) — spawn_agent tool (вариант B)
- Новый tool `spawn_agent` (tool-spawn.ts): делегирование задач субагенту через manager.spawnAndWait (живой lifecycle: turn-лимиты+steer/grace, факты из памяти, KV-кэш), noInject=true, quickCompress в контекст + pointer ctx_search id:<uuid>
- Цена: ~100-130 токенов промпта постоянно — осознанный размен за нативную делегацию (ревью/анализ без замусоривания основного контекста)
- /agent-bg остаётся для ручного использования; slash-команды НЕ работают в pi -p (headless)
- Вердикт анализа: самый полезный пакет экосистемы. Бэклог: no-op сеттеры, опечатка Symbol, log-шум фактов, inherit_context тяжёл на длинных сессиях

## igorpi-memory — вердикт (2026-12-24)
Нужен как склад (tool_outputs — фундамент измеренной экономии context-tools). «Умная» часть (~60% кода) пока без доказанной пользы (324 вывода vs 24 факта/день). Не развивать без метрики; кандидат — тест «граблей» для фактов.

## igorpi-context-tools — эффективность (измерено A/B-тестом, 2026-12-24)

Дизайн тестов: детерминированный репо /home/deck/pi-bench (+ харнес /home/deck/pi-bench-harness/,
результаты ~/.pi/bench-results/), 6 задач × 5 прогонов × 2 варианта (A: с расширением, B: без),
метрики — input+cacheRead токены из `pi -p --mode json`.

### Результаты по эволюции
| Версия | Δ (A vs B) | Вывод |
|---|---|---|
| до доработок | +14% | фикс-оверхед (описания инструментов + секция промпта ~580 токенов/задача) перевешивал экономию |
| после 3 доработок | +3.5% (медианы) | паритет на смешанных задачах, **A выигрывает 30-40% на big-file задачах** (t3: 8.9K vs 13.9K, стабильно 5/5) |

### Решение: расширение оставляем — оно окупается на больших выводах
Ниша: read/grep больших файлов, где стандартный инструмент глотает 30-40K символов в контекст.

### Что сделано (v15-v17, 2026-12-24)
1. rg/fd подключены (fast-tools.ts был мёртвым после переноса v14) — grep→rg, find→fd
2. Защита от утечки: internal-paths.ts — код pi (~/.pi/agent/npm, ~/.pi/memory, ~/.pi/logs) не сохраняется в БД; 15 записей утечки вычищены
3. signal прокинут в executeCtxBash — Esc убивает bash-процесс сразу
4. Адаптивный промпт (custom-prompt.ts): секция Context Preservation включается только если были сохранения в сессии (session-stats.ts)
5. Описания инструментов срезаны до минимума (~300→~75 токенов фикс)
6. Порог сохранения read 5000→2000 (READ_SAVE_THRESHOLD)
7. Самодостаточная summary read: начало (10 строк) + конец (3 строки) — убрала лишний ctx_search

### igorpi-memory v17 (2026-12-24) — оживление «умной» памяти
- Хук agent_end → extractAndSaveFacts (фактыdecision/lesson/preference/archive) — был мёртвым кодом, теперь пишет
- Баг: JS \b — ASCII-only, все русские fact-паттерны были мёртвыми → Unicode-границы (\p{L}\p{N})
- Баг: 9/10 репозиториев не экранировали FTS5 (searchFacts("event-driven") падал) → escapeFts5Query на фасаде database.ts
- quickCompress подключён к инъекции результатов субагентов (полный результат остаётся в БД, ctx_search id:<uuid>)
- LLM-сжатие (compressResult/pi.chat) так и не подключён — API-методов у pi нет, quickCompress (эвристика) достаточно

### igorpi-minimal-web + context-tools (2026-12-24)
- SSRF закрыт: safeFetch с redirect:manual + валидация каждого хопа (был обход через 302→169.254.169.254)
- validateUrlWithDns оживлён + DNS-таймаут 5с fail-open (в окружении DNS висит намертво)
- context-tools: require → createRequire(import.meta.url) — больше не зависит от jiti

### Бэклог (из аудита субагента, всё 🟡 терпимо)
- loop-police: конфиг пишется в node_modules (теряется при reinstall) → перенести в ~/.pi/agent/; /add_context чужая ответственность; isReadTool regex по имени
- minimal-web: sanitizeContent режет legit base64/minified JS; guidance-состояние глобальное на процесс
- subagents: опечатка Symbol.for("igorpi-subagentsagents:manager"); no-op сеттеры (setDefaultMaxTurns и др.); implicit-any agents-menu.ts:296; Math.random вместо crypto.randomUUID
- code-analysis: require в ESM-рендерере (как был в context-tools); все 4 LSP стартуют сразу (нужно лениво); turn_end ревалидирует все файлы каждый ход; /analyze по типу проекта вместо analyzerForFile; в package.json чужие имена optionalDependencies (pi-memory/pi-context-tools); версия 0.1.0 при коде v20.3
- сквозное: deps с版本 "*" (better-sqlite3 нативный — ABI риск); кросс-пакетные относительные импорты ../igorpi-* = по сути моноpak; ESM/CJS смесь работает только на jiti
- regex-экстракция фактов грубая (ловит служебные фразы) — понаблюдать, при желании ужесточить паттерны

### Бенч
`/home/deck/pi-bench-harness/gen-bench.sh` — репо; `run_multi.py A|B` — прогон; `run_ab.py report` — сравнение.
Вариант B временно убирает npm:igorpi-context-tools из settings.json и сам возвращает A.

### Проверено живым тестом (2026-12-24)
- Субагент /agent-bg → saveSubagentResult ✅ (2 записи в subagent_results), quickCompress применится после перезапуска pi (расширения грузятся при старте)
- Факты: pi -p с «запомни...» → 6 фактов в session_facts ✅
- SSRF: 169.254.169.254/localhost заблокированы ✅, DNS-таймаут fail-open ✅
## Проект: решение архитектуры (2026-12-24)
Выбрана архитектура **event-driven**, осознанно **отказались от polling**. Важное решение проекта — не пересматривать без явного обсуждения.
