/**
 * ctx-read.ts — Инструмент read с сохранением контекста.
 * 
 * Phase 14: File-based Deduplication
 * - При чтении того же файла — обновляет существующую запись (не создаёт новую)
 * - Предотвращает рост БД при многократном чтении/переписывании файлов
 * - Вычисляет приоритет для сортировки в ctx_search
 */

import { readFile, stat } from "node:fs/promises";
import { MemoryDatabase, priorityEmoji } from "../../igorpi-memory/index.js";
import { generateSummary } from "../utils/summary.js";
import { logger } from "../utils/logger.js";
import { prepareImage } from "../utils/image-support.js";

/**
 * Пытается прочитать путь как изображение и вернуть контент-блоки для модели:
 * [{ type: "text", ... }, { type: "image", data, mimeType }].
 *
 * Возвращает null, если файл не изображение (вызывающий код идёт текстовым путём).
 * Если модель не поддерживает image-вход, добавляется пометка (как в стандартном read pi).
 */
export async function readImageAsContent(path: string, model?: any): Promise<any[] | null> {
  let prepared;
  try {
    prepared = await prepareImage(path);
  } catch (err) {
    logger.error(`Image preparation failed: ${err}`);
    return null; // не падаем — текстовый путь отработает/сообщит об ошибке
  }
  if (!prepared) return null;

  if ("error" in prepared) {
    logger.info(`Image not sendable: ${prepared.error}`);
    return [{ type: "text", text: `Read image file\n${prepared.error}` }];
  }

  let textNote = `Read image file [${prepared.mimeType}]`;
  if (prepared.hints.length > 0) {
    textNote += `\n${prepared.hints.join("\n")}`;
  }
  const modelSupportsImage = model?.input?.includes?.("image");
  if (model && !modelSupportsImage) {
    textNote += `\n[Current model does not support images. The image will be omitted from this request.]`;
  }
  logger.info(`Read image file: ${path} (${prepared.mimeType}, base64 ${prepared.data.length} chars)`);
  return [
    { type: "text", text: textNote },
    { type: "image", data: prepared.data, mimeType: prepared.mimeType },
  ];
}

const LARGE_OUTPUT_THRESHOLD = 5000;

export interface CtxReadArgs {
  path: string;
  offset?: number;
  limit?: number;
}

export async function executeCtxRead(
  args: CtxReadArgs,
  db: MemoryDatabase
): Promise<string> {
  const { path, offset = 0, limit } = args;
  
  logger.info(`Reading file: ${path} (offset: ${offset}, limit: ${limit || 'all'})`);
  
  try {
    const stats = await stat(path);
    if (!stats.isFile()) {
      throw new Error(`Path is not a file: ${path}`);
    }
    
    const fullContent = await readFile(path, "utf-8");
    const allLines = fullContent.split("\n");
    
    const startLine = Math.max(0, offset);
    const endLine = limit ? Math.min(allLines.length, startLine + limit) : allLines.length;
    const selectedLines = allLines.slice(startLine, endLine);
    const content = selectedLines.join("\n");
    
    if (content.length < LARGE_OUTPUT_THRESHOLD) {
      logger.info(`Small file (${content.length} chars), returning as is`);
      return content;
    }
    
    logger.info(`Large file (${content.length} chars), saving to DB`);
    
    try {
      // Генерируем summary и сохраняем в БД
      const summary = generateSummary("read", content, { path });
      const result = db.saveToolOutput({
        toolName: "read",
        args: JSON.stringify({ path, offset, limit }),
        output: content,
        summary,
        filePath: path,
      });
      
      const emoji = priorityEmoji(result.priority);
      
      if (result.isNew) {
        // Новый вывод — сохраняем
        logger.info(`New file saved to DB with ID: ${result.id}, priority: ${result.priority}`);
        return (
          `${result.summary}\n\n` +
          `${emoji} Полное содержимое файла сохранено (ID: ${result.id}, priority: ${result.priority}). ` +
          `Используй ctx_search "id:${result.id}" для получения полного вывода.`
        );
      } else {
        // Дубликат — используем существующий
        logger.info(`File already in DB (ID: ${result.id}), reusing — content updated in-place`);
        return (
          `${result.summary}\n\n` +
          `♻️ Файл уже сохранён (ID: ${result.id}, priority: ${result.priority}). ` +
          `Используй ctx_search "id:${result.id}" для получения полного вывода.`
        );
      }
    } catch (err) {
      logger.error(`Failed to save to DB: ${err}`);
      return content.slice(0, LARGE_OUTPUT_THRESHOLD) + "\n\n[Файл обрезан из-за ошибки сохранения]";
    }
  } catch (err) {
    logger.error(`Failed to read file: ${err}`);
    throw new Error(`Failed to read file: ${err instanceof Error ? err.message : String(err)}`);
  }
}