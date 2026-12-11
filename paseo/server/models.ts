import type { PluginHandlerContext } from '@getpaseo/plugin/server'
import { isClaude, isAuto, launchFor, type ModelChoice, modelChoices, type ProviderModel, resolvePick, resolveThinking, type Usage } from '../shared/models'
import type { Launch } from '../shared/reviewspace'
import type { InboxConfig } from '../shared/settings'

type PaseoApi = PluginHandlerContext['paseo']

export const notOffered = (provider: string) => `${provider} is not among the models the daemon offers now; pick another reviewer in the auto review settings`
export const noModel = 'no model the reviewer can run on is offered now: sign in to Claude or Codex in Paseo, or pick a reviewer in the auto review settings'

// The models the daemon offers now on its ready providers, as the settings screen lists them.
export async function offeredModels(api: PaseoApi): Promise<ModelChoice[]> {
  const { entries } = await api.providers.snapshot()
  const ready = entries.filter(e => e.enabled !== false && e.status === 'ready')
  const lists = await Promise.all(ready.map(e => api.providers.listModels(e.provider).then(r => [e.provider, (r.models ?? []) as ProviderModel[]] as const, () => [e.provider, []] as const)))
  return modelChoices(ready, Object.fromEntries(lists))
}

// The reviewer's provider/model as it stands when a review starts, on a provider that can be held to reading: Claude or Codex.
// `auto` takes the default model of a provider with usage left, Claude first.
export const modelResolver =
  (paseo: () => PaseoApi | undefined) =>
  async (wanted: string): Promise<string> => {
    const api = paseo()
    if (api === undefined) throw new Error('Paseo is not connected yet')
    // Usage is a hint: a daemon that cannot report it leaves every provider in.
    const [choices, usage] = await Promise.all([
      offeredModels(api),
      api.providers.listUsage().then(
        r => Object.fromEntries(r.providers.map(p => [p.providerId, p.windows])) as Usage,
        () => ({}) as Usage,
      ),
    ])
    const { choice, auto } = resolvePick(wanted, choices, usage, c => c.lockable, ['claude'])
    if (choice === undefined) throw new Error(auto ? noModel : notOffered(wanted))
    return choice.value
  }

// The coordinator of a review workspace, started as the filled path's agent is (launchFor): on a Claude model setting, that model; on auto, my
// latest agent's model, thinking level and mode when it is a Claude agent on a model still offered, else Claude's default with usage left.
// Undefined when no Claude model is offered, or the setting names one that is not: the review is not started on another provider.
export async function claudeLaunch(api: PaseoApi, c: InboxConfig): Promise<Launch | undefined> {
  const [choices, usage, latest] = await Promise.all([
    offeredModels(api),
    api.providers.listUsage().then(
      r => Object.fromEntries(r.providers.map(p => [p.providerId, p.windows])) as Usage,
      () => ({}) as Usage,
    ),
    isAuto(c.agentModel) ? api.agents.list({ sort: [{ key: 'updated_at', direction: 'desc' }], page: { limit: 1 } }).then(r => r.entries[0]?.agent, () => undefined) : undefined,
  ])
  const { choice } = resolvePick(c.agentModel, choices, usage, ch => isClaude(ch.provider), ['claude'])
  if (choice === undefined) return undefined
  const follows = latest && isClaude(latest.provider) && latest.model && choices.some(ch => ch.value === `${latest.provider}/${latest.model}`) ? latest : undefined
  const launch = launchFor({ model: c.agentModel, thinking: c.agentThinking }, follows, choice.value)
  const thinking = isAuto(c.agentModel) ? launch.thinkingOptionId : resolveThinking(c.agentThinking, choice)
  return { provider: launch.provider, ...(thinking ? { thinkingOptionId: thinking } : {}), ...(launch.modeId ? { modeId: launch.modeId } : {}) }
}
