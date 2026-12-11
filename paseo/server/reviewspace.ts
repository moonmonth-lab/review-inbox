/// <reference types="node" />
import type { PluginHandlerContext } from '@getpaseo/plugin/server'
import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { covers as gitCovers, defaultRepo as ghDefaultRepo } from './gh'
import type { Places } from '../shared/link'
import {
  COORDINATOR, KEY_LABEL, type Launch, META_KEY, pickProject, planReview, type Refusal, type ReviewOutcome, reviewKey, ROLE_LABEL, type SpaceFacts, withWorkspaceLine,
} from '../shared/reviewspace'
import { mappedPath, parseRepoPaths } from '../shared/sessions'
import type { InboxConfig } from '../shared/settings'

export type ReviewApi = PluginHandlerContext['paseo']

// A press on a review card: the PR and the head the card showed, and the request as the card words it.
export type ReviewIn = { repo: string; number: number; url: string; head: string; prompt: string }
export type ReviewOut = { outcome: ReviewOutcome; workspaceId?: string; agentId?: string; reason?: Refusal; message?: string }
// A read of what a press left: nothing changes. `creating` is a run for the key in progress now.
export type ReviewFind = { repo: string; number: number; head: string }
export type FindOut = { kind: 'creating' | 'none' } | { kind: 'no-coordinator'; workspaceId: string } | { kind: 'opened'; workspaceId: string; agentId: string }

export type ReviewDeps = {
  config: () => Promise<InboxConfig>
  // The GitHub repositories each workspace folder holds and its main checkout, as the drawer reads them.
  places: (dirs: string[]) => Promise<Places>
  home: string
  exists: (path: string) => boolean
  real: (path: string) => Promise<string>
  // The coordinator's model, or undefined when none of Claude's is offered.
  launch: (api: ReviewApi, config: InboxConfig) => Promise<Launch | undefined>
  // The GitHub repository the project's folder stands for to gh, which is where the daemon looks a PR number up.
  defaultRepo: (folder: string) => Promise<{ repo: string } | { error: string }>
  // Whether a workspace folder's checkout is at or past a commit; undefined when it cannot tell.
  covers: (dir: string, head: string) => Promise<boolean | undefined>
  workspaceId: () => string
  uuid: () => string
}

export const realDeps = (rest: Pick<ReviewDeps, 'config' | 'places' | 'launch'>): ReviewDeps => ({
  ...rest,
  home: homedir(),
  exists: existsSync,
  defaultRepo: ghDefaultRepo,
  covers: gitCovers,
  real: path => realpath(path).catch(() => path),
  workspaceId: () => `wks_${randomBytes(8).toString('hex')}`,
  uuid: randomUUID,
})

const ALIVE = ['initializing', 'idle', 'running']
const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

// The one place that makes a review's workspace and coordinator. Presses for one key share one run, so two at once make one workspace; what
// a press does comes from planReview over what the daemon holds now, never from what an earlier press left in memory.
export function createReviewSpace(deps: ReviewDeps) {
  const running = new Map<string, Promise<ReviewOut>>()

  // The live workspace of a key: one the person is not archiving, whose metadata names the key; the one on this head first.
  // `head` is the commit its checkout stands for: the card's own when the checkout is at or past it, so a push between two refreshes of
  // the card does not make a fresh checkout stale; else what the checkout has, or, when it cannot be read, what was recorded.
  async function findLive(api: ReviewApi, key: string, head: string): Promise<{ id: string; head?: string } | undefined> {
    const found: { id: string; head?: string }[] = []
    for (let cursor: string | undefined; ; ) {
      const page = await api.workspaces.list({ page: { limit: 200, ...(cursor ? { cursor } : {}) } })
      for (const w of page.entries) {
        const mine = (w.metadata as Record<string, { key?: unknown; head?: unknown } | undefined> | null | undefined)?.[META_KEY]
        if (w.archivingAt || mine?.key !== key) continue
        const recorded = typeof mine.head === 'string' ? mine.head : undefined
        const at = w.workspaceDirectory ? await deps.covers(w.workspaceDirectory, head).catch(() => undefined) : undefined
        const standsFor = at === undefined ? recorded : at ? head : `${recorded ?? 'unknown'} (checkout is behind)`
        found.push({ id: w.id, ...(standsFor !== undefined ? { head: standsFor } : {}) })
      }
      if (!page.pageInfo.hasMore || !page.pageInfo.nextCursor) break
      cursor = page.pageInfo.nextCursor
    }
    return found.find(w => w.head === head) ?? found[0]
  }

  // The live coordinator the key's workspace holds, by the labels it was made with (an agent whose snapshot names no workspace counts by its labels).
  async function coordinatorOf(api: ReviewApi, key: string, workspaceId: string) {
    const { entries } = await api.agents.list({ filter: { labels: { [KEY_LABEL]: key, [ROLE_LABEL]: COORDINATOR } } })
    return entries.find(({ agent }) => (agent.workspaceId === undefined || agent.workspaceId === workspaceId) && !agent.archivedAt && ALIVE.includes(agent.status))?.agent
  }

  // What the daemon holds for a key now, read and nothing else: its live workspace and, in it, a live coordinator. The one judgment `find` and a
  // failed press share, so what a press reports after a throw is what the next ask sees.
  async function settled(api: ReviewApi, key: string, head: string): Promise<FindOut> {
    const found = await findLive(api, key, head)
    if (found === undefined) return { kind: 'none' }
    const agent = await coordinatorOf(api, key, found.id)
    return agent === undefined ? { kind: 'no-coordinator', workspaceId: found.id } : { kind: 'opened', workspaceId: found.id, agentId: agent.id }
  }

  // A press whose daemon call threw: the answer is what the daemon holds now, with the error to say. A workspace stays when its coordinator
  // failed; a coordinator that registered is opened. Nothing is made or sent again here.
  async function afterThrow(api: ReviewApi, key: string, head: string, error: unknown): Promise<ReviewOut> {
    const text = message(error)
    const now = await settled(api, key, head).catch((): FindOut => ({ kind: 'none' }))
    if (now.kind === 'opened') return { outcome: 'opened', workspaceId: now.workspaceId, agentId: now.agentId, message: text }
    if (now.kind === 'no-coordinator') return { outcome: 'agent-failed', workspaceId: now.workspaceId, message: text }
    return { outcome: 'failed', message: text }
  }

  // The folders the repository could be worked in: the one repoPaths names, else the main checkouts of the workspaces that hold it.
  async function folders(api: ReviewApi, c: InboxConfig, repo: string, roots: string[]): Promise<string[]> {
    const named = mappedPath(repo, parseRepoPaths(c.repoPaths), deps.home)
    if (named !== undefined) return deps.exists(named) ? [await deps.real(named)] : []
    const { entries } = await api.workspaces.list({ page: { limit: 200 } })
    const dirs = [...new Set([...roots, ...entries.flatMap(w => (w.workspaceDirectory ? [w.workspaceDirectory] : []))])]
    const places = await deps.places(dirs)
    const mains = Object.values(places).filter(p => p.repos.some(r => r.toLowerCase() === repo.toLowerCase())).map(p => p.main)
    return Promise.all([...new Set(mains)].map(deps.real))
  }

  const agentOf = (workspaceId: string, launch: Launch, input: ReviewIn, key: string) => ({
    agentId: deps.uuid(),
    // No modeId: in a plan or default mode the coordinator would wait for approval at its first tool run; left out, Claude's own auto applies.
    config: { provider: launch.provider, ...(launch.thinkingOptionId ? { thinkingOptionId: launch.thinkingOptionId } : {}) },
    labels: { [KEY_LABEL]: key, [ROLE_LABEL]: COORDINATOR },
    prompt: withWorkspaceLine(input.prompt, workspaceId, input.url),
  })

  async function run(api: ReviewApi, input: ReviewIn, key: string): Promise<ReviewOut> {
    const c = await deps.config()
    const found = await findLive(api, key, input.head)
    const coordinatorId = found && (await coordinatorOf(api, key, found.id))?.id
    const facts: SpaceFacts | undefined = found && { workspaceId: found.id, ...(found.head !== undefined ? { head: found.head } : {}), ...(coordinatorId ? { coordinatorId } : {}) }
    const plan = planReview(input.head, facts)
    if (plan.kind === 'open') return { outcome: 'opened', workspaceId: plan.workspaceId, agentId: plan.agentId }
    if (plan.kind === 'stale') return { outcome: 'stale', workspaceId: plan.workspaceId }

    if (plan.kind === 'add-agent') {
      const launch = await deps.launch(api, c)
      if (launch === undefined) return { outcome: 'refused', reason: 'no-claude' }
      const agent = agentOf(plan.workspaceId, launch, input, key)
      try {
        await api.workspaces.ref(plan.workspaceId).agents.create(agent)
        return { outcome: 'added', workspaceId: plan.workspaceId, agentId: agent.agentId }
      } catch (error) {
        return afterThrow(api, key, input.head, error)
      }
    }

    const { projects } = await api.projects.list()
    const git = projects.filter(p => p.projectKind === 'git')
    const picked = pickProject(await folders(api, c, input.repo, git.map(p => p.projectRootPath)), await Promise.all(git.map(async p => ({ projectId: p.projectId, root: await deps.real(p.projectRootPath) }))))
    if (picked.kind === 'refused') return { outcome: 'refused', reason: picked.reason }
    // The daemon looks the PR number up in the repository gh takes for the project's folder, not in the card's: it has to be the same one.
    const root = git.find(p => p.projectId === picked.projectId)!.projectRootPath
    const theirs = await deps.defaultRepo(root)
    if ('error' in theirs) return { outcome: 'refused', reason: 'gh-failed', message: theirs.error }
    if (theirs.repo.toLowerCase() !== input.repo.toLowerCase()) return { outcome: 'refused', reason: 'other-repo' }
    const launch = await deps.launch(api, c)
    if (launch === undefined) return { outcome: 'refused', reason: 'no-claude' }
    const workspaceId = deps.workspaceId()
    const agent = agentOf(workspaceId, launch, input, key)
    try {
      await api.workspaces.create({
        workspaceId,
        // A new one for every press: the daemon ties a key to its request for good, so a workspace archived since would answer the old key.
        idempotencyKey: deps.uuid(),
        title: `review: pr${input.number}`,
        metadata: { [META_KEY]: { key, url: input.url, head: input.head } },
        source: { kind: 'worktree', projectId: picked.projectId, action: 'checkout', checkoutSource: { kind: 'change_request', number: input.number } },
        agent: { ...agent, cwd: root },
      })
      return { outcome: 'created', workspaceId, agentId: agent.agentId }
    } catch (error) {
      return afterThrow(api, key, input.head, error)
    }
  }

  // A press: the only way a workspace or a coordinator is made or sent to. Presses for one key share one run.
  const start = (api: ReviewApi, input: ReviewIn): Promise<ReviewOut> => {
    const key = reviewKey(input.repo, input.number)
    const going = running.get(key)
    if (going) return going
    const mine = run(api, input, key)
      .catch((error): ReviewOut => ({ outcome: 'failed', message: message(error) }))
      .finally(() => running.delete(key))
    running.set(key, mine)
    return mine
  }

  // The app asks this after an answer got lost (a timeout, a dropped connection), where asking `start` again would be a press nobody made.
  const find = async (api: ReviewApi, input: ReviewFind): Promise<FindOut> => {
    const key = reviewKey(input.repo, input.number)
    return running.has(key) ? { kind: 'creating' } : settled(api, key, input.head)
  }

  return { start, find }
}
