import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pickProject, planReview, reviewKey, withWorkspaceLine } from '../shared/reviewspace'

test('a review key is the repository in lower case and the number, so a card and its workspace agree on case', () => {
  assert.equal(reviewKey('Acme/Web', 12), 'acme/web#12')
})

test('planReview: no live workspace creates one', () => {
  assert.deepEqual(planReview('h1', undefined), { kind: 'create' })
})

test('planReview: a live workspace on this head with a live coordinator is opened, nothing is sent again', () => {
  assert.deepEqual(planReview('h1', { workspaceId: 'wks_1', head: 'h1', coordinatorId: 'a1' }), { kind: 'open', workspaceId: 'wks_1', agentId: 'a1' })
})

test('planReview: a live workspace on this head with no live coordinator gets a new one', () => {
  assert.deepEqual(planReview('h1', { workspaceId: 'wks_1', head: 'h1' }), { kind: 'add-agent', workspaceId: 'wks_1' })
})

test('planReview: a workspace on an older head is stale, whether or not its coordinator lives; one with no head recorded is too', () => {
  assert.deepEqual(planReview('h2', { workspaceId: 'wks_1', head: 'h1', coordinatorId: 'a1' }), { kind: 'stale', workspaceId: 'wks_1' })
  assert.deepEqual(planReview('h2', { workspaceId: 'wks_1', head: 'h1' }), { kind: 'stale', workspaceId: 'wks_1' })
  assert.deepEqual(planReview('h2', { workspaceId: 'wks_1' }), { kind: 'stale', workspaceId: 'wks_1' })
})

test('pickProject: one folder that is one project is the project', () => {
  assert.deepEqual(pickProject(['/code/web'], [{ projectId: 'p1', root: '/code/web' }, { projectId: 'p2', root: '/code/api' }]), { kind: 'one', projectId: 'p1', root: '/code/web' })
})

test('pickProject: a trailing slash and two folders of the same project still name one project', () => {
  assert.deepEqual(pickProject(['/code/web/', '/code/web'], [{ projectId: 'p1', root: '/code/web' }]), { kind: 'one', projectId: 'p1', root: '/code/web' })
})

test('pickProject: no folder, a folder no project holds, and folders of two projects each refuse and name why', () => {
  assert.deepEqual(pickProject([], [{ projectId: 'p1', root: '/code/web' }]), { kind: 'refused', reason: 'no-folder' })
  assert.deepEqual(pickProject(['/code/other'], [{ projectId: 'p1', root: '/code/web' }]), { kind: 'refused', reason: 'no-project' })
  assert.deepEqual(pickProject(['/code/web', '/code/web2'], [{ projectId: 'p1', root: '/code/web' }, { projectId: 'p2', root: '/code/web2' }]), { kind: 'refused', reason: 'many-projects' })
})

test('the request names its workspace on a last fixed line, so the coordinator reuses it instead of making another', () => {
  assert.equal(
    withWorkspaceLine('Review https://github.com/o/r/pull/5\n', 'wks_0123456789abcdef', 'https://github.com/o/r/pull/5'),
    'Review https://github.com/o/r/pull/5\n작업 공간: wks_0123456789abcdef (paseo-review start.sh --pr https://github.com/o/r/pull/5 --workspace wks_0123456789abcdef)',
  )
})
