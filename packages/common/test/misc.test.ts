import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { antMatch } from '../src/ant-match.js';
import {
  ProjectPermission,
  ProjectRole,
  parseProjectPermission,
  roleHasPermission,
} from '../src/enums.js';
import { loadEnv } from '../src/env.js';

describe('ProjectRole permissions', () => {
  it('EDITOR = view, edit, delete, view members', () => {
    expect(roleHasPermission(ProjectRole.EDITOR, ProjectPermission.EDIT)).toBe(true);
    expect(roleHasPermission(ProjectRole.EDITOR, ProjectPermission.DELETE)).toBe(true);
    expect(roleHasPermission(ProjectRole.EDITOR, ProjectPermission.MANAGE_MEMBERS)).toBe(false);
  });
  it('VIEWER = view, view members', () => {
    expect(roleHasPermission(ProjectRole.VIEWER, ProjectPermission.VIEW)).toBe(true);
    expect(roleHasPermission(ProjectRole.VIEWER, ProjectPermission.EDIT)).toBe(false);
  });
  it('OWNER has everything', () => {
    for (const p of Object.values(ProjectPermission)) expect(roleHasPermission(ProjectRole.OWNER, p)).toBe(true);
  });
  it('parses both Java enum names and string values', () => {
    expect(parseProjectPermission('EDIT')).toBe('project:edit');
    expect(parseProjectPermission('project_members:manage')).toBe('project_members:manage');
    expect(parseProjectPermission('nope')).toBeUndefined();
  });
});

describe('antMatch', () => {
  it.each([
    ['/auth/**', '/auth/login', true],
    ['/auth/**', '/auth', true],
    ['/auth/**', '/authx/login', false],
    ['/account/auth/**', '/account/auth/signup', true],
    ['/webhooks/*', '/webhooks/payment', true],
    ['/webhooks/*', '/webhooks/a/b', false],
    ['/a/**/c', '/a/c', true],
    ['/a/**/c', '/a/x/y/c', true],
    ['/f?le', '/file', true],
  ])('%s vs %s -> %s', (pattern, path, expected) => {
    expect(antMatch(pattern, path)).toBe(expected);
  });
});

describe('loadEnv', () => {
  it('reports every invalid variable', () => {
    const schema = z.object({ A: z.string(), B: z.coerce.number() });
    expect(() => loadEnv(schema, { B: 'x' })).toThrow(/A:.*\n.*B:/s);
  });
});
