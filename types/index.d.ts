export type Impact = { text: string; warn: boolean }

// A line I wrote on a card, optionally snoozing it: away until `until`, or sooner on the news that ends a hide.
export type Note = {
  text: string
  savedAt: number
  until?: number
  // The card's hide mark when it was snoozed.
  mark?: string
}

// Shown beside a card's state: its labels, its comment count, and a PR's base when it is not the default branch.
export type CardDetails = {
  labels?: string[]
  comments?: number
  offBase?: string
}

export type InboxItem = CardDetails & {
  repo: string
  number: number
  title: string
  url: string
  headSha: string
  // When the head commit was made: what auto review's wait counts from, when GitHub gives it.
  headCommittedAt?: string
  author: string
  createdAt: string
  // Any activity on the PR; newer than the last close of the drawer marks the card.
  updatedAt?: string
  // The head branch, which a Paseo workspace that has it checked out is working on; left out when named like the base, as a fork's main.
  headRef?: string
  // When my review (or my team's) was last asked for: what the waiting days count from.
  requestedAt: string
  isDraft: boolean
  // The team my review was asked of; absent when it was asked of me directly.
  team?: string
  files: number
  additions: number
  deletions: number
  summary: string
  why: string
  impact: Impact[]
  // Failed summary attempts on this head commit; retried until it reaches the cap.
  summaryFailed?: number
  isRerequest: boolean
  reviewedSha?: string
  sinceLastReview?: string
  repliesSince?: number
  // The start of the PR's description, for search.
  body?: string
  // Opened by a GitHub App such as Dependabot; auto review leaves it alone.
  isBot?: true
}

export type Severity = 'blocker' | 'major' | 'minor' | 'nit'
export type Verdict = 'comment' | 'approve' | 'request-changes'
export type Finding = { severity: Severity; path: string; line: number; body: string }
// The reviewer's answer: the verdict it suggests, which I confirm on the card.
export type AutoResult = { verdict: Verdict; summary: string; findings: Finding[] }

// One PR's place in auto review at its head: when this machine first saw the head, and whether I asked for a run by hand.
export type AutoJob = {
  headSha: string
  firstSeenAt: number
  manual?: true
  // The head a person started by hand from the Paseo card, which lets the All tools setting apply to it; a new head has none.
  approvedHead?: string
  // Absent while it waits; a job that failed under the attempt limit goes back to waiting.
  // closed: posted or discarded from the card; this head is not reviewed again.
  // stale: my pending review is on an older commit with other content, `reviewId` on `staleFrom`.
  // permission: a reviewer held to reading asked to run code (the Paseo plugin's `permission`), and the review waits for my decision.
  status?: 'running' | 'done' | 'failed' | 'closed' | 'stale' | 'permission'
  // That request, kept from when it is made until the review that follows my decision finishes. `association` is the author's
  // author_association on the PR as GitHub gave it, empty when it could not be read.
  permission?: RunRequest & { association: string; askedAt: number; decision?: 'grant' | 'deny' }
  attempts?: number
  // The running review: its subagent, the session holding it and when that session last said so.
  agentId?: string
  runner?: string
  // That session's id, so every session can say whether the review runs in it or in which other. It counts only while its `runner` is still the job's:
  // an older release takes a run over without rewriting this.
  session?: { id: string; runner: string }
  heartbeatAt?: number
  startedAt?: number
  // The run folder, and the checkout whose worktree is in it.
  folder?: string
  checkout?: string
  contentKey?: string
  // My pending review on GitHub; without `result` it was there before this run.
  reviewId?: number
  result?: AutoResult
  tokens?: number
  // The first reviewer's answer and its tokens while a second reviewer checks it (autoReviewVerify).
  draft?: { result: AutoResult; tokens?: number }
  error?: string
  staleFrom?: string
  // The commit a review with the same content was moved from, with no model call.
  carriedFrom?: string
  // My 👀 on the PR while this machine reviews it, as its API path.
  lock?: string
  // Another machine of mine holds the 👀 since `since`; looked at again from `until`.
  elsewhere?: { since: number; until: number }
  // My pending review on the head before this one, kept so a rebase can carry it.
  prev?: { headSha: string; reviewId: number; contentKey?: string; result?: AutoResult }
}

// An auto review posted by itself, kept after its PR leaves the list so it is not missed, until Check all.
export type PostedReview = { repo: string; number: number; title: string; url: string; verdict: Verdict; at: number }

// Shared by every session on the machine, beside the inbox file.
export type AutoReviewFile = {
  // When a session first read the setting as on; requests older than this start only by hand.
  enabledAt?: number
  // The switch atop the Review tab: on or off as pressed, whatever the setting says after.
  switch?: { isOn: boolean }
  // The session that starts reviews, set when the switch turns them on or by auto-review-here; absent, any session does.
  reviewer?: string
  // When the switch first turned it on and put the setup request into the prompt; it is put there once.
  setupAt?: number
  // Reviews started on `day` (a local date), for the daily limit.
  day?: string
  started?: number
  jobs: Record<string, AutoJob>
  posted?: PostedReview[]
  // Paseo plugin only: when it first started with Auto review done; reviews posted before were never in a group to check.
  postedFrom?: number
}

// What a reviewer held to reading asks to run, in its own words: what to run, which finding it settles, and its findings so far.
export type RunRequest = { what: string; why: string; notes?: string }

// What a card's auto-review line says.
export type AutoState =
  | { kind: 'manual'; why: 'before' | 'too-big' }
  | { kind: 'settling'; startsAt: number }
  | { kind: 'capped' }
  | { kind: 'queued'; ahead: number }
  | { kind: 'running'; since: number; session?: string }
  | { kind: 'done'; result?: AutoResult; tokens?: number; reviewId?: number; carriedFrom?: string }
  | { kind: 'stale'; reviewId: number; from: string }
  | { kind: 'failed'; error: string }
  | { kind: 'permission' }

// How each reviewer stands on my PR: approved; a P0-P2 or change request I have not answered; asked again after
// a fix (their turn); fixed but not asked again (my turn); comments only; asked but not reviewed yet.
export type ReviewerMark = 'approved' | 'blocking' | 'rerequested' | 'fixed-not-asked' | 'commented' | 'requested'

// The one next step on my PR, picked by the order in docs/merge-rule.md.
export type MyPrNext =
  | { kind: 'draft' | 'queued' | 'conflict' | 'fix-ci' | 'update-branch' | 'merge' | 'merge-local' | 'merge-after-ci' }
  | { kind: 'answer-blocking' | 'answer-minor' | 'answer-bot' | 'resolve'; n: number }
  | { kind: 'rerequest' | 'wait'; who: string[] }

// My PR fact by fact, with whose turn it is and the next step.
export type MyPrAxes = {
  reviewers: { login: string; mark: ReviewerMark; severity?: 'P0' | 'P1' | 'P2' | 'changes' }[]
  // Unresolved threads I have not answered: P0-P2 from anyone, the rest from people, the rest from bots; and the ones I answered but did not resolve.
  threads: { blocking: number; minor: number; bot: number; resolveLeft: number }
  // fail-known: every failing check also fails on another PR of mine into the same base.
  ci: 'pass' | 'fail' | 'fail-known' | 'running' | 'none'
  // The newest run of each check that failed.
  failing: string[]
  merge: 'clean' | 'conflict' | 'behind' | 'unknown'
  door: 'one' | 'two' | null
  // The approver a one-way door waits for, when the settings name one.
  approver?: string
  // The approvals the merge rule asks for are in.
  ruleMet: boolean
  turn: 'me' | 'merge' | 'reviewer' | 'draft'
  next: MyPrNext
}

export type MyPr = CardDetails & {
  repo: string
  number: number
  title: string
  url: string
  createdAt: string
  updatedAt?: string
  // The head commit, which Update branch and Rerun failed CI act on.
  headSha?: string
  // GitHub's merge state is BEHIND: the base branch has commits the PR lacks.
  isBehind?: boolean
  ciPending: boolean
  // Reviews by others, bots included, left on the current head commit; a new push clears them.
  newReviews: { by: string; at: string; verdict?: 'approved' | 'changes' | 'commented'; body?: string }[]
  // Missing in a file from an older release.
  axes?: MyPrAxes
  body?: string
  branch?: string
  base?: string
}

// The next step a card hands to Claude: what blocks my PR, or starting on an issue assigned to me.
export type TaskKind = 'changes' | 'ci-failing' | 'conflict' | 'work'

// Why an issue or PR is in my issues tab.
export type IssueKind = 'assigned' | 'mention' | 'reference'

export type IssueItem = CardDetails & {
  kind: IssueKind
  repo: string
  number: number
  title: string
  url: string
  at: string
  // reference: who pointed at my item, and which of mine.
  by?: string
  target?: string
  body?: string
}

// My work holds my PRs and my issues; Browse holds the saved searches and the notifications.
export type Tab = 'review' | 'work' | 'browse'
// The order of the cards within a category; `default` is each list's own.
export type Sort = 'default' | 'updated' | 'size' | 'repo'

// A button of my own from actions.json, or a built-in one of the same shape; its prompt is a template filled from the card.
export type ButtonScope = 'review' | 'pr' | 'issue'
export type CardButton = {
  id: string
  name: string
  scope: ButtonScope
  prompt: string
  // `workspace`: on a review request, the button opens a workspace on the PR with a coordinator that gets the request, instead of filling a prompt.
  opens?: 'workspace'
  hidden?: boolean
}
// A search of my own from actions.json, or a built-in one of the same shape: one section of the Searches tab.
export type GroupScope = 'prs' | 'issues'
export type SearchGroup = {
  id: string
  name: string
  // GitHub search syntax; the scope's is:pr or is:issue is added unless it says which.
  query: string
  scope: GroupScope
  countInBand?: boolean
  hidden?: boolean
}
export type GroupHit = { repo: string; number: number; title: string; url: string; author: string; updatedAt: string }
// A group's last results, with the query they answer, so an edited group is fetched again rather than shown stale.
export type GroupResult = { query: string; count: number; hits: GroupHit[]; error?: string }

// A GitHub notification thread, its subject's page as `url`.
export type Thread = { id: string; repo: string; title: string; url: string; reason: string; updatedAt: string; unread: boolean }
export type Activity = {
  threads: Thread[]
  // Sent back as If-Modified-Since, so an unchanged list costs a 304.
  lastModified?: string
  // GitHub's X-Poll-Interval: no look before this.
  pollAfter?: number
  error?: string
  // GitHub refused the notifications (403 or 404).
  noAccess?: boolean
}
// Done or Unsubscribe pressed and not yet sent; `at` tells a later press from an undone one.
export type Settling = { kind: 'done' | 'unsubscribe'; at: number }

// A write to GitHub straight from a card, when Direct GitHub actions is on.
// The post and discard actions act on my pending auto review, and show whenever auto review is on.
export type DirectAction = 'approve' | 'ready' | 'update-branch' | 'rerun' | 'assign' | 'post-comment' | 'post-approve' | 'post-changes' | 'discard' | 'review-again'
// What the write names, as the card showed it: `sha` is the head I looked at, `reviewId` my pending review on it.
export type DirectTarget = { repo: string; number: number; title: string; sha?: string; reviewId?: number }
// A write others see, asked on the card before it is sent; `at` is the press that asked.
export type Confirming = { key: string; action: DirectAction; target: DirectTarget; at: number; login?: string }
// The last write from a card: `undo` while an Assign me can still be taken back.
export type DirectResult = { action: DirectAction; phase: 'sending' | 'done' | 'failed'; at: number; message?: string; undo?: boolean }

// An entry of actions.json left out, by its id or position, or the whole file.
export type ButtonError = { at: string; reason: 'file' | 'fields' | 'scope' | 'variables' | 'groupFields' | 'groupScope'; detail?: string }
export type Actions = { buttons: CardButton[]; groups: SearchGroup[]; errors: ButtonError[] }

// What one live session is on, shared with every other: its folder, branch and remotes, and the PRs its prompts linked to.
export type Presence = {
  at: number
  folder: string
  branch?: string
  // GitHub repositories of its remotes, as owner/name.
  remotes: string[]
  prs: string[]
  // The mod's release it runs; absent from releases before 0.12.0.
  version?: string
}

// The folder on this machine last seen holding each GitHub repository, as owner/name; shared by every session and account.
export type RepoPaths = Record<string, { path: string; at: number }>

// Shared by every session on the machine; whichever finds it stale fetches and rewrites it.
export type Capped = Partial<Record<'review' | 'mine' | 'issues', boolean>>

export type InboxFile = {
  items: InboxItem[]
  mine?: MyPr[]
  issues?: IssueItem[]
  // Tabs whose search had more results than one page holds.
  capped?: Capped
  // Search group results by group id.
  groups?: Record<string, GroupResult>
  activity?: Activity
  fetchedAt?: number
  // The claim of the session fetching right now, renewed while it works.
  fetchingSince?: number
  fetchingBy?: string
  // Set after a failed fetch: GitHub is retried sooner than a full refresh.
  retryAt?: number
  error?: string
}

export type InboxStatus = {
  kind: 'idle' | 'loading' | 'ready' | 'error'
  message?: string
  updatedAt?: number
}

declare module 'claude-code' {
  interface PluginState {
    'review-inbox': {
      items: InboxItem[]
      mine: MyPr[]
      issues: IssueItem[]
      capped: Capped
      status: InboxStatus
      hidden: Record<string, string>
      tab: Tab
      // Section ids folded shut, as `<tab>:<category>`.
      collapsed: string[]
      // Where each section's cards start, by section id, once Next moved it past the first card.
      pages: Record<string, number>
      notes: Record<string, Note>
      // What the search field holds; empty shows the tabs.
      query: string
      // The card parts turned off with Display, kept in display.json.
      display: ('summary' | 'why' | 'details' | 'checks' | 'author')[]
      // The card whose note is being written, or empty.
      editing: string
      // Every live session's entry, this one's included, keyed by session id.
      sessions: Record<string, Presence>
      repos: RepoPaths
      // The active tab shows only this session's repositories.
      onlyHere: boolean
      // The order chosen for the cards of every list.
      sort: Sort
      // The release this session last pressed Reload them all on, so a later release asks afresh.
      reloadAsked: string
      // A band count that just went down, shown in the success color for a moment.
      dropped: string[]
      // actions.json as last read: my buttons and search groups, and the entries left out.
      actions: Actions
      groups: Record<string, GroupResult>
      activity: Activity
      // Threads waiting out their Undo, by thread id, and the threads whose Done or Unsubscribe failed.
      settling: Record<string, Settling>
      settleErrors: Record<string, string>
      // The card whose row of buttons is open, or empty.
      more: string
      // The card open on a surface that folds cards to rows (desktop, editor, phone), or empty.
      opened: string
      // When the drawer was last closed, read as it opens; 0 before the first close marks nothing new.
      seenAt: number
      confirming: Confirming | null
      // By card key.
      directs: Record<string, DirectResult>
      added: string[]
      requested: string[]
      autoReview: AutoReviewFile
      // When the switch's warning was asked, while it shows.
      autoAsking: number | null
      // Whether the settings under the switch are open.
      autoSettings: boolean
      // The spinner's frame on the band's auto review line; moves only while a review runs.
      spin: number
    }
  }
}
