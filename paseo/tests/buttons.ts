import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buttonPrompts, cardButtons, crowdedScopes, issueVars, parseActions, prVars, reviewVars } from '../shared/actions'
import { MESSAGES } from '../shared/i18n'
import { parseReviewSkills, reviewPrompts } from '../shared/inbox'
import { DEFAULT_CONFIG, fromV1, inboxSettings } from '../shared/settings'
import type { InboxItem, IssueItem, MyPr } from '../shared/types'

const m = MESSAGES.en
const item = (n: number, over: Partial<InboxItem> = {}): InboxItem => ({
  repo: 'o/r', number: n, title: `PR ${n}`, url: `https://github.com/o/r/pull/${n}`, headSha: `head${n}`, author: 'ann', createdAt: '2026-11-01T00:00:00Z',
  requestedAt: '2026-11-01T00:00:00Z', isDraft: false, files: 1, additions: 1, deletions: 0, summary: '', why: '', impact: [], isRerequest: false, ...over,
})
const pr: MyPr = { repo: 'o/r', number: 7, title: 'Mine', url: 'https://github.com/o/r/pull/7', headSha: 'h7', branch: 'fix', base: 'main', createdAt: '2026-11-01T00:00:00Z', ciPending: false, newReviews: [] }
const issue: IssueItem = { kind: 'assigned', repo: 'o/i', number: 3, title: 'Bug', url: 'https://github.com/o/i/issues/3', at: '2026-11-02T00:00:00Z' }

test('a card offers the built-in buttons of its kind with mine merged in by id, and a hidden one left out', () => {
  const own = parseActions(JSON.stringify({ buttons: [
    { id: 'test-plan', name: 'Test plan', scope: 'review', prompt: 'Write a test plan for {{.PrUrl}}.' },
    { id: 'draft-approval', scope: 'review', hidden: true },
    { id: 'triage', name: 'Triage', scope: 'issue', prompt: 'Triage {{.IssueUrl}}.' },
  ] }))
  assert.deepEqual(cardButtons(m, own, 'review').map(b => b.name), ['Summarize risks', 'Explain this diff', 'Test plan'])
  assert.deepEqual(cardButtons(m, own, 'pr').map(b => b.name), ['Draft reply to reviewer', 'Investigate CI failure'])
  assert.deepEqual(cardButtons(m, own, 'issue').map(b => b.name), ['Triage'])
  // Without a file of mine, the built-in ones are shown.
  assert.deepEqual(cardButtons(m, parseActions(undefined), 'issue'), [])
})

test("a button fills in its card's values, one request per line after the draft, and a request the draft already holds is not added again", () => {
  const prompt = 'repo={{.RepoName}} pr={{.PrNumber}} {{.PrUrl}} title={{.PrTitle}} by={{.Author}} head={{.HeadRefName}} base={{.BaseRefName}} issue={{.IssueNumber}} {{.IssueTitle}} {{.IssueUrl}} path={{.RepoPath}}'
  const filled = (vars: ReturnType<typeof reviewVars>) => buttonPrompts('', [{ prompt, vars }])
  assert.equal(filled(reviewVars(item(5))), 'repo=o/r pr=5 https://github.com/o/r/pull/5 title=PR 5 by=ann head= base= issue=   path=\n')
  assert.equal(filled(prVars(pr)), 'repo=o/r pr=7 https://github.com/o/r/pull/7 title=Mine by= head=fix base=main issue=   path=\n')
  assert.equal(filled(issueVars(issue)), 'repo=o/i pr=  title= by= head= base= issue=3 Bug https://github.com/o/i/issues/3 path=\n')

  const risks = cardButtons(m, parseActions(undefined), 'review')[0]!
  const once = buttonPrompts('Hi', [{ prompt: risks.prompt, vars: reviewVars(item(5)) }])
  assert.match(once, /^\nSummarize the risks in https:\/\/github\.com\/o\/r\/pull\/5:/)
  assert.ok(once.endsWith('\n'))
  assert.equal(buttonPrompts(`Hi${once}`, [{ prompt: risks.prompt, vars: reviewVars(item(5)) }]), '')
})

test('All actions adds the request for every card in the order given, each once', () => {
  const risks = cardButtons(m, parseActions(undefined), 'review')[0]!
  const presses = [item(1), item(2), item(1)].map(i => ({ prompt: risks.prompt, vars: reviewVars(i) }))
  const lines = buttonPrompts('', presses).trimEnd().split('\n')
  assert.equal(lines.length, 2)
  assert.match(lines[0]!, /pull\/1:/)
  assert.match(lines[1]!, /pull\/2:/)
})

test('a kind of card with more than 20 buttons is named, so the warning can say which row is crowded', () => {
  const many = Array.from({ length: 19 }, (_, i) => ({ id: `b${i}`, name: `B${i}`, scope: 'review', prompt: 'x' }))
  const own = parseActions(JSON.stringify({ buttons: many }))
  assert.deepEqual(crowdedScopes(cardButtons(m, own, 'review')), [['review', 22]])
  assert.deepEqual(crowdedScopes(cardButtons(m, own, 'pr')), [])
})

test('Review with Claude names the review skills auto reviews also load, typed with their slash or not, and asks plainly by default', () => {
  assert.equal(DEFAULT_CONFIG.skills, '')
  assert.equal(reviewPrompts('', [item(5)], m, {}, parseReviewSkills(DEFAULT_CONFIG.skills)), 'Review https://github.com/o/r/pull/5.\n')
  const set = inboxSettings.schema.parse({ skills: ' /my-review ' })
  assert.equal(reviewPrompts('', [item(5), item(6)], m, {}, parseReviewSkills(set.skills)), 'Review https://github.com/o/r/pull/5 with the /my-review skill.\nReview https://github.com/o/r/pull/6 with the /my-review skill.\n')
  assert.equal(parseReviewSkills('review-playbook, /plugin:check,'), 'review-playbook, /plugin:check')
})

test('a review skill stored before the two skill settings were one moves into the review skills only when those were empty', () => {
  assert.deepEqual(fromV1({ reviewSkill: '/my-review', skills: '' }), { skills: 'my-review' })
  assert.deepEqual(fromV1({ reviewSkill: 'my-review', skills: 'playbook', motion: 'off' }), { skills: 'playbook', motion: 'off' })
  assert.equal(inboxSettings.schema.parse(fromV1({ reviewSkill: 'my-review', motion: 'off' })).skills, 'my-review')
})

test('a button of mine that says opens workspace keeps that, a hidden one stays hidden with it dropped, and any other value is not a way to open a workspace', () => {
  const own = parseActions(JSON.stringify({ buttons: [
    { id: 'ws', name: 'Review in a workspace', scope: 'review', prompt: 'Review {{.PrUrl}}.', opens: 'workspace' },
    { id: 'plain', name: 'Plain', scope: 'review', prompt: 'Look at {{.PrUrl}}.' },
    { id: 'typo', name: 'Typo', scope: 'review', prompt: 'Look at {{.PrUrl}}.', opens: 'workspce' },
    { id: 'draft-approval', scope: 'review', hidden: true, opens: 'workspace' },
  ] }))
  assert.deepEqual(own.errors, [])
  assert.deepEqual(own.buttons.map(b => [b.id, b.opens]), [['ws', 'workspace'], ['plain', undefined], ['typo', undefined], ['draft-approval', undefined]])
  assert.equal('opens' in own.buttons[1]!, false)
  assert.deepEqual(cardButtons(m, own, 'review').map(b => b.name), ['Summarize risks', 'Explain this diff', 'Review in a workspace', 'Plain', 'Typo'])
  assert.equal(cardButtons(m, own, 'review').find(b => b.id === 'ws')?.opens, 'workspace')
})
