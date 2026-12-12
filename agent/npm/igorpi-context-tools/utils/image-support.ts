/**
 * image-support.ts — детекция изображений и подготовка контент-блоков для read.
 *
 * Тип определяется по magic bytes (не по расширению — файлы вида
 * "ad1@2x.png.tmp" и т.п. тоже корректно опознаются). Если файл — изображение,
 * оно ресайзится через публичный API pi (resizeImage: максимум 2000x2000,
 * 4.5 MB base64) и возвращается как контент-блок { type: "image", data, mimeType }.
 *
 * Поддерживаются форматы, которые pi принимает инлайн: png, jpeg, gif, webp.
 * Прочие бинарные файлы (bmp, svg, pdf, ...) возвращают null — вызывающий код
 * обрабатывает их как раньше (текстовый путь).
 */

import { open, readFile } from "node:fs/promises";
import { resizeImage, formatDimensionNote } from "@earendil-works/pi-coding-agent";

const SNIFF_BYTES = 32;
const MAX_BASE64_BYTES = 4.5 * 1024 * 1024;

/**
 * Определяет MIME-тип изображения по первым байтам буфера.
 * Возвращает null, если это не поддерживаемое изображение.
 */
export function detectImageMimeType(buffer: Buffer): string | null {
  // JPEG: FF D8 FF
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  // PNG: 8-byte signature + "IHDR" на смещении 12
  const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (
    buffer.length >= 16 &&
    pngSig.every((b, i) => buffer[i] === b) &&
    buffer.subarray(12, 16).toString("ascii") === "IHDR"
  ) {
    return "image/png";
  }
  // GIF: "GIF" в начале
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString("ascii") === "GIF") {
    return "image/gif";
  }
  // WEBP: "RIFF"...."WEBP"
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

/**
 * Читает первые байты файла и определяет MIME-тип изображения.
 * null — файл не является поддерживаемым изображением (или не читается).
 */
export async function detectImageMimeTypeFromFile(filePath: string): Promise<string | null> {
  let handle;
  try {
    handle = await open(filePath, "r");
  } catch {
    return null;
  }
  try {
    const buffer = Buffer.alloc(SNIFF_BYTES);
    const { bytesRead } = await handle.read(buffer, 0, SNIFF_BYTES, 0);
    return detectImageMimeType(buffer.subarray(0, bytesRead));
  } catch {
    return null;
  } finally {
    await handle.close().catch(() => {});
  }
}

export interface PreparedImage {
  /** base64-кодированные байты изображения */
  data: string;
  /** итоговый MIME-тип (может отличаться от исходного после ресайза) */
  mimeType: string;
  /** подсказки для модели (размеры, конвертация) */
  hints: string[];
}

/**
 * Готовит изображение к отправке модели: детекция + ресайз при необходимости.
 *
 * Возвращает:
 * - null — файл не изображение (вызывающий код идёт текстовым путём)
 * - { error } — изображение, но не удалось подготовить (слишком большое и ресайз не помог)
 * - PreparedImage — готовый контент
 */
export async function prepareImage(filePath: string): Promise<PreparedImage | { error: string } | null> {
  const mimeType = await detectImageMimeTypeFromFile(filePath);
  if (!mimeType) return null;

  let bytes: Buffer;
  try {
    bytes = await readFile(filePath);
  } catch (err) {
    return { error: `[Image file could not be read: ${err instanceof Error ? err.message : String(err)}]` };
  }

  // Пробуем ресайз через публичный API pi (worker + Photon, фолбэк in-process).
  try {
    const resized = await resizeImage(bytes, mimeType);
    if (resized) {
      const hints: string[] = [];
      const dimensionNote = formatDimensionNote(resized);
      if (dimensionNote) hints.push(dimensionNote);
      return { data: resized.data, mimeType: resized.mimeType, hints };
    }
    // resizeImage вернул null — не удалось уложиться в лимиты
    return { error: "[Image omitted: could not be resized below the inline image size limit.]" };
  } catch {
    // Ресайз недоступен — отправляем как есть, если помещаемся в лимит
    const data = bytes.toString("base64");
    if (data.length > MAX_BASE64_BYTES) {
      return { error: "[Image omitted: too large to send inline (image resize unavailable).]" };
    }
    return { data, mimeType, hints: [] };
  }
}