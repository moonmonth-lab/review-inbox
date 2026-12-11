import { defineRpc, defineSubscription } from '@getpaseo/plugin'
import { z } from 'zod'
import type { Places } from './link'
import { FINDS, OUTCOMES, REFUSALS } from './reviewspace'
import type { InboxConfig } from './settings'
import type { Actions, Activity, AutoState, Capped, GroupResult, InboxItem, IssueItem, MyPr, Note, PermissionRequest, PostedReview, Settling } from './types'

// The fetched lists as the mod keeps them: the panel draws them with the mod's own rules from ./shared.
// They come from this plugin's own server, so they are typed here and not checked field by field.
export const inboxView = z.object({
  // empty: nothing fetched yet; error: the last fetch failed, and the lists are the last good ones.
  status: z.enum(['empty', 'loading', 'ready', 'error']),
  fetchedAt: z.number().nullable(),
  error: z.string().nullable(),
  items: z.custom<InboxItem[]>(),
  mine: z.custom<MyPr[]>(),
  issues: z.custom<IssueItem[]>(),
  capped: z.custom<Capped>(),
  // Each saved search's last results by its id, with the query they answer.
  groups: z.custom<Record<string, GroupResult>>(),
  // My GitHub notifications as last read, or why they could not be.
  activity: z.custom<Activity>(),
  // A notification's Done or Unsubscribe waiting out its Undo, and the reason one GitHub refused, by thread id.
  settling: z.record(z.string(), z.custom<Settling['kind']>()),
  settleErrors: z.record(z.string(), z.string()),
  // Each review request's auto-review line by card key; empty while auto review is off.
  auto: z.custom<Record<string, AutoState>>(),
  // Auto reviews started today, counted against the daily limit.
  autoToday: z.number().optional(),
  // Auto reviews posted by themselves and not checked yet, newest first: the Auto review done group.
  posted: z.custom<PostedReview[]>(),
  // Run requests waiting for my decision, oldest first.
  permissions: z.custom<PermissionRequest[]>(),
  // What I hid, by hide key, until the card changes.
  hidden: z.record(z.string(), z.string()),
  // My notes and snoozes, by the same key as a hide.
  notes: z.custom<Record<string, Note>>(),
  // The unchangedRerequests setting: what a request again on the very commit I reviewed does.
  unchanged: z.enum(['show', 'quiet', 'hide']),
  // The server sends a device notification for each new request; without it the app shows a toast.
  notifies: z.boolean(),
  // When the inbox was last closed, which marks the cards changed since; 0 before the first close.
  seenAt: z.number(),
  // Each listed repository's folder on the daemon machine by the repoPaths setting, null when the folder named is not there.
  folders: z.record(z.string(), z.string().nullable()),
  // The daemon machine's home folder, which a folder beside a card's button is named from as ~.
  home: z.string(),
  // The gh login a card's write goes out as, named on its confirm row; absent until read, or while no card has a write to offer.
  login: z.string().optional(),
})

export type InboxView = z.infer<typeof inboxView>

export const inboxRpc = defineRpc({ name: 'inbox.read', input: z.object({}), output: inboxView })

// The inbox was closed: cards changed from now on are marked, from its next open.
export const seenRpc = defineRpc({ name: 'inbox.seen', input: z.object({}), output: z.object({}) })

// Fetch now instead of at the next interval; returns at once, the panel sees the fetch through inbox.read.
export const refreshRpc = defineRpc({ name: 'inbox.refresh', input: z.object({}), output: z.object({}) })

// Hides one card under its hide key and value (the mod's rule for its kind); `show` instead brings back those cards, ending their hides and snoozes.
export const hideRpc = defineRpc({
  name: 'inbox.hide',
  input: z.object({ key: z.string().optional(), value: z.string().optional(), show: z.array(z.string()).optional() }),
  output: z.object({}),
})

// A card's note, by its hide key: `text` saved, keeping a snooze already set; `until` snoozes the card to that time or its news; `clear` drops
// note and snooze. `ok` is false when the notes cannot be read, or the card to snooze has left the lists.
export const noteRpc = defineRpc({
  name: 'inbox.note',
  input: z.object({ key: z.string(), text: z.string().optional(), until: z.number().int().positive().optional(), clear: z.boolean().optional() }),
  output: z.object({ ok: z.boolean() }),
})

// A press on a review card's auto review: a post, Discard or Review again of my pending review, or `run` for Try again and a start by hand.
// `sha` is the head the card showed; the server refuses the press when the PR or the job has moved on since. `message` says how it went.
export const autoRpc = defineRpc({
  name: 'inbox.auto',
  input: z.object({ key: z.string(), action: z.enum(['post-comment', 'post-approve', 'post-changes', 'discard', 'review-again', 'run']), sha: z.string() }),
  output: z.object({ ok: z.boolean(), message: z.string() }),
})

// A press of a card's Direct GitHub action, sent as the configured gh account; `key` is the card's, `sha` the head it showed, `undo` takes an
// Assign me back. The server refuses one the setting, the lists or GitHub's head have moved past since. `message` says how it went.
export const directRpc = defineRpc({
  name: 'inbox.direct',
  input: z.object({ key: z.string(), action: z.enum(['approve', 'ready', 'update-branch', 'rerun', 'assign']), sha: z.string().optional(), undo: z.boolean().optional() }),
  output: z.object({ ok: z.boolean(), message: z.string() }),
})

// My card buttons as actions.json holds them, read at each call so an edit shows without a restart, and where that file is on the daemon
// machine, for Add a button to name.
export const buttonsRpc = defineRpc({ name: 'inbox.buttons', input: z.object({}), output: z.object({ path: z.string(), actions: z.custom<Actions>() }) })

// Done or Unsubscribe on a notification: sent as the configured gh account once its Undo has run out, or with `undo` taken back before.
export const threadRpc = defineRpc({
  name: 'inbox.thread',
  input: z.object({ id: z.string(), action: z.enum(['done', 'unsubscribe']), undo: z.boolean().optional() }),
  output: z.object({}),
})

// Grant or Deny on run requests, one or all at once: each `sha` is the head its row showed, and a request whose head moved or that is no
// longer waiting is left as it is. `decided` counts the ones taken.
export const permissionRpc = defineRpc({
  name: 'inbox.permission',
  input: z.object({ decision: z.enum(['grant', 'deny']), requests: z.array(z.object({ key: z.string(), sha: z.string() })).min(1).max(200) }),
  output: z.object({ decided: z.number() }),
})

// Check all on Auto review done: the posted reviews it showed, by when each was posted, leave the group; one posted since stays.
export const autoCheckRpc = defineRpc({ name: 'inbox.auto-check', input: z.object({ ats: z.array(z.number()) }), output: z.object({}) })

// The GitHub repositories the Paseo workspace folders named hold, by their git remotes, and the main checkout each is a worktree of; a
// folder that holds none, or is not a git checkout, is left out.
export const placesRpc = defineRpc({
  name: 'inbox.places',
  input: z.object({ dirs: z.array(z.string().min(1).max(4096)).max(500) }),
  output: z.object({ places: z.custom<Places>() }),
})

// The skills installed for the person's Claude, named as the skills setting names them, for the settings screen's picker.
export const skillsRpc = defineRpc({
  name: 'inbox.skills',
  input: z.object({}),
  output: z.object({ skills: z.array(z.object({ name: z.string(), description: z.string() })) }),
})

// The accounts gh is signed in to on github.com, the active one marked, for the settings' account picker.
export const accountsRpc = defineRpc({
  name: 'inbox.accounts',
  input: z.object({}),
  output: z.object({ logins: z.array(z.object({ login: z.string(), active: z.boolean() })) }),
})

// The organizations the configured account belongs to, for the search scope's suggestions.
export const orgsRpc = defineRpc({ name: 'inbox.orgs', input: z.object({}), output: z.object({ orgs: z.array(z.string()) }) })

// Auto review was just turned on from the panel: `first` is true the first time ever, when the settings open by themselves.
export const autoSetupRpc = defineRpc({ name: 'inbox.auto-setup', input: z.object({}), output: z.object({ first: z.boolean() }) })

// A change to the settings the person's agent asked for, which only an app can save: each connected app is sent it to save as the settings
// screen saves, and answers with settingsAnswerRpc, `error` saying why Paseo refused it.
export const settingsWantSub = defineSubscription({
  name: 'inbox.settings-want',
  input: z.object({}),
  event: z.object({ id: z.string(), revision: z.string(), values: z.custom<InboxConfig>() }),
})
export const settingsAnswerRpc = defineRpc({ name: 'inbox.settings-answer', input: z.object({ id: z.string(), error: z.string().optional() }), output: z.object({}) })

// A press that opens a review workspace: the PR (`head` is the commit the card showed) and the request as the card words it. The server makes the
// workspace and its Claude coordinator, or says why it did not; `workspaceId` and `agentId` are what the app opens, `reason` a refusal's cause.
const reviewStartIn = z.object({
  repo: z.string().regex(/^[^/\s]+\/[^/\s]+$/),
  number: z.number().int().positive(),
  url: z.string().min(1).max(2048),
  head: z.string().min(1),
  prompt: z.string().min(1).max(20000),
})
const reviewStartOut = z.object({
  outcome: z.enum(OUTCOMES),
  workspaceId: z.string().optional(),
  agentId: z.string().optional(),
  reason: z.enum(REFUSALS).optional(),
  message: z.string().optional(),
})
export type ReviewStartIn = z.infer<typeof reviewStartIn>
export type ReviewStartOut = z.infer<typeof reviewStartOut>
export const reviewStartRpc = defineRpc({ name: 'inbox.review.start', input: reviewStartIn, output: reviewStartOut })

// What a press left, read and nothing else: asked once after an answer to a press got lost, never to make anything. `creating` is a run in
// progress; `no-coordinator` a workspace with no live coordinator in it; `opened` the coordinator to show.
const reviewFindIn = z.object({ repo: reviewStartIn.shape.repo, number: reviewStartIn.shape.number, head: reviewStartIn.shape.head })
const reviewFindOut = z.object({ kind: z.enum(FINDS), workspaceId: z.string().optional(), agentId: z.string().optional() })
export type ReviewFindIn = z.infer<typeof reviewFindIn>
export type ReviewFindOut = z.infer<typeof reviewFindOut>
export const reviewFindRpc = defineRpc({ name: 'inbox.review.find', input: reviewFindIn, output: reviewFindOut })
