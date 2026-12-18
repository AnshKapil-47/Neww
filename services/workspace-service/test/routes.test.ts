import { beforeEach, describe, expect, it } from 'vitest';
import { as, makeHarness } from './helpers.js';

type H = Awaited<ReturnType<typeof makeHarness>>;
let h: H;

const OWNER = 1;
const EDITOR = 2;
const VIEWER = 3;
const STRANGER = 4;

async function createProject(userId = OWNER, name = 'Todo') {
  return h.app.inject({ method: 'POST', url: '/workspace/projects', headers: await as(userId), payload: { name } });
}
const get = async (url: string, userId: number) => h.app.inject({ url: `/workspace${url}`, headers: await as(userId) });

/** project 1 owned by OWNER with EDITOR and VIEWER members */
async function seedProject() {
  expect((await createProject()).statusCode).toBe(201);
  h.db.members.push(
    { projectId: 1, userId: EDITOR, role: 'EDITOR', invitedAt: null, acceptedAt: null },
    { projectId: 1, userId: VIEWER, role: 'VIEWER', invitedAt: null, acceptedAt: null },
  );
}

beforeEach(async () => {
  h = await makeHarness();
});

describe('auth', () => {
  it('everything but health needs a JWT', async () => {
    expect((await h.app.inject('/workspace/projects')).statusCode).toBe(401);
    expect((await h.app.inject('/health')).statusCode).toBe(200);
    expect((await h.app.inject('/workspace/actuator/health')).statusCode).toBe(200);
  });
});

describe('projects', () => {
  it('create: 201, OWNER membership, template copied to projects/<id>/ and indexed', async () => {
    const res = await createProject();
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ id: 1, name: 'Todo' });
    expect(h.db.members[0]).toMatchObject({ projectId: 1, userId: OWNER, role: 'OWNER' });
    expect([...h.storage.bucket('projects').keys()].sort()).toEqual(['1/package.json', '1/src/App.tsx']);
    const tree = await get('/projects/1/files', OWNER);
    expect(tree.json()).toEqual({ files: [{ path: 'package.json' }, { path: 'src/App.tsx' }] });
  });

  it('create: blank name -> 400 validation error', async () => {
    const res = await createProject(OWNER, '   ');
    expect(res.statusCode).toBe(400);
    expect(res.json().message).toBe('Input Validation Failed');
  });

  it('create: plan limit -> 400; deleting a project frees the slot (Java kept counting deleted ones)', async () => {
    await createProject();
    await createProject();
    const blocked = await createProject();
    expect(blocked.statusCode).toBe(400);
    expect(blocked.json().message).toBe('User cannot create a New Project with current plan, Upgrade plan now.');

    expect((await h.app.inject({ method: 'DELETE', url: '/workspace/projects/1', headers: await as(OWNER) })).statusCode).toBe(204);
    expect((await createProject()).statusCode).toBe(201);
  });

  it('create: failing template copy leaves no project, member or objects behind', async () => {
    h.storage.failCopy = true;
    const res = await createProject();
    expect(res.statusCode).toBe(500);
    expect(h.db.projects).toHaveLength(0);
    expect(h.db.members).toHaveLength(0);
    expect(h.storage.bucket('projects').size).toBe(0);
  });

  it('list and get include the caller role; strangers get 403', async () => {
    await seedProject();
    const list = (await get('/projects', EDITOR)).json();
    expect(list).toEqual([expect.objectContaining({ id: 1, name: 'Todo', role: 'EDITOR' })]);
    expect((await get('/projects/1', VIEWER)).json().role).toBe('VIEWER');
    expect((await get('/projects/1', STRANGER)).statusCode).toBe(403);
    expect((await get('/projects', STRANGER)).json()).toEqual([]);
  });

  it('patch: editor can rename (Java always denied it), viewer cannot', async () => {
    await seedProject();
    const ok = await h.app.inject({ method: 'PATCH', url: '/workspace/projects/1', headers: await as(EDITOR), payload: { name: 'Renamed' } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().name).toBe('Renamed');
    const denied = await h.app.inject({ method: 'PATCH', url: '/workspace/projects/1', headers: await as(VIEWER), payload: { name: 'x' } });
    expect(denied.statusCode).toBe(403);
    expect(denied.json()).toMatchObject({ status: 'FORBIDDEN', message: 'Access denied: Insufficient permissions' });
  });

  it('delete: soft delete, 204; project disappears everywhere', async () => {
    await seedProject();
    expect((await h.app.inject({ method: 'DELETE', url: '/workspace/projects/1', headers: await as(VIEWER) })).statusCode).toBe(403);
    expect((await h.app.inject({ method: 'DELETE', url: '/workspace/projects/1', headers: await as(EDITOR) })).statusCode).toBe(204);
    expect(h.db.projects[0]!.deletedAt).toBeInstanceOf(Date);
    expect((await get('/projects', OWNER)).json()).toEqual([]);
    expect((await get('/projects/1/files', OWNER)).statusCode).toBe(403); // deleted projects grant no permissions
  });

  it('deploy: any member with VIEW; strangers 403 (Java had no check)', async () => {
    await seedProject();
    const ok = await h.app.inject({ method: 'POST', url: '/workspace/projects/1/deploy', headers: await as(VIEWER) });
    expect(ok.json()).toEqual({ previewUrl: 'http://project-1.localhost:8090' });
    expect(h.deployCalls).toEqual([1]);
    expect((await h.app.inject({ method: 'POST', url: '/workspace/projects/1/deploy', headers: await as(STRANGER) })).statusCode).toBe(403);
  });
});

describe('files', () => {
  beforeEach(seedProject);

  it('content is read from object storage as text/plain; viewers allowed, strangers not', async () => {
    const res = await get('/projects/1/files/content?path=src/App.tsx', VIEWER);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/plain');
    expect(res.body).toBe('export default function App(){}');
    expect((await get('/projects/1/files/content?path=src/App.tsx', STRANGER)).statusCode).toBe(403);
  });

  it('leading slash is tolerated, traversal rejected, missing file is 404', async () => {
    expect((await get('/projects/1/files/content?path=/package.json', OWNER)).statusCode).toBe(200);
    expect((await get('/projects/1/files/content?path=../2/package.json', OWNER)).statusCode).toBe(400);
    const missing = await get('/projects/1/files/content?path=nope.txt', OWNER);
    expect(missing.statusCode).toBe(404);
  });
});

describe('members', () => {
  beforeEach(seedProject);
  const post = async (userId: number, payload: object) =>
    h.app.inject({ method: 'POST', url: '/workspace/projects/1/members', headers: await as(userId), payload });

  it('list resolves username/name via account-service (Java returned nulls)', async () => {
    const res = await get('/projects/1/members', VIEWER);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual(
      expect.arrayContaining([expect.objectContaining({ userId: OWNER, username: 'owner@x.io', name: 'Owner', projectRole: 'OWNER' })]),
    );
  });

  it('invite: owner adds a member (201); editor/viewer cannot manage', async () => {
    const res = await post(OWNER, { username: 'STRANGER@x.io', role: 'VIEWER' });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ userId: STRANGER, username: 'stranger@x.io', projectRole: 'VIEWER' });
    expect((await post(EDITOR, { username: 'x@x.io', role: 'VIEWER' })).statusCode).toBe(403);
  });

  it('invite rules: self, duplicate, unknown e-mail, bad body', async () => {
    expect((await post(OWNER, { username: 'owner@x.io', role: 'VIEWER' })).json().message).toBe('Cannot invite yourself');
    expect((await post(OWNER, { username: 'editor@x.io', role: 'VIEWER' })).json().message).toBe('Cannot invite once again');
    const unknown = await post(OWNER, { username: 'ghost@x.io', role: 'VIEWER' });
    expect(unknown.statusCode).toBe(404);
    expect((await post(OWNER, { username: 'not-an-email', role: 'VIEWER' })).statusCode).toBe(400);
    expect((await post(OWNER, { username: 'a@b.io', role: 'ADMIN' })).statusCode).toBe(400);
  });

  it('update role and remove', async () => {
    const patch = await h.app.inject({
      method: 'PATCH', url: '/workspace/projects/1/members/3', headers: await as(OWNER), payload: { role: 'EDITOR' },
    });
    expect(patch.json()).toMatchObject({ userId: VIEWER, projectRole: 'EDITOR' });
    expect((await h.app.inject({ method: 'DELETE', url: '/workspace/projects/1/members/3', headers: await as(OWNER) })).statusCode).toBe(204);
    expect(h.db.members.some((m) => m.userId === VIEWER)).toBe(false);
    const gone = await h.app.inject({ method: 'DELETE', url: '/workspace/projects/1/members/3', headers: await as(OWNER) });
    expect(gone.statusCode).toBe(404);
  });

  it('the last owner cannot be removed or demoted', async () => {
    const del = await h.app.inject({ method: 'DELETE', url: '/workspace/projects/1/members/1', headers: await as(OWNER) });
    expect(del.statusCode).toBe(400);
    const demote = await h.app.inject({
      method: 'PATCH', url: '/workspace/projects/1/members/1', headers: await as(OWNER), payload: { role: 'VIEWER' },
    });
    expect(demote.statusCode).toBe(400);
  });
});

describe('internal endpoints (used by intelligence-service)', () => {
  beforeEach(seedProject);

  it('permissions/check returns a bare JSON boolean and takes the Java enum name', async () => {
    const yes = await get('/internal/v1/projects/1/permissions/check?permission=EDIT', EDITOR);
    expect(yes.body).toBe('true');
    expect(yes.headers['content-type']).toContain('application/json');
    expect((await get('/internal/v1/projects/1/permissions/check?permission=EDIT', VIEWER)).body).toBe('false');
    expect((await get('/internal/v1/projects/1/permissions/check?permission=MANAGE_MEMBERS', OWNER)).body).toBe('true');
    expect((await get('/internal/v1/projects/1/permissions/check?permission=project:view', VIEWER)).body).toBe('true');
    expect((await get('/internal/v1/projects/1/permissions/check?permission=BOGUS', OWNER)).statusCode).toBe(400);
    expect((await get('/internal/v1/projects/99/permissions/check?permission=VIEW', OWNER)).body).toBe('false');
  });

  it('files/tree and files/content', async () => {
    expect((await get('/internal/v1/projects/1/files/tree', EDITOR)).json().files).toHaveLength(2);
    expect((await get('/internal/v1/projects/1/files/content?path=package.json', EDITOR)).body).toBe('{"name":"starter"}');
  });
});
