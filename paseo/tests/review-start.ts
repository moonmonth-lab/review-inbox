import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createReviewSpace, type ReviewApi, type ReviewFind, type ReviewIn } from '../server/reviewspace'
import type { Places } from '../shared/link'
import { DEFAULT_CONFIG, type InboxConfig } from '../shared/settings'

type Ws = { id: string; metadata?: Record<string, unknown> | null; archivingAt: string | null; workspaceDirectory: string; projectRootPath: string; createdAt?: string }
type Ag = { id: string; status: string; archivedAt: string | null; workspaceId?: string; labels: Record<string, string>; lastUserMessageAt?: string | null; lastError?: string }
// The numbers of the key a card has, its workspace's head and the project folders: one project, /code/web.
const KEY = 'acme/web#5'
const input: ReviewIn = { repo: 'acme/web', number: 5, url: 'https://github.com/acme/web/pull/5', head: 'h1', prompt: 'Review https://github.com/acme/web/pull/5\n' }
// Paseo as the plugin sees it: workspaces and agents it holds, and what each call was given. `gate` holds workspace creation until released.
function world(over: { config?: Partial<InboxConfig>; projects?: { projectId: string; projectRootPath: string; projectKind: string }[]; places?: Places; launch?: boolean; real?: (p: string) => string; defaultRepo?: string | { error: string }; covers?: (dir: string, head: string) => boolean | undefined } = {}) {
  const state = {
    workspaces: [] as Ws[],
    agents: [] as Ag[],
    projects: over.projects ?? [{ projectId: 'p1', projectRootPath: '/code/web', projectKind: 'git' }],
    creates: [] as Record<string, any>[],
    adds: [] as Record<string, any>[],
    failCreate: undefined as string | undefined,
    failAgent: undefined as string | undefined,
    failAdd: undefined as string | undefined,
    noStart: false,
    failAfterAgent: undefined as string | undefined,
    gate: undefined as Promise<void> | undefined,
  }
  const api = {
    projects: { list: async () => ({ projects: state.projects }) },
    workspaces: {
      list: async () => ({ entries: state.workspaces, pageInfo: { hasMore: false, nextCursor: null, prevCursor: null } }),
      create: async (o: Record<string, any>) => {
        state.creates.push(o)
        await state.gate
        if (state.failCreate) throw new Error(state.failCreate)
        state.workspaces.push({ id: o.workspaceId, metadata: o.metadata, archivingAt: null, workspaceDirectory: `/wt/${o.workspaceId}`, projectRootPath: '/code/web' })
        if (state.failAgent) throw new Error(state.failAgent)
        const afterAgent = state.failAfterAgent
        state.agents.push({ id: o.agent.agentId, status: 'running', archivedAt: null, workspaceId: o.workspaceId, labels: o.agent.labels, lastUserMessageAt: state.noStart ? null : '2026-12-11T00:00:00Z' })
        if (afterAgent) throw new Error(afterAgent)
        return {}
      },
      ref: (id: string) => ({
        agents: {
          create: async (o: Record<string, any>) => {
            state.adds.push({ workspaceId: id, ...o })
            if (state.failAdd) throw new Error(state.failAdd)
            state.agents.push({ id: o.agentId, status: 'running', archivedAt: null, workspaceId: id, labels: o.labels, lastUserMessageAt: state.noStart ? null : '2026-12-11T00:00:00Z' })
            return {}
          },
        },
      }),
    },
    agents: {
      list: async (o: { filter?: { labels?: Record<string, string> } }) => ({
        entries: state.agents.filter(a => Object.entries(o.filter?.labels ?? {}).every(([k, v]) => a.labels[k] === v)).map(agent => ({ agent })),
      }),
    },
  } as unknown as ReviewApi
  let n = 0
  const space = createReviewSpace({
    config: async () => ({ ...DEFAULT_CONFIG, repoPaths: 'acme/web=/code/web', ...over.config }),
    places: async dirs => Object.fromEntries(dirs.flatMap(d => (over.places?.[d] ? [[d, over.places[d]]] : []))),
    home: '/home/me',
    exists: () => true,
    real: async p => over.real?.(p) ?? p,
    launch: async () => (over.launch === false ? undefined : { provider: 'claude/claude-opus-5-5' }),
    defaultRepo: async () => (typeof over.defaultRepo === 'object' ? over.defaultRepo : { repo: over.defaultRepo ?? 'acme/web' }),
    covers: async (dir, head) => over.covers?.(dir, head),
    workspaceId: () => `wks_${String(++n).padStart(16, '0')}`,
    uuid: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
  })
  return { state, api, start: (i: ReviewIn = input) => space.start(api, i), find: (i: ReviewFind = { repo: input.repo, number: input.number, head: input.head }) => space.find(api, i) }
}

const live = (id: string, head: string, over: Partial<Ws> = {}): Ws => ({ id, metadata: { reviewInbox: { key: KEY, url: input.url, head } }, archivingAt: null, workspaceDirectory: `/wt/${id}`, projectRootPath: '/code/web', ...over })
const coordinator = (id: string, workspaceId: string, over: Partial<Ag> = {}): Ag => ({ id, status: 'idle', archivedAt: null, workspaceId, labels: { 'review-inbox': KEY, role: 'review-coordinator' }, ...over })

test('the first press makes one workspace on the PR with one Claude coordinator that holds the request once, and names both ids back', async () => {
  const w = world()
  const out = await w.start()
  assert.equal(w.state.creates.length, 1)
  const [create] = w.state.creates
  assert.match(create!.workspaceId, /^wks_[0-9a-f]{16}$/)
  assert.deepEqual(create!.source, { kind: 'worktree', projectId: 'p1', action: 'checkout', checkoutSource: { kind: 'change_request', number: 5 } })
  assert.equal(create!.title, 'review: pr5')
  assert.deepEqual(create!.metadata, { reviewInbox: { key: KEY, url: input.url, head: 'h1' } })
  assert.equal(create!.agent.cwd, '/code/web')
  assert.deepEqual(create!.agent.config, { provider: 'claude/claude-opus-5-5' })
  assert.deepEqual(create!.agent.labels, { 'review-inbox': KEY, role: 'review-coordinator' })
  assert.equal(create!.agent.prompt, `${input.prompt.trimEnd()}\n작업 공간: ${create!.workspaceId} (paseo-review start.sh --pr ${input.url} --workspace ${create!.workspaceId})`)
  assert.deepEqual(out, { outcome: 'created', workspaceId: create!.workspaceId, agentId: create!.agent.agentId })
})

test('every press asks with its own idempotency key, so a workspace archived since is made again rather than answered from the old key', async () => {
  const w = world()
  await w.start()
  w.state.workspaces.length = 0
  w.state.agents.length = 0
  await w.start()
  assert.equal(w.state.creates.length, 2)
  assert.notEqual(w.state.creates[0]!.idempotencyKey, w.state.creates[1]!.idempotencyKey)
})

test('two presses at once make one workspace and both get its answer', async () => {
  const w = world()
  let release!: () => void
  w.state.gate = new Promise(resolve => (release = resolve))
  const both = Promise.all([w.start(), w.start()])
  await new Promise(resolve => setImmediate(resolve))
  release()
  const [a, b] = await both
  assert.equal(w.state.creates.length, 1)
  assert.equal(a.outcome, 'created')
  assert.deepEqual(a, b)
})

test('a press after the first finished opens what is there: no new workspace and nothing sent to the coordinator again', async () => {
  const w = world()
  const first = await w.start()
  const again = await w.start()
  assert.equal(w.state.creates.length, 1)
  assert.equal(w.state.adds.length, 0)
  assert.deepEqual(again, { outcome: 'opened', workspaceId: first.workspaceId, agentId: first.agentId })
})

test('when the agent step failed the workspace stays, is named for the app to open, and the next press adds a coordinator to it', async () => {
  const w = world()
  w.state.failAgent = 'provider down'
  const failed = await w.start()
  assert.equal(failed.outcome, 'agent-failed')
  assert.equal(failed.workspaceId, w.state.creates[0]!.workspaceId)
  assert.match(failed.message ?? '', /provider down/)
  w.state.failAgent = undefined
  const added = await w.start()
  assert.equal(w.state.creates.length, 1)
  assert.equal(w.state.adds.length, 1)
  assert.equal(added.outcome, 'added')
  assert.equal(added.workspaceId, failed.workspaceId)
  assert.equal(w.state.adds[0]!.workspaceId, failed.workspaceId)
  assert.deepEqual(w.state.adds[0]!.config, { provider: 'claude/claude-opus-5-5' })
  assert.deepEqual(w.state.adds[0]!.labels, { 'review-inbox': KEY, role: 'review-coordinator' })
  assert.match(w.state.adds[0]!.prompt, new RegExp(`작업 공간: ${failed.workspaceId} `))
})

test('a failed add of a coordinator names the workspace to open and the next press tries again', async () => {
  const w = world()
  w.state.workspaces.push(live('wks_a', 'h1'))
  w.state.failAdd = 'no slot'
  const out = await w.start()
  assert.deepEqual([out.outcome, out.workspaceId, out.message], ['agent-failed', 'wks_a', 'no slot'])
  w.state.failAdd = undefined
  assert.equal((await w.start()).outcome, 'added')
})

test('a workspace that could not be made says why and leaves nothing; the press after it tries to make one again', async () => {
  const w = world()
  w.state.failCreate = 'worktree path taken'
  const out = await w.start()
  assert.deepEqual([out.outcome, out.workspaceId, out.message], ['failed', undefined, 'worktree path taken'])
  assert.equal(w.state.workspaces.length, 0)
  w.state.failCreate = undefined
  assert.equal((await w.start()).outcome, 'created')
  assert.equal(w.state.creates.length, 2)
})

test('with no folder for the repository nothing is made: it says so, and the home or the panel folder are not tried', async () => {
  const w = world({ config: { repoPaths: '' } })
  assert.deepEqual(await w.start(), { outcome: 'refused', reason: 'no-folder' })
  assert.equal(w.state.creates.length, 0)
})

test("with no repoPaths rule, the main checkout of a workspace that holds the repository is the folder, once it is a project's root", async () => {
  const places: Places = { '/code/web': { repos: ['Acme/Web'], main: '/code/web' } }
  const w = world({ config: { repoPaths: '' }, places })
  assert.equal((await w.start()).outcome, 'created')
  assert.equal(w.state.creates[0]!.source.projectId, 'p1')
})

test('a folder no Paseo project has, or the same repository in two projects, refuses and makes nothing', async () => {
  const gone = world({ projects: [{ projectId: 'p9', projectRootPath: '/code/other', projectKind: 'git' }] })
  assert.deepEqual(await gone.start(), { outcome: 'refused', reason: 'no-project' })
  assert.equal(gone.state.creates.length, 0)
  const two = world({
    config: { repoPaths: '' },
    projects: [{ projectId: 'p1', projectRootPath: '/code/web', projectKind: 'git' }, { projectId: 'p2', projectRootPath: '/code/web2', projectKind: 'git' }],
    places: { '/code/web': { repos: ['acme/web'], main: '/code/web' }, '/code/web2': { repos: ['acme/web'], main: '/code/web2' } },
  })
  assert.deepEqual(await two.start(), { outcome: 'refused', reason: 'many-projects' })
  assert.equal(two.state.creates.length, 0)
})

test('a folder and a project root that are the same place by a link match by their real paths', async () => {
  const w = world({ config: { repoPaths: 'acme/web=/link/web' }, real: p => (p === '/link/web' ? '/code/web' : p) })
  assert.equal((await w.start()).outcome, 'created')
})

test('a workspace on an older head is not touched: it is named for the app to open, with nothing made or sent', async () => {
  const w = world()
  w.state.workspaces.push(live('wks_a', 'old'))
  w.state.agents.push(coordinator('a1', 'wks_a'))
  assert.deepEqual(await w.start(), { outcome: 'stale', workspaceId: 'wks_a' })
  assert.equal(w.state.creates.length, 0)
  assert.equal(w.state.adds.length, 0)
})

test('a live coordinator is opened and nothing is sent to it', async () => {
  const w = world()
  w.state.workspaces.push(live('wks_a', 'h1'))
  w.state.agents.push(coordinator('a1', 'wks_a'))
  assert.deepEqual(await w.start(), { outcome: 'opened', workspaceId: 'wks_a', agentId: 'a1' })
  assert.equal(w.state.creates.length + w.state.adds.length, 0)
})

test('a closed, errored or archived coordinator does not count as alive; the press adds one', async () => {
  for (const dead of [{ status: 'closed' }, { status: 'error' }, { archivedAt: '2026-12-01T00:00:00Z' }]) {
    const w = world()
    w.state.workspaces.push(live('wks_a', 'h1'))
    w.state.agents.push(coordinator('a1', 'wks_a', dead))
    assert.equal((await w.start()).outcome, 'added', JSON.stringify(dead))
  }
})

test('a workspace the person is archiving no longer counts, so the next press makes a new one', async () => {
  const w = world()
  w.state.workspaces.push(live('wks_a', 'h1', { archivingAt: '2026-12-11T00:00:00Z' }))
  assert.equal((await w.start()).outcome, 'created')
})

test('a coordinator needs a Claude model: with none offered the press makes nothing and adds nothing', async () => {
  const fresh = world({ launch: false })
  assert.deepEqual(await fresh.start(), { outcome: 'refused', reason: 'no-claude' })
  assert.equal(fresh.state.creates.length, 0)
  const added = world({ launch: false })
  added.state.workspaces.push(live('wks_a', 'h1'))
  assert.deepEqual(await added.start(), { outcome: 'refused', reason: 'no-claude' })
  assert.equal(added.state.adds.length, 0)
})

test("another PR's workspace is not this PR's: the key is the repository and number", async () => {
  const w = world()
  w.state.workspaces.push({ ...live('wks_a', 'h1'), metadata: { reviewInbox: { key: 'acme/web#6', url: 'u', head: 'h1' } } })
  assert.equal((await w.start()).outcome, 'created')
})

test("the checkout comes from the card's repository: a project folder whose default GitHub repository is another one makes nothing", async () => {
  const other = world({ defaultRepo: 'up/web' })
  assert.deepEqual(await other.start(), { outcome: 'refused', reason: 'other-repo' })
  assert.equal(other.state.creates.length, 0)
  assert.equal((await world({ defaultRepo: 'ACME/Web' }).start()).outcome, 'created')
})

test('a gh that cannot read the folder is its own refusal, with its message, and makes nothing', async () => {
  const w = world({ defaultRepo: { error: 'gh: not logged in' } })
  assert.deepEqual(await w.start(), { outcome: 'refused', reason: 'gh-failed', message: 'gh: not logged in' })
  assert.equal(w.state.creates.length, 0)
})

test('a workspace is stale by what its folder has checked out: a checkout that holds the card head is current whatever the metadata says, one that does not is stale', async () => {
  const ahead = world({ covers: () => true })
  ahead.state.workspaces.push(live('wks_a', 'older'))
  ahead.state.agents.push(coordinator('a1', 'wks_a'))
  assert.equal((await ahead.start()).outcome, 'opened')
  const behind = world({ covers: () => false })
  behind.state.workspaces.push(live('wks_a', 'h1'))
  assert.deepEqual(await behind.start(), { outcome: 'stale', workspaceId: 'wks_a' })
})

test("a coordinator is not second-guessed once the daemon made it: no check of its first request, the person sees it on its screen", async () => {
  const w = world()
  w.state.noStart = true
  const out = await w.start()
  assert.equal(out.outcome, 'created')
  assert.equal(w.state.adds.length, 0)
})

test('the coordinator request carries no mode: it runs in Claude\'s own default whatever mode my latest agent is in', async () => {
  const w = world()
  await w.start()
  assert.equal('modeId' in w.state.creates[0]!.agent.config, false)
})

test('a create that threw after its coordinator registered goes to that coordinator with the error', async () => {
  const w = world()
  w.state.failAfterAgent = 'prompt did not start'
  const out = await w.start()
  assert.deepEqual([out.outcome, out.message], ['opened', 'prompt did not start'])
  assert.equal(out.agentId, w.state.agents[0]!.id)
  assert.equal(out.workspaceId, w.state.creates[0]!.workspaceId)
})

test('find reads only: nothing, or a workspace with no live coordinator, or one with a coordinator, and no call that makes or sends', async () => {
  const w = world()
  assert.deepEqual(await w.find(), { kind: 'none' })
  w.state.workspaces.push(live('wks_a', 'h1'))
  assert.deepEqual(await w.find(), { kind: 'no-coordinator', workspaceId: 'wks_a' })
  w.state.agents.push(coordinator('a1', 'wks_a'))
  assert.deepEqual(await w.find(), { kind: 'opened', workspaceId: 'wks_a', agentId: 'a1' })
  assert.equal(w.state.creates.length + w.state.adds.length, 0)
})

test('find while the key is being made says creating, and the late ask after a lost answer finds what was made without making again', async () => {
  const w = world()
  let release!: () => void
  w.state.gate = new Promise(resolve => (release = resolve))
  const first = w.start()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(await w.find(), { kind: 'creating' })
  release()
  const made = await first
  assert.equal(made.outcome, 'created')
  assert.deepEqual(await w.find(), { kind: 'opened', workspaceId: made.workspaceId, agentId: made.agentId })
  assert.equal(w.state.creates.length, 1)
  assert.equal(w.state.adds.length, 0)
})
