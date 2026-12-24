/**
 * typescript-language-server.ts — Клиент для TypeScript Language Server
 * 
 * v14.4: Исправлен languageId для .tsx файлов (typescriptreact)
 */

import { spawn, type ChildProcess } from "node:child_process";
import { log } from "../lib/logger.js";
import { findTool } from "../lib/tool-paths.js";

export interface Diagnostic {
  filePath: string;
  line: number;
  column: number;
  endLine?: number;
  endColumn?: number;
  severity: 'error' | 'warning' | 'info' | 'hint';
  source: string;
  ruleId?: string;
  message: string;
  suggestion?: string;
}

/** Определяет languageId по расширению файла */
function getLanguageId(filePath: string): string {
  if (filePath.endsWith('.tsx')) return 'typescriptreact';
  if (filePath.endsWith('.jsx')) return 'javascriptreact';
  if (filePath.endsWith('.js') || filePath.endsWith('.mjs')) return 'javascript';
  return 'typescript';
}

export class TypeScriptLanguageServer {
  private process: ChildProcess | null = null;
  private requestId = 0;
  private pendingRequests = new Map<number, { resolve: Function; reject: Function }>();
  private diagnosticsCallbacks = new Map<string, (diagnostics: Diagnostic[]) => void>();
  private projectPath: string;
  private initialized = false;
  private buffer = "";
  private lspPath: string;

  constructor(projectPath: string) {
    this.projectPath = projectPath;
    this.lspPath = this.findLspServer();
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;

    if (!this.lspPath) {
      throw new Error('TypeScript Language Server not found. Install: npm install -g typescript-language-server');
    }

    log(`🚀 Starting LSP server: ${this.lspPath}`);
    log(`📁 Project path: ${this.projectPath}`);

    this.process = spawn(this.lspPath, ["--stdio"], {
      cwd: this.projectPath,
      stdio: ["pipe", "pipe", "pipe"],
    });

    this.process.stdout?.on("data", (data: Buffer) => {
      this.handleData(data.toString());
    });

    this.process.stderr?.on("data", (data: Buffer) => {
      const text = data.toString().trim();
      if (text) log(`⚠️ LSP stderr: ${text.slice(0, 200)}`);
    });

    this.process.on("exit", (code) => {
      log(`🔚 LSP server exited with code ${code}`);
      this.initialized = false;
    });

    log(`📤 Sending initialize request...`);
    await this.sendRequest("initialize", {
      processId: process.pid,
      rootPath: this.projectPath,
      rootUri: `file://${this.projectPath}`,
      capabilities: {
        textDocument: {
          publishDiagnostics: { relatedInformation: true },
        },
      },
    });

    log(`✅ Initialize response received`);
    log(`📤 Sending initialized notification...`);
    this.sendNotification("initialized", {});
    this.initialized = true;
    log(`✅ TypeScript LSP initialized for ${this.projectPath}`);
  }

  async didChange(filePath: string, content: string): Promise<void> {
    if (!this.initialized) return;
    log(`📤 Sending didChange for ${filePath}`);
    this.sendNotification("textDocument/didChange", {
      textDocument: { uri: `file://${filePath}`, version: Date.now() },
      contentChanges: [{ text: content }],
    });
    log(`✅ didChange sent for ${filePath}`);
  }

  async didOpen(filePath: string, content: string): Promise<void> {
    if (!this.initialized) return;

    // v14.4: Определяем languageId по расширению файла
    const languageId = getLanguageId(filePath);
    log(`📤 Sending didOpen for ${filePath} (languageId: ${languageId})`);

    this.sendNotification("textDocument/didOpen", {
      textDocument: {
        uri: `file://${filePath}`,
        languageId,
        version: 1,
        text: content,
      },
    });
    log(`✅ didOpen sent for ${filePath}`);
  }

  async getDiagnostics(filePath: string, timeoutMs: number = 180000): Promise<Diagnostic[]> {
    if (!this.initialized) return [];

    log(`🔍 getDiagnostics called for ${filePath} (timeout: ${timeoutMs}ms)`);
    log(`   Registered callbacks: ${Array.from(this.diagnosticsCallbacks.keys()).join(', ') || 'none'}`);

    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        log(`⏰ TIMEOUT: No diagnostics received for ${filePath} after ${timeoutMs}ms`);
        this.diagnosticsCallbacks.delete(filePath);
        resolve([]);
      }, timeoutMs);

      this.diagnosticsCallbacks.set(filePath, (diagnostics) => {
        clearTimeout(timeout);
        this.diagnosticsCallbacks.delete(filePath);
        log(`✅ Callback fired for ${filePath}: ${diagnostics.length} diagnostics`);
        resolve(diagnostics);
      });

      log(`   Callback registered for ${filePath}`);
    });
  }

  async shutdown(): Promise<void> {
    if (!this.process) return;
    log(`🛑 Shutting down LSP server...`);
    try {
      await this.sendRequest("shutdown", {});
      this.sendNotification("exit", {});
    } catch {}
    this.process.kill();
    this.process = null;
    this.initialized = false;
    log(`✅ LSP server shutdown complete`);
  }

  private findLspServer(): string {
    // v1.1: портативный поиск — каталог node, $PATH, системные каталоги
    // (старый fallback через require не работал в ESM — require не определён)
    return findTool("typescript-language-server") ?? "";
  }

  private sendRequest(method: string, params: any): Promise<any> {
    return new Promise((resolve, reject) => {
      const id = ++this.requestId;
      this.pendingRequests.set(id, { resolve, reject });
      const message = { jsonrpc: "2.0", id, method, params };
      this.sendLspMessage(message);
      setTimeout(() => {
        if (this.pendingRequests.has(id)) {
          this.pendingRequests.delete(id);
          reject(new Error(`Request ${method} timed out`));
        }
      }, 10000);
    });
  }

  private sendNotification(method: string, params: any): void {
    this.sendLspMessage({ jsonrpc: "2.0", method, params });
  }

  private sendLspMessage(obj: any): void {
    const content = JSON.stringify(obj);
    const message = `Content-Length: ${Buffer.byteLength(content)}\r\n\r\n${content}`;
    this.process?.stdin?.write(message);
  }

  private handleData(data: string): void {
    this.buffer += data;
    while (true) {
      const headerEnd = this.buffer.indexOf("\r\n\r\n");
      if (headerEnd === -1) break;
      const header = this.buffer.slice(0, headerEnd);
      const match = header.match(/Content-Length: (\d+)/i);
      if (!match) { this.buffer = this.buffer.slice(headerEnd + 4); continue; }
      const contentLength = parseInt(match[1]);
      const contentStart = headerEnd + 4;
      if (this.buffer.length < contentStart + contentLength) break;
      const content = this.buffer.slice(contentStart, contentStart + contentLength);
      this.buffer = this.buffer.slice(contentStart + contentLength);
      try {
        this.handleMessage(JSON.parse(content));
      } catch (err) {
        log(`❌ Failed to parse LSP message: ${err}`);
      }
    }
  }

  private handleMessage(response: any): void {
    log(`📨 LSP message: ${response.method || 'response (id:' + response.id + ')'}`);

    if (response.id !== undefined && this.pendingRequests.has(response.id)) {
      const { resolve, reject } = this.pendingRequests.get(response.id)!;
      this.pendingRequests.delete(response.id);
      if (response.error) {
        log(`❌ LSP error response: ${response.error.message}`);
        reject(new Error(response.error.message || "LSP error"));
      } else {
        log(`✅ LSP response resolved for id: ${response.id}`);
        resolve(response.result);
      }
    }

    if (response.method === "textDocument/publishDiagnostics") {
      const uri = response.params.uri;
      let filePath = uri.replace(/^file:\/\//, "").replace(/\/+$/, "");
      try { filePath = decodeURIComponent(filePath); } catch {}

      const diagnostics = this.parseDiagnostics(response.params.diagnostics, filePath);
      log(`🎯 Received ${diagnostics.length} diagnostics for "${filePath}"`);

      for (const d of diagnostics) {
        log(`   ${d.severity}: ${d.message} (line ${d.line})`);
      }

      let callback = this.diagnosticsCallbacks.get(filePath);
      if (!callback) {
        for (const [key, cb] of this.diagnosticsCallbacks.entries()) {
          if (filePath.endsWith(key) || key.endsWith(filePath)) {
            callback = cb;
            log(`✅ Found callback via partial match: registered="${key}", received="${filePath}"`);
            break;
          }
        }
      }

      if (callback) {
        log(`✅ Calling diagnostics callback for ${filePath}`);
        callback(diagnostics);
      } else {
        log(`⚠️ No callback registered for ${filePath}`);
        log(`   Registered callbacks: ${Array.from(this.diagnosticsCallbacks.keys()).map(k => `"${k}"`).join(', ')}`);
      }
    }
  }

  private parseDiagnostics(items: any[], filePath: string): Diagnostic[] {
    if (!items) return [];
    return items.map((item) => ({
      filePath,
      line: item.range.start.line + 1,
      column: item.range.start.character + 1,
      endLine: item.range.end.line + 1,
      endColumn: item.range.end.character + 1,
      severity: this.mapSeverity(item.severity),
      source: item.source || "typescript",
      ruleId: String(item.code ?? ""),
      message: item.message,
      suggestion: item.message,
    }));
  }

  private mapSeverity(severity: number): 'error' | 'warning' | 'info' | 'hint' {
    switch (severity) {
      case 1: return 'error';
      case 2: return 'warning';
      case 3: return 'info';
      case 4: return 'hint';
      default: return 'warning';
    }
  }

  async getCodeActions(filePath: string, diagnostics: Diagnostic[]): Promise<any[]> {
    if (!this.initialized) return [];
    try {
      const result = await this.sendRequest("textDocument/codeAction", {
        textDocument: { uri: `file://${filePath}` },
        range: { start: { line: 0, character: 0 }, end: { line: 9999, character: 0 } },
        context: {
          diagnostics: diagnostics.map(d => ({
            range: {
              start: { line: d.line - 1, character: d.column - 1 },
              end: { line: (d.endLine || d.line) - 1, character: (d.endColumn || d.column) - 1 },
            },
            severity: d.severity === "error" ? 1 : d.severity === "warning" ? 2 : 3,
            message: d.message,
          })),
        },
      });
      return result || [];
    } catch (err) {
      log(`❌ Failed to get code actions: ${err}`);
      return [];
    }
  }
}