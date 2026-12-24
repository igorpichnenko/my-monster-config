/**
 * tool-spawn.ts — Инструмент spawn_agent: основной агент может делегировать
 * задачу субагенту и получить результат (ожидание завершения).
 * 
 * v18: Вариант B — нативный tool вместо ручного /agent-bg.
 * Описание минимальное (~100 токенов) ради экономии системного промпта.
 * Результат: сжатая версия в контекст, полный — в БД (ctx_search "id:<uuid>").
 */

import { defineTool } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { Type } from "@sinclair/typebox";
import type { AgentManager } from "./agent-manager.js";
import { quickCompress } from "../igorpi-memory/index.js";

export function registerSpawnTool(
	pi: any,
	manager: AgentManager,
): void {
	pi.registerTool(defineTool({
		name: "spawn_agent",
		label: "Spawn Subagent",
		description: "Delegate a task to a subagent and wait for its result. Use for review/analysis of large code so the main context stays clean. Full result saved in memory: ctx_search \"id:<id>\".",
		promptSnippet: "Delegate task to subagent, get result",
		parameters: Type.Object({
			prompt: Type.String({ description: "Task for the subagent" }),
			agent: Type.Optional(Type.String({ description: "Agent type (default: general-purpose)" })),
			max_turns: Type.Optional(Type.Number({ description: "Max turns for the subagent" })),
		}),

		renderCall(args: any, theme: any) {
			return new Text(
				"▸ " + theme.fg("toolTitle", theme.bold("spawn_agent")) +
				" " + theme.fg("dim", String(args.prompt ?? "").slice(0, 120)),
				0, 0
			);
		},

		renderResult(result: any, opts: any, theme: any) {
			const text = result?.content?.[0]?.text ?? "";
			if (opts?.isPartial) {
				return new Text(theme.fg("accent", "⠙") + " subagent working…", 0, 0);
			}
			return new Text(theme.fg("success", "✓ done") + theme.fg("dim", " — " + text.split("\n")[0].slice(0, 80)), 0, 0);
		},

		execute: async (_toolCallId: string, params: any, signal: AbortSignal | undefined, _onUpdate: any, ctx: any) => {
			const agentType = params.agent || "general-purpose";
			try {
				const { id, record } = await manager.spawnAndWait(
					pi,
					ctx,
					agentType,
					params.prompt,
					{
						description: String(params.prompt).slice(0, 30),
						noInject: true, // результат вернётся через tool result, не через sendMessage
						maxTurns: params.max_turns,
						signal,
					},
				);
				if (record.status !== "completed" || !record.result) {
					return {
						content: [{ type: "text", text: `Subagent ${id} finished with status: ${record.status}${record.error ? `: ${record.error}` : ""}` }],
						details: { id, status: record.status },
					};
				}
				const display = quickCompress(record.result);
				const note = display !== record.result
					? `\n\n[Полный результат: ctx_search "id:${id}"]`
					: "";
				return {
					content: [{ type: "text", text: `[Subagent ${agentType} ${id} completed]\n\n${display}${note}` }],
					details: { id, status: record.status },
				};
			} catch (err) {
				return {
					content: [{ type: "text", text: `spawn_agent error: ${err instanceof Error ? err.message : String(err)}` }],
					details: { id: "", status: "error" as const },
				};
			}
		},
	}));
}