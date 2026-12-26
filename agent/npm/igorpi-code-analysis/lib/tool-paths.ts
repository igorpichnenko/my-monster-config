/**
 * tool-paths.ts — Портативный поиск внешних инструментов
 *
 * v1.0: Заменяет захардкоженные пути (/home/<user>/.nvm/..., /usr/bin/...).
 * Работает на любой Linux-системе (WSL, SteamOS, дистрибутивы) без правок кода.
 *
 * Порядок поиска:
 * 1. Каталог node-исполняемого файла (nvm/homebrew/tarball — там же стоят
 *    глобальные npm-пакеты: pyright, typescript-language-server, biome...)
 * 2. Дополнительные кандидаты (project-local node_modules/.bin, GOPATH/bin, ~/go/bin)
 * 3. ~/.local/bin (pipx, cargo, ручные установки — ruff и т.п.)
 * 4. Каталог $PATH
 * 5. Стандартные системные каталоги
 */

import { accessSync, constants } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

function isExecutable(path: string): boolean {
	if (!path) return false;
	try {
		accessSync(path, constants.X_OK);
		return true;
	} catch {
		return false;
	}
}

/**
 * Находит исполняемый файл по имени. Возвращает полный путь или null.
 * @param name     имя инструмента (например "pyright-langserver")
 * @param extraDirs дополнительные кандидаты-пути с приоритетом
 *                 (полные пути или каталоги; например GOPATH/bin/gopls)
 */
export function findTool(
	name: string,
	extraDirs: string[] = [],
): string | null {
	const candidates: string[] = [
		// 1. каталог node — здесь лежат глобальные npm-бинарики при любом менеджере
		join(dirname(process.execPath), name),
		// 2. дополнительные кандидаты
		...extraDirs,
		// 3. ~/.local/bin
		join(homedir(), ".local", "bin", name),
	];

	// 4. $PATH
	for (const dir of (process.env.PATH || "").split(":")) {
		if (dir) candidates.push(join(dir, name));
	}

	// 5. стандартные системные каталоги
	candidates.push(
		join("/usr/bin", name),
		join("/usr/local/bin", name),
		join("/usr/sbin", name),
		join("/usr/local/sbin", name),
		join("/bin", name),
		join("/sbin", name),
	);

	for (const path of candidates) {
		if (isExecutable(path)) return path;
	}
	return null;
}
