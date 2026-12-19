import type { ApiErrorBody, ChatMessage, FileNode, Member, Project, ProjectRole, ProjectSummary, Subscription } from './types';

const BASE = ((import.meta.env['VITE_API_URL'] as string | undefined) ?? 'http://localhost:8080').replace(/\/+$/, '');
const PREFIX = ((import.meta.env['VITE_API_PREFIX'] as string | undefined) ?? '').replace(/\/+$/, '');
export const apiUrl = (path: string): string => `${BASE}${PREFIX}${path}`;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly fieldErrors: { field: string; message: string }[] = [],
  ) {
    super(message);
  }
}

let token: string | null = null;
let onUnauthorized: () => void = () => {};
export const setToken = (t: string | null): void => void (token = t);
export const setUnauthorizedHandler = (fn: () => void): void => void (onUnauthorized = fn);

export const authHeaders = (): Record<string, string> => (token ? { authorization: `Bearer ${token}` } : {});

export async function toApiError(res: Response): Promise<ApiError> {
  let body: Partial<ApiErrorBody> = {};
  try {
    body = (await res.json()) as Partial<ApiErrorBody>;
  } catch {
    /* not JSON */
  }
  const fields = body.errors ?? [];
  const message = fields.length > 0 ? fields.map((e) => `${e.field}: ${e.message}`).join(', ') : (body.message ?? `Request failed (${res.status})`);
  return new ApiError(res.status, message, fields);
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const headers: Record<string, string> = { ...authHeaders(), ...(init.body ? { 'content-type': 'application/json' } : {}) };
  let res: Response;
  try {
    res = await fetch(apiUrl(path), { ...init, headers: { ...headers, ...(init.headers as Record<string, string> | undefined) } });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Is the API gateway running?');
  }
  if (!res.ok) {
    // 401 on login/signup is a wrong password, not an expired session.
    if (res.status === 401 && !path.startsWith('/account/auth/')) onUnauthorized();
    throw await toApiError(res);
  }
  return res;
}
const json = async <T>(path: string, init?: RequestInit): Promise<T> => (await request(path, init)).json() as Promise<T>;
const post = (body?: unknown): RequestInit => ({ method: 'POST', ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

export interface AuthResult {
  token: string;
}
export const api = {
  signup: (username: string, name: string, password: string) => json<AuthResult>('/account/auth/signup', post({ username, name, password })),
  login: (username: string, password: string) => json<AuthResult>('/account/auth/login', post({ username, password })),

  subscription: () => json<Subscription>('/account/api/me/subscription'),
  billingPortal: () => json<{ portalUrl: string | null }>('/account/api/payments/portal', post()),

  listProjects: () => json<ProjectSummary[]>('/workspace/projects'),
  createProject: (name: string) => json<Project>('/workspace/projects', post({ name })),
  getProject: (id: number) => json<ProjectSummary>(`/workspace/projects/${id}`),
  renameProject: (id: number, name: string) => json<Project>(`/workspace/projects/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) }),
  deleteProject: async (id: number) => void (await request(`/workspace/projects/${id}`, { method: 'DELETE' })),
  deploy: (id: number) => json<{ previewUrl: string }>(`/workspace/projects/${id}/deploy`, post()),

  files: async (id: number) => (await json<{ files: FileNode[] }>(`/workspace/projects/${id}/files`)).files,
  fileContent: async (id: number, path: string) => (await request(`/workspace/projects/${id}/files/content?path=${encodeURIComponent(path)}`)).text(),

  members: (id: number) => json<Member[]>(`/workspace/projects/${id}/members`),
  invite: (id: number, username: string, role: Exclude<ProjectRole, 'OWNER'>) => json<Member>(`/workspace/projects/${id}/members`, post({ username, role })),
  updateMemberRole: (id: number, userId: number, role: Exclude<ProjectRole, 'OWNER'>) => json<Member>(`/workspace/projects/${id}/members/${userId}`, { method: 'PATCH', body: JSON.stringify({ role }) }),
  removeMember: async (id: number, userId: number) => void (await request(`/workspace/projects/${id}/members/${userId}`, { method: 'DELETE' })),

  chatHistory: (id: number) => json<ChatMessage[]>(`/intelligence/chat/projects/${id}`),
};
