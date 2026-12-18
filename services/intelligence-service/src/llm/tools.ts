import type { CallContext } from '@lovable/common';
import type { WorkspaceApi } from '../clients/workspace-client.js';

const MAX_PATHS_PER_CALL = 30;

/**
 * Port of CodeGenerationTools.readFiles. Same output format per file. Difference: a file that cannot be
 * read is reported to the model as text (Java let the Feign exception abort the whole generation).
 */
export async function readFiles(
  args: unknown,
  projectId: number,
  workspace: Pick<WorkspaceApi, 'getFileContent'>,
  ctx: CallContext,
  log: { info: (o: object, m: string) => void; warn: (o: object, m: string) => void },
): Promise<string[]> {
  const raw = (args as { paths?: unknown } | null | undefined)?.paths;
  const paths = Array.isArray(raw) ? raw.filter((p): p is string => typeof p === 'string') : [];
  if (paths.length === 0) return ['ERROR: `paths` must be a non-empty list of relative file paths.'];

  const result: string[] = [];
  for (const path of paths.slice(0, MAX_PATHS_PER_CALL)) {
    const cleanPath = path.startsWith('/') ? path.slice(1) : path;
    log.info({ projectId, path: cleanPath }, 'tool read_files: requested file');
    try {
      const content = await workspace.getFileContent(projectId, cleanPath, ctx);
      result.push(`--- START OF FILE: ${cleanPath} ---\n${content}\n--- END OF FILE ---`);
    } catch (err) {
      log.warn({ projectId, path: cleanPath, err }, 'tool read_files: could not read file');
      result.push(`--- START OF FILE: ${cleanPath} ---\nERROR: could not read this file (it may not exist).\n--- END OF FILE ---`);
    }
  }
  if (paths.length > MAX_PATHS_PER_CALL) result.push(`NOTE: only the first ${MAX_PATHS_PER_CALL} paths were read.`);
  return result;
}
