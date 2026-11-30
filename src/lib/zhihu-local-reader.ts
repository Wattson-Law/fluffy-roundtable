import { execFile } from "node:child_process";
import { isAbsolute } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
export const configuredZhihuCli = (mode?: string, path?: string) =>
  mode === "development" && path && isAbsolute(path) ? path : null;
type Params = Record<string, string | number>;
const bounded = (n: string | number | undefined, max: number) =>
  String(Math.min(max, Math.max(1, Math.floor(Number(n)) || 1)));

/** Only public, read-only endpoints. The executable is server configuration, never a request field. */
export function publicReadArgs(path: string, params: Params): string[] {
  if (path === "/api/v1/quota") return ["quota", "--api-id", "hot_list", "--api-id", "zhihu_search", "--api-id", "global_search"];
  if (path === "/api/v1/content/hot_list") return ["hot", "--limit", bounded(params.Limit, 30)];
  const global = path === "/api/v1/content/global_search";
  if (!global && path !== "/api/v1/content/zhihu_search") throw Error("不支持这项本机读取");
  const q = params.Query;
  if (typeof q !== "string" || !q.trim() || q.length > 500 || q.includes("\0")) throw Error("查询词无效或太长");
  return ["search", global ? "global" : "zhihu", `--query=${q}`, "--count", bounded(params.Count, global ? 20 : 10), ...(global ? ["--search-db", "all"] : [])];
}
export function cliData(stdout: string): unknown {
  try {
    const envelope = JSON.parse(stdout);
    if (envelope?.Code === 0 && envelope.Data != null) return envelope.Data;
  } catch { /* No raw output, paths or query are returned to the page. */ }
  throw Error("知乎本机服务暂未返回内容");
}
export async function readLocalZhihu(binary: string, path: string, params: Params): Promise<unknown> {
  const args = publicReadArgs(path, params);
  try {
    const { stdout } = await run(binary, [...args, "--timeout", "12s"], {
      shell: false, windowsHide: true, timeout: 15000, maxBuffer: 6 * 1024 * 1024, encoding: "utf8",
    });
    return cliData(stdout);
  } catch { throw Error("知乎本机服务暂未返回内容"); }
}
