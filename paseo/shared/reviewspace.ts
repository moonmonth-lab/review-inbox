// A review the person starts from a card, as a workspace on the PR with a Claude coordinator in it. One review is one key, the repository and
// the number; the workspace's metadata holds it and the coordinator's labels name it, and everything that decides what a press does reads them.

// How a press can end. A refusal names why, for the app to say in its own words.
export const OUTCOMES = ['created', 'opened', 'added', 'stale', 'refused', 'agent-failed', 'failed'] as const
export const FINDS = ['creating', 'opened', 'no-coordinator', 'none'] as const
export const REFUSALS = ['no-folder', 'no-project', 'many-projects', 'no-claude', 'other-repo', 'gh-failed'] as const
export type ReviewOutcome = (typeof OUTCOMES)[number]
export type Refusal = (typeof REFUSALS)[number]

// The coordinator's labels and the workspace's metadata key, which the lookup and the creation both use.
export const KEY_LABEL = 'review-inbox'
export const ROLE_LABEL = 'role'
export const COORDINATOR = 'review-coordinator'
export const META_KEY = 'reviewInbox'

// The repository is lower case, as GitHub treats it, so a card and the workspace made for it agree on the key whatever case the list gave.
export const reviewKey = (repo: string, number: number) => `${repo.toLowerCase()}#${number}`

// The coordinator's model as Paseo takes it: `provider/model` and a thinking level its model offers.
export type Launch = { provider: string; thinkingOptionId?: string; modeId?: string }

// What is there for a key now: its live workspace, the head the review was started on, and its coordinator when one lives.
export type SpaceFacts = { workspaceId: string; head?: string; coordinatorId?: string }

export type ReviewPlan =
  | { kind: 'create' }
  | { kind: 'open'; workspaceId: string; agentId: string }
  | { kind: 'add-agent'; workspaceId: string }
  | { kind: 'stale'; workspaceId: string }

// What a press does with what is there. A workspace on another head is stale whatever its coordinator does: the person archives it and presses
// again. On this head, a live coordinator is opened and sent nothing; without one the person's new press adds one.
export function planReview(head: string, found: SpaceFacts | undefined): ReviewPlan {
  if (found === undefined) return { kind: 'create' }
  if (found.head !== head) return { kind: 'stale', workspaceId: found.workspaceId }
  return found.coordinatorId === undefined ? { kind: 'add-agent', workspaceId: found.workspaceId } : { kind: 'open', workspaceId: found.workspaceId, agentId: found.coordinatorId }
}

export type Picked = { kind: 'one'; projectId: string; root: string } | { kind: 'refused'; reason: Extract<Refusal, 'no-folder' | 'no-project' | 'many-projects'> }

const bare = (path: string) => path.replace(/[\\/]+$/, '')

// The one Paseo project that holds the repository: the folders it could be worked in (as real paths) against the projects' roots (also real).
// No folder, a folder no project has, or folders of more than one project is a refusal; nothing falls back to another folder.
export function pickProject(folders: readonly string[], projects: readonly { projectId: string; root: string }[]): Picked {
  if (folders.length === 0) return { kind: 'refused', reason: 'no-folder' }
  const at = new Set(folders.map(bare))
  const matched = projects.filter(p => at.has(bare(p.root)))
  const ids = new Set(matched.map(p => p.projectId))
  if (ids.size === 0) return { kind: 'refused', reason: 'no-project' }
  if (ids.size > 1) return { kind: 'refused', reason: 'many-projects' }
  return { kind: 'one', projectId: matched[0]!.projectId, root: matched[0]!.root }
}

// The request as the card words it, and a last fixed line that names the workspace, so the coordinator's paseo-review skill uses it
// rather than making another.
export const withWorkspaceLine = (request: string, workspaceId: string, url: string) =>
  `${request.trimEnd()}\n작업 공간: ${workspaceId} (paseo-review start.sh --pr ${url} --workspace ${workspaceId})`
