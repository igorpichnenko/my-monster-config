/**
 * igorpi-context-view — лёгкий аналог pi-context-view для pi 0.80.x.
 *
 * Зачем: оригинал требует pi >= 1.3.0 (события context_with_system,
 * cache_warming_decision, agent_settled), которых здесь нет.
 * Здесь всё делается на доступных хуках:
 *   - before_provider_request — снимок финального payload (системный
 *     промпт, tool definitions, история сообщений);
 *   - ctx.getSystemPromptOptions() — базовые компоненты промпта
 *     (context files, skills, guidelines, append и т.п.).
 *
 * Ноль инструментов в контекст, ноль инжектов в системный промпт:
 * только read-only хуки и команда /context.
 *
 * Команды:
 *   /context            — usage + injections одним отчётом
 *   /context usage      — карта использования контекста
 *   /context injections — разбивка системного промпта по источникам
 */

import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { DynamicBorder, getMarkdownTheme } from "@earendil-works/pi-coding-agent";
import { Container, Markdown, Text, matchesKey } from "@earendil-works/pi-tui";

// ============================================================
// Оценка токенов
// ============================================================
// Точного токенизатора под llama-server тут нет, поэтому грубо chars/4.
// Для кириллицы реальный коэффициент ближе к 2-3, т.е. оценка занижает.
// Это индикатор пропорций, не абсолют.

const estTokens = (chars: number): number => Math.round(chars / 4);

const fmt = (chars: number): string => {
  const t = estTokens(chars);
  const n = chars >= 1000 ? `${(chars / 1000).toFixed(1)}k` : `${chars}`;
  return `${n} chars ≈ ${t >= 1000 ? `${(t / 1000).toFixed(1)}k` : t} tok`;
};

const pct = (part: number, total: number): string =>
  total > 0 ? `${((part / total) * 100).toFixed(1)}%` : "0%";

// ============================================================
// Снимок последнего запроса (из before_provider_request)
// ============================================================

type ToolSize = { name: string; chars: number };

// Группа истории: ключ вида "role:user", "tool:grep", "thinking"
type MsgGroup = { key: string; label: string; chars: number; count: number };

type Snapshot = {
  time: number;
  systemChars: number;
  tools: ToolSize[];
  toolsChars: number;
  messagesChars: number;
  messageCount: number;
  groups: MsgGroup[];
};

let lastSnapshot: Snapshot | null = null;

/** Системный текст из payload: anthropic (payload.system) или openai-style (messages[0]). */
function extractSystemText(payload: any): string {
  if (typeof payload?.system === "string") return payload.system;
  if (Array.isArray(payload?.system)) {
    return payload.system
      .map((b: any) => (typeof b === "string" ? b : (b?.text ?? "")))
      .join("\n");
  }
  const first = payload?.messages?.[0];
  if (first?.role === "system" || first?.role === "developer") {
    const c = first.content;
    if (typeof c === "string") return c;
    if (Array.isArray(c)) return c.map((b: any) => b?.text ?? "").join("\n");
  }
  return "";
}

function charsOf(content: unknown): number {
  if (typeof content === "string") return content.length;
  if (Array.isArray(content)) {
    let n = 0;
    for (const b of content) {
      if (typeof b === "string") n += b.length;
      else if (b?.type === "text") n += (b.text ?? "").length;
      else n += 50; // image/tool_use/etc — грубая фиксированная оценка
    }
    return n;
  }
  return content == null ? 0 : JSON.stringify(content).length;
}

function captureSnapshot(payload: any): Snapshot {
  const systemText = extractSystemText(payload);
  const tools: ToolSize[] = [];
  let toolsChars = 0;
  if (Array.isArray(payload?.tools)) {
    for (const t of payload.tools) {
      const chars = JSON.stringify(t ?? {}).length;
      toolsChars += chars;
      tools.push({ name: t?.name ?? t?.function?.name ?? "?", chars });
    }
  }
  let messagesChars = 0;
  const msgs = Array.isArray(payload?.messages) ? payload.messages : [];
  const groups = new Map<string, MsgGroup>();
  const bump = (key: string, label: string, chars: number) => {
    const g = groups.get(key);
    if (g) { g.chars += chars; g.count += 1; }
    else groups.set(key, { key, label, chars, count: 1 });
  };
  // id toolCall → имя инструмента, чтобы подписать tool-results
  const callNames = new Map<string, string>();
  for (const m of msgs) {
    if (m?.role === "system" || m?.role === "developer") continue; // системный уже посчитан
    messagesChars += charsOf(m?.content) + 8; // обвязка роли/структуры
    const role = m?.role ?? "?";
    if (role === "assistant") {
      // openai-style: tool_calls отдельным массивом
      if (Array.isArray(m?.tool_calls)) {
        for (const tc of m.tool_calls) {
          const name = tc?.function?.name ?? tc?.name ?? "?";
          if (tc?.id) callNames.set(tc.id, name);
          bump(`call:${name}`, `вызов ${name}`, (tc?.function?.arguments ?? "").length);
        }
      }
      const c = m?.content;
      if (Array.isArray(c)) {
        for (const b of c) {
          if (b?.type === "toolCall" || b?.type === "tool_use") {
            const name = b?.name ?? b?.toolName ?? "?";
            if (b?.id) callNames.set(b.id, name);
            bump(`call:${name}`, `вызов ${name}`, charsOf(b?.arguments ?? b?.input ?? ""));
          } else if (b?.type === "thinking" || b?.type === "reasoning") {
            bump("thinking", "thinking", charsOf(b?.thinking ?? b?.text ?? ""));
          } else {
            bump("assistant-text", "текст ассистента", charsOf(b?.text ?? ""));
          }
        }
      } else bump("assistant-text", "текст ассистента", charsOf(c));
    } else if (role === "tool" || role === "toolResult") {
      const name = callNames.get(m?.tool_call_id ?? m?.toolUseId ?? "") ?? "?";
      bump(`result:${name}`, `результат ${name}`, charsOf(m?.content));
    } else if (role === "user") {
      bump("user", "сообщения юзера", charsOf(m?.content));
    } else {
      bump(`role:${role}`, `role:${role}`, charsOf(m?.content));
    }
  }
  return {
    time: Date.now(),
    systemChars: systemText.length,
    tools: tools.sort((a, b) => b.chars - a.chars),
    toolsChars,
    messagesChars,
    messageCount: msgs.length,
    groups: [...groups.values()].sort((a, b) => b.chars - a.chars),
  };
}

// ============================================================
// Отчёты
// ============================================================

function buildUsageReport(ctx: ExtensionCommandContext): string {
  const lines: string[] = ["## Context usage", ""];
  const snap = lastSnapshot;

  if (!snap) {
    lines.push("_Снимок ещё не сделан — попроси модель сделать любой запрос и повтори._", "");
  }

  if (snap) {
    const total = snap.systemChars + snap.toolsChars + snap.messagesChars;
    lines.push(`**Всего в запросе:** ${fmt(total)} (${snap.messageCount} сообщений)`, "");
    lines.push("| Компонент | Размер | Доля |", "|---|---|---|");
    lines.push(`| Системный промпт | ${fmt(snap.systemChars)} | ${pct(snap.systemChars, total)} |`);
    lines.push(`| Tool definitions (${snap.tools.length}) | ${fmt(snap.toolsChars)} | ${pct(snap.toolsChars, total)} |`);
    lines.push(`| История сообщений | ${fmt(snap.messagesChars)} | ${pct(snap.messagesChars, total)} |`);
    lines.push("");
    lines.push(`### Из чего состоит история`, "");
    lines.push("| Источник | Размер | Доля истории | Кол-во |", "|---|---|---|---|");
    for (const g of snap.groups.slice(0, 15)) {
      lines.push(`| ${g.label} | ${fmt(g.chars)} | ${pct(g.chars, snap.messagesChars)} | ${g.count} |`);
    }
    if (snap.groups.length > 15) lines.push(`| _...ещё ${snap.groups.length - 15} групп_ | | | |`);
    lines.push("");
    lines.push(`_Снимок от ${new Date(snap.time).toLocaleTimeString()} · токены оценены как chars/4 (для кириллицы занижает)._`);
  }
  return lines.join("\n");
}

function buildInjectionsReport(ctx: ExtensionCommandContext): string {
  const lines: string[] = ["## Context injections", ""];

  // 1. Базовые компоненты из systemPromptOptions (то, что просит сам pi)
  const opts = ctx.getSystemPromptOptions();
  const rows: Array<[string, number, string]> = [];
  const add = (label: string, chars: number, note = "") => {
    if (chars > 0) rows.push([label, chars, note]);
  };

  if (opts.customPrompt) add("customPrompt", opts.customPrompt.length, "заменяет дефолт");
  if (opts.selectedTools?.length) add("selectedTools", opts.selectedTools.join(",").length, opts.selectedTools.join(", "));
  if (opts.toolSnippets) {
    const s = Object.values(opts.toolSnippets).join("\n").length;
    add("toolSnippets", s, `${Object.keys(opts.toolSnippets).length} шт.`);
  }
  if (opts.promptGuidelines?.length) {
    add("promptGuidelines", opts.promptGuidelines.join("\n").length, `${opts.promptGuidelines.length} bullet-ов`);
  }
  if (opts.appendSystemPrompt) add("appendSystemPrompt", opts.appendSystemPrompt.length, "текст в хвост");
  if (opts.contextFiles?.length) {
    for (const f of opts.contextFiles) add(`context: ${f.path}`, (f.content ?? "").length);
  }
  if (opts.skills?.length) {
    for (const s of opts.skills) {
      const body = JSON.stringify(s).length;
      add(`skill: ${(s as any).name ?? "?"}`, body);
    }
  }

  const baseTotal = rows.reduce((n, r) => n + r[1], 0);
  lines.push("### Базовые компоненты (getSystemPromptOptions)", "");
  lines.push("| Источник | Размер | Note |", "|---|---|---|");
  for (const [label, chars, note] of rows.sort((a, b) => b[1] - a[1])) {
    lines.push(`| ${label} | ${fmt(chars)} | ${note} |`);
  }
  lines.push(`| **Итого база** | **${fmt(baseTotal)}** | |`, "");

  // 2. Дельта: финальный системный промпт минус база = что дописали расширения
  if (lastSnapshot) {
    const delta = lastSnapshot.systemChars - baseTotal;
    lines.push("### Итоговый промпт vs база", "");
    lines.push(`- Финальный system в payload: **${fmt(lastSnapshot.systemChars)}**`);
    lines.push(`- База из options: **${fmt(baseTotal)}**`);
    lines.push(
      delta > 0
        ? `- **Δ ${fmt(delta)}** — дописано хуками before_agent_start / встроенной сборкой (tools-блок, дефолтные guidelines pi)`
        : "- Дельты нет (или промпт собирается иначе)",
      "",
    );
  }

  // 3. Tools из payload — кто самый жирный
  if (lastSnapshot && lastSnapshot.tools.length) {
    lines.push(`### Tool definitions — топ по размеру (всего ${fmt(lastSnapshot.toolsChars)})`, "");
    lines.push("| Tool | Размер |", "|---|---|");
    for (const t of lastSnapshot.tools.slice(0, 20)) {
      lines.push(`| ${t.name} | ${fmt(t.chars)} |`);
    }
    if (lastSnapshot.tools.length > 20) lines.push(`| _...ещё ${lastSnapshot.tools.length - 20}_ | |`);
  }

  lines.push("", "_Оценка chars/4. Только чтение — расширение ничего не инжектит._");
  return lines.join("\n");
}

// ============================================================
// UI: скроллящийся markdown-оверлей
// ============================================================

async function showReport(markdown: string, ctx: ExtensionCommandContext): Promise<void> {
  if (!ctx.hasUI || ctx.mode !== "tui") {
    // Не-TUI (print/rpc): просто в консоль
    console.log(markdown);
    return;
  }

  await ctx.ui.custom((_tui, theme, _kb, done) => {
    const container = new Container();
    const border = new DynamicBorder((s: string) => theme.fg("accent", s));
    const mdTheme = getMarkdownTheme();
    const allLines = markdown.split("\n");

    let scroll = 0;
    let header: Text | null = null;
    let body: Markdown | null = null;
    let footer: Text | null = null;

    const rebuild = () => {
      container.clear();
      container.addChild(border);
      // Окно строк: терминальная высота минус обвязка
      const rows = (process.stdout.rows ?? 30) - 6;
      const window = allLines.slice(scroll, scroll + rows);
      body = new Markdown(window.join("\n"), 1, 1, mdTheme);
      container.addChild(body);
      const pos = scroll > 0 ? ` [${scroll + 1}-${Math.min(scroll + rows, allLines.length)}/${allLines.length}] ↑↓ PgUp/PgDn, Enter/Esc закрыть` : " Enter/Esc закрыть";
      footer = new Text(theme.fg("dim", pos), 1, 0);
      container.addChild(footer);
      container.addChild(border);
    };

    rebuild();

    return {
      render: (width: number) => container.render(width),
      invalidate: () => container.invalidate(),
      handleInput: (data: string) => {
        if (matchesKey(data, "escape") || matchesKey(data, "enter")) {
          done(undefined);
          return;
        }
        const maxScroll = Math.max(0, allLines.length - 1);
        if (matchesKey(data, "down") || data === "j") scroll = Math.min(maxScroll, scroll + 1);
        else if (matchesKey(data, "up") || data === "k") scroll = Math.max(0, scroll - 1);
        else if (matchesKey(data, "pageDown") || matchesKey(data, "space")) scroll = Math.min(maxScroll, scroll + 15);
        else if (matchesKey(data, "pageUp")) scroll = Math.max(0, scroll - 15);
        else if (data === "g") scroll = 0;
        else if (data === "G") scroll = maxScroll;
        else return;
        rebuild();
      },
    };
  });
}

// ============================================================
// Точка входа
// ============================================================

export default function (pi: ExtensionAPI) {
  // Read-only: только фиксируем, что ушло в провайдер. Payload не трогаем.
  pi.on("before_provider_request", (event) => {
    try {
      lastSnapshot = captureSnapshot(event.payload);
    } catch {
      // снятие не удалось — запрос идёт как есть
    }
  });

  pi.registerCommand("context", {
    description: "usage|injections — что занимает контекст (read-only)",
    getArgumentCompletions: (prefix) => {
      const opts = ["usage", "injections"].filter((o) => o.startsWith(prefix.trim().toLowerCase()));
      return opts.length ? opts.map((v) => ({ value: v, label: v })) : null;
    },
    handler: async (args, ctx) => {
      const arg = args.trim().toLowerCase();
      if (arg === "usage") {
        await showReport(buildUsageReport(ctx), ctx);
      } else if (arg === "injections") {
        await showReport(buildInjectionsReport(ctx), ctx);
      } else if (arg === "" || arg === "all") {
        await showReport([buildUsageReport(ctx), buildInjectionsReport(ctx)].join("\n\n"), ctx);
      } else {
        ctx.ui.notify("/context usage | /context injections", "warning");
      }
    },
  });

  // ============================================================
  // /trim — лёгкая компакция с пресетом под длинные сессии
  // ============================================================
  const TRIM_INSTRUCTIONS = [
    "Фокус: освободить контекст с минимумом потерь.",
    "1. Старые результаты инструментов (bash/grep/find/read) сжимай в одну строку: что искали и главный вывод. Полные выводы уже лежат в памяти pi — ссылайся на них.",
    "2. Безвозвратно сохраняй: цель задачи, принятые решения, пути файлов, текущее состояние работы, незавершённые шаги.",
    "3. Не суммаризируй свежие ходы и последние обмены.",
  ].join(" ");

  pi.registerCommand("trim", {
    description: "compact с фокусом на сжатии старых tool-выводов (опц. свои инструкции)",
    handler: async (args, ctx) => {
      const before = ctx.getContextUsage();
      // Защита от падения ядра: compact кидает "Nothing to compact (session too small)"
      // и "Already compacted", когда сжимать нечего. Проверяем заранее.
      if (!before) {
        ctx.ui.notify(
          "✂️ trim: размер контекста неизвестен (сразу после компакции?) — компактить нечего",
          "warning",
        );
        return;
      }
      const TRIM_MIN_TOKENS = 20_000;
      if ((before.tokens ?? 0) < TRIM_MIN_TOKENS) {
        ctx.ui.notify(
          `✂️ trim: контекст ещё маленький (${before.tokens ?? 0} < ${TRIM_MIN_TOKENS} токенов) — компактить нечего`,
          "warning",
        );
        return;
      }
      ctx.ui.notify("✂️ trim: компакция запущена...", "info");
      ctx.compact({
        customInstructions: args.trim() || TRIM_INSTRUCTIONS,
        onComplete: (result) => {
          const after = ctx.getContextUsage();
          const msg = after && before
            ? `✂️ trim готов: ${before.tokens ?? "?"} → ${after.tokens ?? "?"} токенов`
            : "✂️ trim готов";
          ctx.ui.notify(msg, "info");
        },
        onError: (error) => ctx.ui.notify(`trim упал: ${error.message}`, "error"),
      });
    },
  });
}