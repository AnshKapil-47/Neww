import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  BadRequestError,
  FileTreeDtoSchema,
  ProjectRole,
  callContext,
  currentUser,
  parseProjectPermission,
  requireAuth,
  requireProjectPermission,
  type ProjectPermissionCheck,
} from '@lovable/common';
import type { DeploymentService } from '../services/deployment-service.js';
import type { FileService } from '../services/file-service.js';
import type { MemberService } from '../services/member-service.js';
import type { ProjectService } from '../services/project-service.js';
import type { ProjectRecord, ProjectWithRole } from '../repositories/types.js';

export interface WorkspaceDeps {
  projects: ProjectService;
  members: MemberService;
  files: FileService;
  deployment: Pick<DeploymentService, 'deploy'>;
}

// ---- DTOs (Java records) ----
const ProjectRoleSchema = z.enum([ProjectRole.EDITOR, ProjectRole.VIEWER, ProjectRole.OWNER]);
const ProjectRequestSchema = z.object({ name: z.string().refine((s) => s.trim().length > 0, 'must not be blank') });
const ProjectResponseSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
const ProjectSummaryResponseSchema = ProjectResponseSchema.extend({ role: ProjectRoleSchema });
const DeployResponseSchema = z.object({ previewUrl: z.string() });
const MemberResponseSchema = z.object({
  userId: z.number().int(),
  username: z.string().nullable(),
  name: z.string().nullable(),
  projectRole: ProjectRoleSchema,
  invitedAt: z.string().nullable(),
});
const InviteMemberRequestSchema = z.object({ username: z.email(), role: ProjectRoleSchema });
const UpdateMemberRoleRequestSchema = z.object({ role: ProjectRoleSchema });

const toProjectResponse = (p: ProjectRecord) => ({
  id: p.id,
  name: p.name,
  createdAt: p.createdAt.toISOString(),
  updatedAt: p.updatedAt.toISOString(),
});
const toSummary = ({ project, role }: ProjectWithRole) => ({ ...toProjectResponse(project), role });

const idParam = z.object({ id: z.coerce.number().int() });
const projectIdParam = z.object({ projectId: z.coerce.number().int() });
const memberParams = z.object({ projectId: z.coerce.number().int(), memberId: z.coerce.number().int() });
const pathQuery = z.object({ path: z.string().min(1) });

/**
 * All routes require a JWT (WorkspaceSecurityConfig: only /actuator/** is public — registered by
 * buildApp outside this plugin). `@PreAuthorize("@security.canXxx(#projectId)")` => requireProjectPermission.
 */
export const workspaceRoutes =
  (deps: WorkspaceDeps): FastifyPluginAsync =>
  async (instance) => {
    instance.addHook('onRequest', requireAuth);
    const app = instance.withTypeProvider<ZodTypeProvider>();

    const check: ProjectPermissionCheck = ({ projectId, userId, permission }) =>
      deps.projects.hasPermission(projectId, userId, permission);
    const can = (perm: Parameters<typeof requireProjectPermission>[0], param = 'projectId') =>
      requireProjectPermission(perm, check, param);

    // ---- ProjectController ----
    app.get('/projects', { schema: { response: { 200: z.array(ProjectSummaryResponseSchema) } } }, async (req) =>
      (await deps.projects.getUserProjects(currentUser(req).userId)).map(toSummary),
    );

    app.get(
      '/projects/:id',
      { preHandler: can('VIEW', 'id'), schema: { params: idParam, response: { 200: ProjectSummaryResponseSchema } } },
      async (req) => toSummary(await deps.projects.getUserProjectById(req.params.id, currentUser(req).userId)),
    );

    app.post(
      '/projects',
      { schema: { body: ProjectRequestSchema, response: { 201: ProjectResponseSchema } } },
      async (req, reply) => {
        const project = await deps.projects.createProject(currentUser(req).userId, req.body.name, callContext(req));
        return reply.status(201).send(toProjectResponse(project));
      },
    );

    // Java checked `#projectId` on a parameter named `id` => null => always denied. Here the real id is checked.
    app.patch(
      '/projects/:id',
      {
        preHandler: can('EDIT', 'id'),
        schema: { params: idParam, body: ProjectRequestSchema, response: { 200: ProjectResponseSchema } },
      },
      async (req) => toProjectResponse(await deps.projects.updateProject(req.params.id, currentUser(req).userId, req.body.name)),
    );

    app.delete('/projects/:id', { preHandler: can('DELETE', 'id'), schema: { params: idParam } }, async (req, reply) => {
      await deps.projects.softDelete(req.params.id, currentUser(req).userId);
      return reply.status(204).send();
    });

    // Java had no permission check on deploy (any logged-in user could start any project's preview).
    app.post(
      '/projects/:id/deploy',
      { preHandler: can('VIEW', 'id'), schema: { params: idParam, response: { 200: DeployResponseSchema } } },
      (req) => deps.deployment.deploy(req.params.id),
    );

    // ---- FileController (Java: no permission check) ----
    app.get(
      '/projects/:projectId/files',
      { preHandler: can('VIEW'), schema: { params: projectIdParam, response: { 200: FileTreeDtoSchema } } },
      (req) => deps.files.getFileTree(req.params.projectId),
    );
    app.get(
      '/projects/:projectId/files/content',
      { preHandler: can('VIEW'), schema: { params: projectIdParam, querystring: pathQuery } },
      async (req, reply) =>
        reply.type('text/plain; charset=utf-8').send(await deps.files.getFileContent(req.params.projectId, req.query.path)),
    );

    // ---- ProjectMemberController ----
    app.get(
      '/projects/:projectId/members',
      { preHandler: can('VIEW_MEMBERS'), schema: { params: projectIdParam, response: { 200: z.array(MemberResponseSchema) } } },
      (req) => deps.members.getProjectMembers(req.params.projectId, callContext(req)),
    );
    // Java bound the body with @PathVariable (broken); this reads the JSON body.
    app.post(
      '/projects/:projectId/members',
      {
        preHandler: can('MANAGE_MEMBERS'),
        schema: { params: projectIdParam, body: InviteMemberRequestSchema, response: { 201: MemberResponseSchema } },
      },
      async (req, reply) =>
        reply
          .status(201)
          .send(await deps.members.inviteMember(req.params.projectId, currentUser(req).userId, req.body, callContext(req))),
    );
    app.patch(
      '/projects/:projectId/members/:memberId',
      {
        preHandler: can('MANAGE_MEMBERS'),
        schema: { params: memberParams, body: UpdateMemberRoleRequestSchema, response: { 200: MemberResponseSchema } },
      },
      (req) => deps.members.updateMemberRole(req.params.projectId, req.params.memberId, req.body.role, callContext(req)),
    );
    app.delete(
      '/projects/:projectId/members/:memberId',
      { preHandler: can('MANAGE_MEMBERS'), schema: { params: memberParams } },
      async (req, reply) => {
        await deps.members.removeProjectMember(req.params.projectId, req.params.memberId);
        return reply.status(204).send();
      },
    );

    // ---- InternalWorkspaceController (JWT forwarded by callers; also checks the caller can VIEW) ----
    app.get(
      '/internal/v1/projects/:projectId/files/tree',
      { preHandler: can('VIEW'), schema: { params: projectIdParam, response: { 200: FileTreeDtoSchema } } },
      (req) => deps.files.getFileTree(req.params.projectId),
    );
    app.get(
      '/internal/v1/projects/:projectId/files/content',
      { preHandler: can('VIEW'), schema: { params: projectIdParam, querystring: pathQuery } },
      async (req, reply) =>
        reply.type('text/plain; charset=utf-8').send(await deps.files.getFileContent(req.params.projectId, req.query.path)),
    );
    // Returns a bare JSON boolean (Jackson serialised `boolean` as `true`/`false`).
    app.get(
      '/internal/v1/projects/:projectId/permissions/check',
      { schema: { params: projectIdParam, querystring: z.object({ permission: z.string() }) } },
      async (req, reply) => {
        const permission = parseProjectPermission(req.query.permission);
        if (!permission) throw new BadRequestError(`Invalid permission: ${req.query.permission}`);
        const allowed = await deps.projects.hasPermission(req.params.projectId, currentUser(req).userId, permission);
        return reply.type('application/json').send(JSON.stringify(allowed));
      },
    );
  };
