// Port of common-lib/enums. String values are identical to the Java enum names so they
// round-trip through the existing databases (all are stored with EnumType.STRING).

export const ChatEventType = {
  THOUGHT: 'THOUGHT',
  MESSAGE: 'MESSAGE',
  FILE_EDIT: 'FILE_EDIT',
  TOOL_LOG: 'TOOL_LOG',
} as const;
export type ChatEventType = (typeof ChatEventType)[keyof typeof ChatEventType];

export const ChatEventStatus = {
  PENDING: 'PENDING',
  FAILED: 'FAILED',
  CONFIRMED: 'CONFIRMED',
} as const;
export type ChatEventStatus = (typeof ChatEventStatus)[keyof typeof ChatEventStatus];

export const MessageRole = {
  USER: 'USER',
  ASSISTANT: 'ASSISTANT',
  SYSTEM: 'SYSTEM',
  TOOL: 'TOOL',
} as const;
export type MessageRole = (typeof MessageRole)[keyof typeof MessageRole];

export const PreviewStatus = {
  CREATING: 'CREATING',
  RUNNING: 'RUNNING',
  FAILED: 'FAILED',
  TERMINATED: 'TERMINATED',
} as const;
export type PreviewStatus = (typeof PreviewStatus)[keyof typeof PreviewStatus];

export const SubscriptionStatus = {
  ACTIVE: 'ACTIVE',
  TRIALING: 'TRIALING',
  CANCELED: 'CANCELED',
  PAST_DUE: 'PAST_DUE',
  INCOMPLETE: 'INCOMPLETE',
} as const;
export type SubscriptionStatus = (typeof SubscriptionStatus)[keyof typeof SubscriptionStatus];

/**
 * Java: `ProjectPermission.VIEW("project:view")`. The *name* (VIEW, EDIT, ...) is what travels over
 * HTTP in `/internal/v1/projects/{id}/permissions/check?permission=EDIT` (Spring binds enums by name),
 * the *value* ("project:edit") is the authority string.
 */
export const ProjectPermission = {
  VIEW: 'project:view',
  EDIT: 'project:edit',
  DELETE: 'project:delete',
  MANAGE_MEMBERS: 'project_members:manage',
  VIEW_MEMBERS: 'project_members:view',
} as const;
export type ProjectPermissionName = keyof typeof ProjectPermission;
export type ProjectPermission = (typeof ProjectPermission)[ProjectPermissionName];

export const ProjectRole = {
  EDITOR: 'EDITOR',
  VIEWER: 'VIEWER',
  OWNER: 'OWNER',
} as const;
export type ProjectRole = (typeof ProjectRole)[keyof typeof ProjectRole];

export const ROLE_PERMISSIONS: Readonly<Record<ProjectRole, ReadonlySet<ProjectPermission>>> = {
  EDITOR: new Set([
    ProjectPermission.VIEW,
    ProjectPermission.EDIT,
    ProjectPermission.DELETE,
    ProjectPermission.VIEW_MEMBERS,
  ]),
  VIEWER: new Set([ProjectPermission.VIEW, ProjectPermission.VIEW_MEMBERS]),
  OWNER: new Set([
    ProjectPermission.VIEW,
    ProjectPermission.EDIT,
    ProjectPermission.DELETE,
    ProjectPermission.MANAGE_MEMBERS,
    ProjectPermission.VIEW_MEMBERS,
  ]),
};

export function roleHasPermission(role: ProjectRole, permission: ProjectPermission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

/** Accepts either the Java enum name ("EDIT", as sent by the Feign client) or the value ("project:edit"). */
export function parseProjectPermission(input: string): ProjectPermission | undefined {
  if (input in ProjectPermission) return ProjectPermission[input as ProjectPermissionName];
  return Object.values(ProjectPermission).find((v) => v === input);
}
