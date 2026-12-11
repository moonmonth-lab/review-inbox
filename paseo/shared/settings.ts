import { defineSettings } from '@getpaseo/plugin'
import { z } from 'zod'
import { LANGUAGES } from './i18n'
import { AUTO } from './models'

// The drawer's fixed choices. A stored value that is not one of them reads as the default, as the drawer's /config only offers these.
export const REFRESH_CHOICES = [5, 10, 15, 30, 60] as const
export const TURN_CHOICES = [40, 60, 80, 120] as const
// null has no limit, the drawer's `unlimited`.
export const DAILY_CHOICES = [3, 5, 10, 20, null] as const
export const SETTLE_CHOICES = [0, 10, 30, 60, 120] as const
// The drawer's autoReviewModel choices, as the Paseo provider/model each runs on.
export const REVIEWERS = { sonnet: 'claude/claude-sonnet-5-5', opus: 'claude/claude-opus-5-5' } as const
export const REVIEW_OPENS = ['composer', 'workspace'] as const
export const LANGUAGE_CHOICES = ['auto', ...LANGUAGES] as const
const oneOf = <T extends string | number | null>(choices: readonly T[], fallback: T) =>
  z.custom<T>(value => (choices as readonly unknown[]).includes(value)).catch(fallback)

// The skills setting as names: comma-separated, a leading slash dropped, each once.
export const skillNames = (text: string) => [...new Set(text.split(',').map(s => s.trim().replace(/^\/+/, '')).filter(Boolean))]

// Version 1 had a separate reviewSkill for Review with Claude; it now shares skills, so a stored one moves there when skills was empty.
export function fromV1(values: unknown): unknown {
  if (typeof values !== 'object' || values === null) return values
  const { reviewSkill, ...rest } = values as Record<string, unknown>
  const skills = typeof rest.skills === 'string' ? rest.skills.trim() : ''
  const named = typeof reviewSkill === 'string' ? reviewSkill.trim().replace(/^\/+/, '') : ''
  return skills === '' && named !== '' ? { ...rest, skills: named } : rest
}

// The mod's options under the same meaning: the search qualifiers every list adds, the gh account to
// read GitHub as (empty: gh's active account), and auto review's switch, reviewer, daily limit, wait, skills,
// what a finished review becomes, the second reviewer, my own words to the reviewer and the severity names.
export const inboxSettings = defineSettings({
  id: 'inbox',
  scope: 'host',
  version: 2,
  migrate: (values, from) => (from < 2 ? fromV1(values) : values),
  schema: z.object({
    scope: z.string().default(''),
    // The mod's reviewScope: more qualifiers for the review requests alone.
    reviewScope: z.string().default(''),
    // The mod's defaultSearch: the text the desk's search box starts with each time the inbox's screen opens.
    defaultSearch: z.string().default(''),
    githubUser: z.string().default(''),
    // The mod's language: what summaries, the review style and auto reviews are written in; auto follows Claude Code's language, then the locale.
    language: oneOf(LANGUAGE_CHOICES, 'auto'),
    autoReview: z.boolean().default(false),
    // The reviewer of a review that starts by itself, as Paseo's provider/model, a Claude model, or auto: a Claude default with usage left.
    // A model it does not offer is refused by name when a review starts.
    reviewer: z.string().regex(/^(auto|[^/]+\/.+)$/).catch(AUTO),
    // Its thinking level, one its model offers; empty keeps the model's own, and auto always does.
    reviewerThinking: z.string().default(''),
    // The reviewer of a review I started from the card for its head: any model that can be held to reading, Codex too, or auto.
    manualReviewer: z.string().regex(/^(auto|[^/]+\/.+)$/).catch(AUTO),
    manualReviewerThinking: z.string().default(''),
    // The agent opened for a request no open agent can take, as provider/model; auto (or empty) starts it as my latest agent runs.
    agentModel: z.string().default(AUTO),
    agentThinking: z.string().default(''),
    // Reviews started a day; null has no limit.
    daily: oneOf<number | null>(DAILY_CHOICES, 5),
    settleMinutes: oneOf<number>(SETTLE_CHOICES, 30),
    // Review skills, comma-separated: auto reviews copy them into the run folder, and Review with Claude names them in its request.
    skills: z.string().default(''),
    // The mod's autoReviewPost: my pending review, posted as a comment, or posted with the verdict it suggests.
    post: z.enum(['pending', 'comment', 'verdict']).default('pending'),
    // The mod's autoReviewVerify: a second reviewer checks a draft's findings against the code before it is stored.
    verify: z.boolean().default(false),
    instructions: z.string().default(''),
    // The mod's autoReviewLarge and autoReviewBacklog: PRs past the size limits, and requests from before auto review was on, start by themselves.
    large: z.boolean().default(true),
    backlog: z.boolean().default(true),
    // The mod's autoReviewMaxTurns: the turns the reviewer may take before it must answer.
    maxTurns: oneOf<number>(TURN_CHOICES, 40),
    // The mod's autoReviewTools: read holds the reviewer to the run folder's files; all starts it with the person's own setup for a review
    // started from the card for its head. A review that starts by itself always reads only. A stored always, every tool for every review,
    // which earlier releases offered, reads as all: the nearest choice left, never one that quietly takes away what I chose.
    tools: z.preprocess(value => (value === 'always' ? 'all' : value), z.enum(['read', 'all']).default('read')),
    // A run with every tool starts in the mode that asks nothing (Claude bypassPermissions, Codex full-access), set only once I agree;
    // off, it asks, and with nobody to answer, only what my own settings already allow runs.
    skipApprovals: z.boolean().default(false),
    // Four names, blocker to nit, comma-separated; empty keeps the language's own.
    severityNames: z.string().default(''),
    // Rule files on this machine, comma-separated (~ is my home), copied into each auto review's run folder for the reviewer to hold the change to.
    ruleFiles: z.string().default(''),
    // The mod's unchangedRerequests: a request again on the very commit I reviewed.
    unchangedRerequests: z.enum(['show', 'quiet', 'hide']).default('show'),
    // The mod's directActions: cards get buttons that write to GitHub themselves, as the gh account above.
    directActions: z.boolean().default(false),
    // The mod's refreshMinutes: minutes between fetches from GitHub, one of 5, 10, 15, 30 or 60.
    refreshMinutes: oneOf<number>(REFRESH_CHOICES, 10),
    // The mod's repoPaths: where work on each repository happens, `owner/repo=path` or `owner/*=path/*`, comma-separated; read through parseRepoPaths.
    repoPaths: z.string().default(''),
    // What a review request's Review with Claude does: fill the prompt of the agent on screen (composer), or open a workspace on the PR with a
    // Claude coordinator that starts the review itself (workspace). A value a later release adds reads as composer.
    reviewOpens: oneOf<'composer' | 'workspace'>(REVIEW_OPENS, 'composer'),
    // The card parts I turned off with the panel's display button; read through parseHidden, so a later release's part never fails the settings.
    hidden: z.array(z.string()).default([]),
  }),
})

export type InboxConfig = z.output<typeof inboxSettings.schema>
export const DEFAULT_CONFIG: InboxConfig = inboxSettings.schema.parse({})
