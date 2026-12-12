/* bing.ts — Bing search fallback (без API ключей) для igorpi-minimal-web */
import { parseHTML } from "linkedom";

const BING_UA =
	"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export interface BingSearchResult {
	title: string;
	url: string;
	snippet: string;
}

/**
 * Bing отдаёт ссылки-редиректы вида
 * https://www.bing.com/ck/a?...&u=a1<base64url(url)>
 * Раскодируем их обратно в реальные URL.
 */
function decodeBingRedirect(href: string): string {
	try {
		const u = new URL(href, "https://www.bing.com");
		const raw = u.searchParams.get("u") ?? "";
		if (!raw.startsWith("a1")) return href;
		let b64 = raw.slice(2).replace(/-/g, "+").replace(/_/g, "/");
		while (b64.length % 4 !== 0) b64 += "=";
		return Buffer.from(b64, "base64").toString("utf-8");
	} catch {
		return href;
	}
}

function createTimeoutSignal(outer: AbortSignal | undefined, timeoutMs: number): { signal: AbortSignal; cleanup: () => void } {
	const controller = new AbortController();
	const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
	const onAbort = () => controller.abort();
	if (outer) {
		if (outer.aborted) controller.abort();
		else outer.addEventListener("abort", onAbort, { once: true });
	}
	return {
		signal: controller.signal,
		cleanup: () => {
			clearTimeout(timeoutId);
			if (outer) outer.removeEventListener("abort", onAbort);
		},
	};
}

export async function bingSearch(
	query: string,
	options: { numResults?: number; signal?: AbortSignal } = {},
): Promise<{ results: BingSearchResult[] }> {
	const numResults = Math.min(Math.max(options.numResults ?? 5, 1), 20);
	const url =
		`https://www.bing.com/search?q=${encodeURIComponent(query)}&count=${numResults + 5}&setlang=ru&mkt=ru-RU`;

	const { signal, cleanup } = createTimeoutSignal(options.signal, 20000);
	let html: string;
	try {
		const res = await fetch(url, {
			headers: {
				"User-Agent": BING_UA,
				"Accept-Language": "ru-RU,ru;q=0.9,en;q=0.8",
				Accept: "text/html,application/xhtml+xml",
			},
			signal,
		});
		if (!res.ok) {
			throw new Error(`Bing error ${res.status}`);
		}
		html = await res.text();
	} finally {
		cleanup();
	}

	// Если выдача пустая и есть признаки капчи — сообщаем явно
	if (!html.includes("b_algo") && /captcha|prove you|are you a human|b_no/i.test(html)) {
		throw new Error("Bing returned a captcha/block page");
	}

	const { document } = parseHTML(html);
	const results: BingSearchResult[] = [];
	const seen = new Set<string>();

	for (const algo of document.querySelectorAll("li.b_algo")) {
		const a = algo.querySelector("h2 a");
		if (!a) continue;
		const href = a.getAttribute("href");
		if (!href) continue;

		const decoded = decodeBingRedirect(href);
		if (!/^https?:\/\//i.test(decoded) || seen.has(decoded)) continue;

		const title = (a.textContent ?? "").replace(/\s+/g, " ").trim();
		const snipEl =
			algo.querySelector("p.b_line2") ??
			algo.querySelector("p.b_line3") ??
			algo.querySelector("p.b_lineclamp2") ??
			algo.querySelector("p.b_lineclamp3") ??
			algo.querySelector("p.b_lineclamp4") ??
			algo.querySelector("div.b_caption p");
		const snippet = (snipEl?.textContent ?? "").replace(/\s+/g, " ").trim();

		seen.add(decoded);
		results.push({ title, url: decoded, snippet });
		if (results.length >= numResults) break;
	}

	return { results };
}