export type ProjectRole = 'OWNER' | 'EDITOR' | 'VIEWER';

export interface Project {
  id: number;
  name: string;
  createdAt: string;
  updatedAt: string;
}
export interface ProjectSummary extends Project {
  role: ProjectRole;
}
export interface Member {
  userId: number;
  username: string | null;
  name: string | null;
  projectRole: ProjectRole;
  invitedAt: string | null;
}
export interface Plan {
  id: number | null;
  name: string | null;
  maxProjects: number | null;
  maxTokensPerDay: number | null;
  unlimitedAi: boolean | null;
  price: string | null;
}
/** GET /account/api/me/subscription */
export interface Subscription {
  plan: Plan | null;
  status: string | null;
  currentPeriodEnd: string | null;
  tokensUsedThisCycle: number | null;
}
export interface FileNode {
  path: string;
}

export type ChatEventType = 'THOUGHT' | 'MESSAGE' | 'FILE_EDIT' | 'TOOL_LOG';
export interface ChatEvent {
  id: number;
  type: ChatEventType;
  sequenceOrder: number;
  content: string | null;
  filePath: string | null;
  metadata: string | null;
}
export interface ChatMessage {
  id: number;
  role: 'USER' | 'ASSISTANT' | 'SYSTEM' | 'TOOL';
  events: ChatEvent[];
  content: string | null;
  tokensUsed: number | null;
  createdAt: string;
}

/** Gateway/Spring error body: { status, message, timestamp, errors? } */
export interface ApiErrorBody {
  status: string;
  message: string;
  errors?: { field: string; message: string }[];
}
