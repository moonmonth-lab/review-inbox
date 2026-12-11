import type { PluginHandlerContext, PluginServerContext } from '@getpaseo/plugin/server'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { paseoReviewer } from './server/agent'
import { claudeLaunch, modelResolver, offeredModels } from './server/models'
import { gh, ghEnv, git, gitOut } from './server/gh'
import { claudeAsk } from './server/ask'
import { createAnnouncer, type Notice } from './server/notify'
import { actionsPath, languageOf, loadActions, loadAuto, loadHidden, loadInbox, loadNotes, loadSeen, loadShown, loadStyle, clonesDir, runsDir, saveAuto, saveHidden, saveInbox, saveNotes, saveSeen, saveShown, saveStyle } from './server/store'
import { createDirect } from './server/direct'
import { createNotes } from './server/notes'
import { createPlaces } from './server/places'
import { createReviewSpace, realDeps } from './server/reviewspace'
import { createThreads } from './server/threads'
import { autoSettings, createAutoReview } from './server/review'
import { findSkill, listSkills } from './server/skills'
import { summarizer } from './server/summarize'
import { createSettingsBridge } from './server/setter'
import { createStyle } from './server/style'
import { createSync } from './server/sync'
import { settingTools, toolsFor } from './server/tools'
import { ghLogins } from './shared/pickers'
import { PASEO_ENV } from './shared/host'
import { UNDO_MS } from './shared/activity'
import { autoStates, inboxFacts, startedToday } from './shared/autoreview'
import { MESSAGES } from './shared/i18n'
import { parseActions } from './shared/actions'
import { searchGroups } from './shared/searches'
import { autoCheckRpc, autoRpc, autoSetupRpc, buttonsRpc, directRpc, hideRpc, inboxRpc, noteRpc, permissionRpc, placesRpc, refreshRpc, reviewFindRpc, reviewStartRpc, seenRpc, settingsAnswerRpc, settingsWantSub, skillsRpc, threadRpc, accountsRpc, orgsRpc } from './shared/rpc'
import { repoFolders } from './shared/sessions'
import { DEFAULT_CONFIG, type InboxConfig, inboxSettings } from './shared/settings'
import { learnedStyle } from './shared/style'
import { permissionsOf, postedOf, toView } from './shared/view'

// How often the plugin asks whether a fetch is due: the refresh interval setting and a failed fetch's retry decide.
const TICK_MS = 60_000

export default function contribute(server: PluginServerContext) {
  const settings = server.registerSettings(inboxSettings)
  const config = async (): Promise<InboxConfig> => {
    const read = await settings.read()
    return read.status === 'ready' ? read.values : DEFAULT_CONFIG
  }
  // The words the server writes, in the language setting's language, as the drawer has one language for everything.
  const mOf = (c: InboxConfig) => MESSAGES[languageOf(c)]
  // The saved searches from actions.json after the built-in ones, as the drawer runs them; their names are the panel's to draw.
  const groups = async () => searchGroups(MESSAGES.en, parseActions(await loadActions()).groups).groups
  // Once a week, after a fetch that read the lists whole, my own review comments teach the auto reviewer how I sound, as the drawer learns it.
  const learnStyle = createStyle({ gh, ask: claudeAsk, load: loadStyle, save: saveStyle, now: Date.now, language: languageOf })
  const { sync, isFetching } = createSync({ gh, env: user => ghEnv(gh, user), summarizer: (env, c) => summarizer(claudeAsk, gh, env, languageOf(c)), config, load: loadInbox, save: saveInbox, groups, timeout: c => mOf(c).status.timeout, now: Date.now, after: learnStyle })
  // Paseo 0.18 sends device notifications; on an older host the app shows a toast instead.
  const notifications = (server as { notifications?: { send(notice: Notice): Promise<unknown> } }).notifications
  const announcer = notifications && createAnnouncer({ shown: { load: loadShown, save: saveShown }, notes: loadNotes, send: n => notifications.send(n), m: mOf, now: Date.now })
  const fetch = (force: boolean) =>
    void sync(force)
      .then(async () => {
        if (announcer === undefined) return
        const c = await config()
        await announcer.announce(c, await loadInbox(c))
      })
      .catch(error => console.error('[review-inbox] fetch failed:', error))

  // The daemon's API reaches the plugin only inside a handler or hook; the first one keeps it for the reviewer.
  // shortcut: auto review waits for the first RPC or hook after the plugin starts; Paseo in use always sends one.
  let api: PluginHandlerContext['paseo'] | undefined
  const keep = (paseo: PluginHandlerContext['paseo']) => void (api ??= paseo)
  const review = createAutoReview({ gh, git, env: user => ghEnv(gh, user), config, loadInbox, loadAuto, saveAuto, runsDir: runsDir(), clonesDir: clonesDir(), reviewer: paseoReviewer(() => api), pickModel: modelResolver(() => api), skill: name => findSkill(name), now: Date.now, language: languageOf, style: async c => learnedStyle(await loadStyle(c)), ...(announcer ? { announce: announcer.reviewed } : {}) })
  const startReview = () => void review.tick().catch(error => console.error('[review-inbox] auto review failed:', error))
  const tick = () => {
    fetch(false)
    startReview()
  }
  // Who a card's write goes out as, read once per account; a failed read is tried again at the next.
  const logins = new Map<string, Promise<string>>()
  const loginOf = (c: InboxConfig) => {
    let login = logins.get(c.githubUser)
    if (login === undefined) {
      login = ghEnv(gh, c.githubUser).then(env => gh(['api', 'user', '--jq', '.login'], env)).then(text => text.trim())
      logins.set(c.githubUser, login)
      login.catch(() => logins.delete(c.githubUser))
    }
    return login
  }
  const direct = createDirect({ gh, env: user => ghEnv(gh, user), config, loadInbox, login: loginOf, language: languageOf })
  const notes = createNotes({ config, loadInbox, loadNotes, saveNotes, loadHidden, saveHidden, now: Date.now })
  const threads = createThreads({ gh, env: user => ghEnv(gh, user), config, loadInbox, hide: notes.hide, after: (ms, run) => { const timer = setTimeout(run, ms); return () => clearTimeout(timer) } })
  let isStopped = false

  // The drawer's settings tools for my agents: they read the settings here, and a change goes to an open app to save, as only an app can.
  const bridge = createSettingsBridge({ id: randomUUID, after: (ms, run) => { const timer = setTimeout(run, ms); return () => clearTimeout(timer) } })
  // Not async: a subscription whose handler's promise settles is closed.
  server.handle(settingsWantSub, (_, { push, signal }) => bridge.listen(push, signal))
  server.handle(settingsAnswerRpc, async ({ id, error }) => (bridge.answer(id, error), {}))
  const setup = settingTools(async () => {
    const state = await settings.read()
    return state.status === 'ready' ? state : { status: 'invalid', error: state.error }
  }, bridge.save, async () => {
    // Each part is a hint: one that cannot be read leaves its choices open rather than failing the tool.
    const [models, skills, inbox] = await Promise.all([
      api === undefined ? undefined : offeredModels(api).catch(() => undefined),
      listSkills().then(list => list.map(s => s.name), () => undefined),
      config().then(loadInbox).then(file => (file ? inboxFacts(file.items, Date.now()) : undefined), () => undefined),
    ])
    return { models, skills, inbox }
  })

  // Claude sessions Paseo opens carry the mark, so the review-inbox mod in them stops fetching.
  // An auto reviewer opened in its run folder gets the tool it answers with; my own agents get the settings tools.
  server.addHook('agent.open.before', async ({ request }, { paseo }) => {
    keep(paseo)
    const tools = toolsFor(request, setup)
    const marked = request.provider === 'claude' ? { ...request, env: { ...request.env, [PASEO_ENV]: '1' } } : request
    return tools.length > 0 ? { ...marked, tools: [...request.tools, ...tools] } : marked
  })
  server.addHook('agent.turn.after', async (_, { paseo }) => keep(paseo))

  server.handle(inboxRpc, async (_, { paseo }) => {
    keep(paseo)
    const c = await config()
    const file = await loadInbox(c)
    const now = Date.now()
    const jobs = (await loadAuto(c)) ?? { jobs: {} }
    const auto = autoStates(jobs, file?.items ?? [], autoSettings(c), now)
    // The repoPaths setting read where the folders are: on the daemon machine, with its home for ~.
    const repos = [...new Set([...(file?.items ?? []), ...(file?.mine ?? []), ...(file?.issues ?? [])].map(card => card.repo))]
    const folders = repoFolders(repos, c.repoPaths, homedir(), existsSync)
    const view = toView(file, isFetching(), { auto, autoToday: startedToday(jobs, now), posted: postedOf(jobs), permissions: permissionsOf(jobs, file?.items ?? []), hidden: await loadHidden(c), notes: (await loadNotes(c)) ?? {}, unchanged: c.unchangedRerequests, notifies: notifications !== undefined, seenAt: await loadSeen(c), folders, home: homedir(), ...threads.state() })
    const hasWrite = c.directActions || Object.values(auto).some(a => a.kind === 'stale' || (a.kind === 'done' && a.reviewId !== undefined))
    const login = hasWrite ? await loginOf(c).catch(() => undefined) : undefined
    return login === undefined ? view : { ...view, login }
  })
  // A card's press: a write to GitHub fetches the lists again, and a run asked for starts now rather than at the next tick.
  server.handle(autoRpc, async (input, { paseo }) => {
    keep(paseo)
    const out = await review.act(input)
    if (out.ok && input.action !== 'run') fetch(true)
    if (out.ok && (input.action === 'run' || input.action === 'review-again')) startReview()
    return out
  })
  // A card's Direct GitHub action: the lists are fetched again so the card moves, an Assign me only once its Undo is gone,
  // as the card would otherwise move to Assigned and take its Undo with it.
  server.handle(directRpc, async input => {
    const out = await direct(input)
    if (out.ok && !input.undo) {
      if (input.action === 'assign') setTimeout(() => isStopped || fetch(true), UNDO_MS)
      else fetch(true)
    }
    return out
  })
  // Hides one card, or brings back the cards Show hidden names.
  server.handle(hideRpc, async ({ key, value, show }) => {
    if (show !== undefined) await notes.show(show)
    else if (key !== undefined) await notes.hide(key, value ?? '')
    return {}
  })
  server.handle(noteRpc, input => notes.note(input))
  server.handle(threadRpc, async ({ id, action, undo }) => (undo ? threads.undo(id) : threads.press(id, action), {}))
  server.handle(buttonsRpc, async () => ({ path: actionsPath(), actions: parseActions(await loadActions()) }))
  // A workspace is matched to its repository by its git remotes, read on the daemon machine where its folder is.
  const places = createPlaces({ git: gitOut, home: homedir() })
  server.handle(placesRpc, async ({ dirs }) => ({ places: await places(dirs) }))
  // A review button that opens a workspace: the one place a review's workspace and coordinator are made, for the folders repoPaths names or the
  // workspaces' remotes show.
  const reviewSpace = createReviewSpace(realDeps({ config, places, launch: claudeLaunch }))
  server.handle(reviewStartRpc, async (input, { paseo }) => (keep(paseo), reviewSpace.start(paseo, input)))
  server.handle(reviewFindRpc, async (input, { paseo }) => (keep(paseo), reviewSpace.find(paseo, input)))
  server.handle(skillsRpc, async () => ({ skills: await listSkills() }))
  // shortcut: gh exits non-zero when any of its accounts fails, which lists none here and leaves the account as a text field; read stdout too if that shows.
  // A suggestion only: an account that cannot list its organizations suggests none.
  server.handle(orgsRpc, async () => {
    const c = await config()
    const out = await gh(['api', 'user/orgs', '--paginate', '--jq', '.[].login'], await ghEnv(gh, c.githubUser)).catch(() => '')
    return { orgs: out.split('\n').map(s => s.trim()).filter(Boolean) }
  })
  server.handle(accountsRpc, async () => ({ logins: ghLogins(await gh(['auth', 'status', '--json', 'hosts'], {}).catch(() => '')) }))
  server.handle(autoCheckRpc, async ({ ats }) => (await review.check(ats), {}))
  // Grant or Deny on run requests: the reviews that follow start through the queue at once.
  server.handle(permissionRpc, async ({ decision, requests }, { paseo }) => {
    keep(paseo)
    const out = await review.decide(decision, requests)
    if (out.decided > 0) startReview()
    return out
  })
  server.handle(autoSetupRpc, async () => ({ first: await review.setup() }))
  server.handle(seenRpc, async () => (await saveSeen(await config(), Date.now()), {}))
  server.handle(refreshRpc, async (_, { paseo }) => (keep(paseo), fetch(true), {}))

  // A changed account or scope reads its own file, fetched now; a notice with the same values changes nothing.
  const lists = (c: InboxConfig) => JSON.stringify([c.githubUser, c.scope])
  let seen: string | undefined
  // Auto review turned on or off, from the panel's switch or the settings: when it was turned on is kept, or forgotten.
  let wasOn: boolean | undefined
  const stopSettings = settings.subscribe(state => {
    const now = state.status === 'ready' ? lists(state.values) : undefined
    if (seen !== undefined && now !== undefined && now !== seen) fetch(true)
    seen = now ?? seen
    const isOn = state.status === 'ready' ? state.values.autoReview : undefined
    if (wasOn !== undefined && isOn !== undefined && isOn !== wasOn) void review.switched(isOn).catch(error => console.error('[review-inbox] auto review switch failed:', error))
    wasOn = isOn ?? wasOn
  })
  void config().then(c => ((seen ??= lists(c)), (wasOn ??= c.autoReview)))
  void review.startDone().catch(error => console.error('[review-inbox] auto review file failed:', error))
  const timer = setInterval(tick, TICK_MS)
  tick()

  return () => {
    clearInterval(timer)
    isStopped = true
    stopSettings()
    void threads.flush()
  }
}
