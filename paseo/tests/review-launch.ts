import assert from 'node:assert/strict'
import { test } from 'node:test'
import { claudeLaunch } from '../server/models'
import type { ReviewApi } from '../server/reviewspace'
import { DEFAULT_CONFIG, type InboxConfig } from '../shared/settings'

// The providers the daemon offers: each with its models, the first of them the default.
function daemon(offered: Record<string, string[]>, latest?: Record<string, unknown>) {
  return {
    agents: { list: async () => ({ entries: latest ? [{ agent: latest }] : [] }) },
    providers: {
      snapshot: async () => ({ entries: Object.keys(offered).map(provider => ({ provider, label: provider, enabled: true, status: 'ready' })) }),
      listModels: async (provider: string) => ({ models: (offered[provider] ?? []).map((id, n) => ({ id, label: id, isDefault: n === 0, thinkingOptions: [{ id: 'high', label: 'High' }] })) }),
      listUsage: async () => ({ providers: [] }),
    },
  } as unknown as ReviewApi
}
const config = (over: Partial<InboxConfig>): InboxConfig => ({ ...DEFAULT_CONFIG, ...over })

test('the coordinator is on auto the default Claude model, even where another provider is offered first', async () => {
  const api = daemon({ codex: ['gpt-5'], claude: ['claude-opus-5-5', 'claude-sonnet-5-5'] })
  assert.deepEqual(await claudeLaunch(api, config({})), { provider: 'claude/claude-opus-5-5' })
})

test('on auto with no Claude model offered there is no coordinator model, and no other provider stands in', async () => {
  assert.equal(await claudeLaunch(daemon({ codex: ['gpt-5'] }), config({})), undefined)
})

test('a model setting that is not one of Claude, or Claude but not offered now, gives no coordinator model', async () => {
  const api = daemon({ codex: ['gpt-5'], claude: ['claude-opus-5-5'] })
  assert.equal(await claudeLaunch(api, config({ agentModel: 'codex/gpt-5' })), undefined)
  assert.equal(await claudeLaunch(api, config({ agentModel: 'claude/claude-haiku-9' })), undefined)
})

test('a Claude model setting is the coordinator model, with its thinking level only when the model offers it', async () => {
  const api = daemon({ claude: ['claude-opus-5-5', 'claude-sonnet-5-5'] })
  assert.deepEqual(await claudeLaunch(api, config({ agentModel: 'claude/claude-sonnet-5-5', agentThinking: 'high' })), { provider: 'claude/claude-sonnet-5-5', thinkingOptionId: 'high' })
  assert.deepEqual(await claudeLaunch(api, config({ agentModel: 'claude/claude-sonnet-5-5', agentThinking: 'ultra' })), { provider: 'claude/claude-sonnet-5-5' })
})

test('on auto the coordinator follows my latest agent when it is a Claude agent, with its thinking level and mode, as the filled path does', async () => {
  const api = daemon({ claude: ['claude-opus-5-5', 'claude-sonnet-5-5'] }, { provider: 'claude', model: 'claude-sonnet-5-5', thinkingOptionId: 'high', currentModeId: 'bypassPermissions' })
  assert.deepEqual(await claudeLaunch(api, config({})), { provider: 'claude/claude-sonnet-5-5', thinkingOptionId: 'high', modeId: 'bypassPermissions' })
})

test('on auto a latest agent that is not Claude, or on a model no longer offered, is not followed: Claude default, no mode', async () => {
  assert.deepEqual(await claudeLaunch(daemon({ claude: ['claude-opus-5-5'], codex: ['gpt-5'] }, { provider: 'codex', model: 'gpt-5', currentModeId: 'full-access' }), config({})), { provider: 'claude/claude-opus-5-5' })
  assert.deepEqual(await claudeLaunch(daemon({ claude: ['claude-opus-5-5'] }, { provider: 'claude', model: 'claude-gone', currentModeId: 'plan' }), config({})), { provider: 'claude/claude-opus-5-5' })
})

test('a model named in the settings starts in no mode of my latest agent', async () => {
  const api = daemon({ claude: ['claude-opus-5-5'] }, { provider: 'claude', model: 'claude-opus-5-5', currentModeId: 'bypassPermissions' })
  assert.deepEqual(await claudeLaunch(api, config({ agentModel: 'claude/claude-opus-5-5' })), { provider: 'claude/claude-opus-5-5' })
})
