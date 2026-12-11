import { type PluginSurfaceProps, useSettings } from '@getpaseo/plugin/client'
import { Icon, Loading, Modal, SettingsAction, SettingsCard, SettingsInput, SettingsRow, SettingsSection, SettingsSelect, SettingsSwitch } from '@getpaseo/plugin/client/ui'
import { type ReactNode, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { builtInButtons, crowdedScopes, errorText, mergeById, VARIABLES } from '../shared/actions'
import type { Language } from '../shared/i18n'
import { isAuto, type ModelChoice, pickAuto } from '../shared/models'
import { DAILY_CHOICES, DEFAULT_CONFIG, type InboxConfig, inboxSettings, LANGUAGE_CHOICES, REFRESH_CHOICES, SETTLE_CHOICES, TURN_CHOICES } from '../shared/settings'
import { SETTING_TOOLS } from '../shared/setup'
import { SEVERITIES } from '../shared/autoreview'
import { linesAsRules, rulesAsLines } from '../shared/pickers'
import { onNewLine, OpenerContext, RelayContext, useFill, useOpener } from './fill'
import { useButtons } from './inbox'
import { useMessages } from './messages'
import { ModelPicker } from './model-picker'
import { ConditionsRow } from './conditions-picker'
import { AccountRow, FoldersRow, SeverityRow, SkillsRow, TextAreaRow } from './setting-pickers'
import { useModelChoices } from './models'

type ModelKey = 'reviewer' | 'manualReviewer' | 'agentModel'

// The languages by their own names, as the panel's language list reads.
const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', ko: '한국어', ja: '日本語', 'zh-CN': '简体中文', 'zh-TW': '繁體中文', es: 'Español', 'pt-BR': 'Português (Brasil)', de: 'Deutsch', fr: 'Français' }
type TextKey = 'defaultSearch' | 'githubUser' | 'instructions' | 'severityNames' | 'repoPaths' | 'ruleFiles'

// What Advanced holds, folded until opened: its header counts the ones moved off their default, so a change there is never out of sight.
const ADVANCED = ['reviewScope', 'defaultSearch', 'refreshMinutes', 'unchangedRerequests', 'repoPaths', 'settleMinutes', 'severityNames', 'ruleFiles', 'large', 'backlog', 'maxTurns'] as const

// In the order the inbox is set up and used: what the list reads, auto review (its options only while it is on), what cards and
// new agents do, then Advanced folded. A choice or a switch applies at once; text fields wait for their section's Save, which shows
// only while a field there is changed, as Paseo's field reports each keystroke and a half-typed scope or account would start a fetch.
// With no agent on screen, Set up with Claude and the add buttons hand their request to the inbox's screen (`relay`), which opens an
// agent for it, as a card's buttons do: Paseo gives the settings screen no navigation of its own.
export function InboxSettings({ theme, host, layout, navigation, relay }: PluginSurfaceProps & { relay?: (text: string) => void }) {
  return (
    <RelayContext.Provider value={relay}>
      <OpenerContext.Provider value={useOpener(navigation)}>
        <Settings theme={theme} host={host} layout={layout} />
      </OpenerContext.Provider>
    </RelayContext.Provider>
  )
}

function Settings({ theme, host, layout }: Pick<PluginSurfaceProps, 'theme' | 'host' | 'layout'>) {
  const { m, t } = useMessages()
  const c = theme.colors
  const state = useSettings(inboxSettings)
  const fill = useFill()
  const models = useModelChoices()
  const [picking, setPicking] = useState<ModelKey>()
  const [askingSkip, setAskingSkip] = useState(false)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [draft, setDraft] = useState<Partial<Record<TextKey, string>>>({})
  if (state.status === 'loading') return <Loading />
  if (state.status !== 'ready') return <Text style={{ color: c.statusDanger }}>{state.error}</Text>
  const v = state.values
  const text = (key: TextKey) => (draft[key] ?? v[key]).trim()
  const next: InboxConfig = { ...v, ...Object.fromEntries((Object.keys(draft) as TextKey[]).map(key => [key, text(key)])) }
  const set = (key: TextKey) => (value: string) => setDraft(d => ({ ...d, [key]: value }))
  const apply = <K extends keyof InboxConfig>(key: K) => (value: InboxConfig[K]) => void state.save({ ...v, [key]: value }, state.revision)
  // A choice as the drawer's select shows it: the default marked so.
  const options = <T,>(choices: readonly T[], fallback: T, label: (value: T) => string = String) =>
    choices.map(value => ({ value: String(value), label: value === fallback ? m.auto.byDefault(label(value)) : label(value) }))
  const number = (key: 'refreshMinutes' | 'settleMinutes' | 'maxTurns') => (value: string) => apply(key)(Number(value))
  const input = (key: TextKey, label: string, hint: string, placeholder?: string) => (
    // From the draft when there is one, so a field Advanced folded away comes back as I left it.
    <SettingsInput label={label} hint={hint} initialValue={draft[key] ?? v[key]} placeholder={placeholder} onChangeText={set(key)} />
  )
  // Save under a section's fields, only while one of them differs from what is saved; it saves every changed field at once.
  const saveRow = (keys: readonly TextKey[]) =>
    keys.some(key => draft[key] !== undefined && text(key) !== v[key]) ? (
      <SettingsAction label={t('settings.unsaved')} hint={t('settings.saveHint')} actionLabel={t('settings.save')} error={state.saveError}
        disabled={state.saving} onPress={() => void state.save(next, state.revision).then(ok => ok && setDraft({}))} />
    ) : null
  // A small button in a section's header or a row, as the drawer's secondary buttons.
  const small = (label: string, onPress: () => void, icon?: string) => (
    <Pressable key={label} accessibilityRole="button" onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 28, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: c.border }}>
      {icon ? <Icon name={icon} size={13} color={c.foregroundMuted} /> : null}
      <Text style={{ color: c.foreground, fontSize: 12 }}>{label}</Text>
    </Pressable>
  )
  // A caption over a group of rows inside Advanced.
  const caption = (label: string) => <Text style={{ color: c.foregroundMuted, fontSize: 12, fontWeight: '600', paddingHorizontal: 4, paddingTop: 4 }}>{label}</Text>
  // Each model setting: which models it takes (with why not), what its auto stands for, and its thinking field.
  const listed = models.data?.choices ?? []
  const usage = models.data?.usage ?? {}
  const kinds = {
    reviewer: { thinking: 'reviewerThinking', allowed: (choice: ModelChoice) => choice.lockable, blocked: t('picker.notLockable'), why: t('picker.autoWhyAny') },
    manualReviewer: { thinking: 'manualReviewerThinking', allowed: (choice: ModelChoice) => choice.lockable, blocked: t('picker.notLockable'), why: t('picker.autoWhyAny') },
    agentModel: { thinking: 'agentThinking', allowed: () => true, blocked: '', why: t('picker.autoWhyAgent') },
  } as const
  // A model setting's row: what it runs on now, auto naming its pick, and Change opening the picker.
  const modelRow = (key: ModelKey, label: string, hint: string) => {
    const kind = kinds[key]
    const auto = pickAuto(listed, usage, kind.allowed, ['claude'])
    const value = v[key]
    const choice = listed.find(option => option.value === value)
    const level = choice?.thinking.find(o => o.id === v[kind.thinking])?.label
    const now = isAuto(value) ? t('picker.autoName', { name: auto.choice?.label ?? '…' }) : choice ? [choice.label, level].filter(Boolean).join(' · ') : t('picker.missing', { name: value })
    return (
      <SettingsRow label={label} hint={hint}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${now}, ${t('picker.change')}`} onPress={() => setPicking(key)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: c.border }}>
          <Text style={{ color: !isAuto(value) && !choice && !models.isLoading ? c.statusWarning : c.foreground, fontSize: 13 }} numberOfLines={1}>{now}</Text>
          <Icon name="ChevronRight" size={14} color={c.foregroundMuted} />
        </Pressable>
        <ModelPicker c={c} compact={false} title={label} open={picking === key} onClose={() => setPicking(undefined)} models={models.data} value={value} thinking={v[kind.thinking]}
          allowed={kind.allowed} blocked={kind.blocked} autoWhy={kind.why} autoPick={auto.choice} skipped={auto.skipped}
          onApply={(model, thinking) => void state.save({ ...v, [key]: model, [kind.thinking]: thinking }, state.revision)} />
      </SettingsRow>
    )
  }
  const changed = ADVANCED.filter(key => JSON.stringify(v[key]) !== JSON.stringify(DEFAULT_CONFIG[key])).length
  return (
    <>
      <SettingsSection title={t('settings.title')}>
        <SettingsCard>
          <AccountRow value={v.githubUser} onSave={apply('githubUser')} fallback={input('githubUser', t('settings.account'), t('settings.accountHint'))} />
          <ConditionsRow c={c} compact={layout.compact} label={t('settings.scope')} hint={t('settings.scopeHint')} value={v.scope} onSave={apply('scope')} />
          <SettingsSelect label={t('settings.language')} hint={t('settings.languageHint')} value={v.language}
            options={options(LANGUAGE_CHOICES, DEFAULT_CONFIG.language, value => (value === 'auto' ? value : LANGUAGE_NAMES[value]))} onValueChange={apply('language')} />
          {saveRow(['githubUser'])}
        </SettingsCard>
      </SettingsSection>
      {/* The drawer's Set up with Claude: the agent on screen goes through these settings with me and saves what I choose. */}
      <SettingsSection title={t('settings.auto')} trailing={small(m.auto.setupWithClaude, () => fill(d => onNewLine(d, m.prompt.autoSetup(SETTING_TOOLS.list, SETTING_TOOLS.set))), 'Sparkles')}>
        <SettingsCard>
          <SettingsSwitch label={t('settings.autoOn')} hint={t('settings.autoHint')} value={v.autoReview} onValueChange={apply('autoReview')} />
          {/* Off, no review runs at all, a card's own included, so the rest waits until it is on. */}
          {v.autoReview ? (
            <>
              {modelRow('reviewer', t('settings.reviewer'), t('settings.reviewerHint'))}
              {modelRow('manualReviewer', t('picker.manualReviewer'), t('picker.manualReviewerHint'))}
              <SettingsSelect label={t('settings.post')} hint={t('settings.postHint')} value={v.post}
                options={[{ value: 'pending', label: t('settings.postPending') }, { value: 'comment', label: t('settings.postComment') }, { value: 'verdict', label: t('settings.postVerdict') }]}
                onValueChange={apply('post')} />
              <SettingsSelect label={t('settings.daily')} value={String(v.daily)}
                options={options(DAILY_CHOICES, DEFAULT_CONFIG.daily, value => (value === null ? t('status.noLimit') : String(value)))}
                onValueChange={value => apply('daily')(value === 'null' ? null : Number(value))} />
              <SettingsSelect label={m.auto.settingNames.autoReviewTools} hint={t('settings.toolsHint')} value={v.tools}
                options={[{ value: 'read', label: t('settings.toolsRead') }, { value: 'all', label: t('settings.toolsAll') }]}
                onValueChange={value => apply('tools')(value as InboxConfig['tools'])} />
              {/* Only a review with every tool asks for approval, so the switch shows only while one can run. A run that asks nothing runs
                  any command a pull request brings, so it is turned on only after I agree; off goes at once. */}
              {v.tools !== 'read' ? (
                <SettingsSwitch label={t('settings.skipApprovals')} hint={t('settings.skipApprovalsHint')} value={v.skipApprovals}
                  onValueChange={on => (on ? setAskingSkip(true) : apply('skipApprovals')(false))} />
              ) : null}
              <SettingsSwitch label={t('settings.verify')} hint={t('settings.verifyHint')} value={v.verify} onValueChange={apply('verify')} />
              {/* Keyed by the saved text, so a change an agent saves shows here; typing changes only the draft. */}
              <TextAreaRow key={v.instructions} c={c} label={t('settings.instructions')} hint={t('settings.instructionsHint')} initialValue={draft.instructions ?? v.instructions} onChangeText={set('instructions')} />
              {saveRow(['instructions'])}
            </>
          ) : null}
        </SettingsCard>
        <Confirm c={c} open={askingSkip} onClose={() => setAskingSkip(false)} onAgree={() => (setAskingSkip(false), apply('skipApprovals')(true))}
          title={t('skip.title')} lead={t('skip.lead')} undo={t('skip.undo')}
          points={[['Terminal', t('skip.runs')], ['Globe', t('skip.network')], ['ShieldAlert', t('skip.steer')]]} />
      </SettingsSection>
      <SettingsSection title={t('settings.agentSection')}>
        <SettingsCard>
          <SettingsSwitch label={t('settings.directActions')} hint={t('settings.directActionsHint')} value={v.directActions} onValueChange={apply('directActions')} />
          {modelRow('agentModel', t('settings.agentModel'), t('settings.agentModelHint'))}
          <SettingsSelect label={t('settings.reviewOpens')} hint={t('settings.reviewOpensHint')} value={v.reviewOpens}
            options={[{ value: 'composer', label: t('settings.reviewOpensComposer') }, { value: 'workspace', label: t('settings.reviewOpensWorkspace') }]}
            onValueChange={apply('reviewOpens')} />
          <SkillsRow c={c} compact={layout.compact} value={v.skills} onSave={apply('skills')} />
          {/* A folder picked here saves at once and drops a typed draft of the rules, which would otherwise save over it. */}
          <FoldersRow c={c} compact={layout.compact} hostId={host.id} value={v.repoPaths}
            onSave={text => void state.save({ ...v, repoPaths: text }, state.revision).then(ok => ok && setDraft(({ repoPaths: _, ...rest }) => rest))} />
          <ButtonsRow small={small} />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title={t('settings.advanced')} trailing={small(showAdvanced ? t('settings.advancedHide') : t('settings.advancedShow'), () => setShowAdvanced(open => !open), showAdvanced ? 'ChevronUp' : 'ChevronDown')}>
        {!showAdvanced ? (
          <SettingsCard>
            <SettingsRow label={t('settings.advancedHint')} hint={changed > 0 ? t('settings.advancedChanged', { count: changed }) : undefined} />
          </SettingsCard>
        ) : (
          <View style={{ gap: 8 }}>
            {caption(t('settings.listGroup'))}
            <SettingsCard>
              <ConditionsRow c={c} compact={layout.compact} label={t('settings.reviewScope')} hint={t('settings.reviewScopeHint')} value={v.reviewScope} onSave={apply('reviewScope')} />
              {input('defaultSearch', t('settings.defaultSearch'), t('settings.defaultSearchHint'), 'acme/api')}
              <SettingsSelect label={t('settings.refreshMinutes')} hint={t('settings.refreshMinutesHint')} value={String(v.refreshMinutes)}
                options={options(REFRESH_CHOICES, DEFAULT_CONFIG.refreshMinutes)} onValueChange={number('refreshMinutes')} />
              <SettingsSelect label={t('settings.unchanged')} hint={t('settings.unchangedHint')} value={v.unchangedRerequests}
                options={[{ value: 'show', label: t('settings.unchangedShow') }, { value: 'quiet', label: t('settings.unchangedQuiet') }, { value: 'hide', label: t('settings.unchangedHide') }]}
                onValueChange={apply('unchangedRerequests')} />
              {/* Keyed by the saved rules, so a folder picked above shows here at once. */}
              <TextAreaRow key={v.repoPaths} c={c} label={t('pick.rules')} hint={t('pick.rulesHint')} initialValue={rulesAsLines(draft.repoPaths ?? v.repoPaths)} placeholder={'my-org/*=~/code/*\nacme/api=~/work/api'}
                onChangeText={lines => set('repoPaths')(linesAsRules(lines))} />
              {saveRow(['defaultSearch', 'repoPaths'])}
            </SettingsCard>
            {caption(t('settings.autoGroup'))}
            <SettingsCard>
              <SettingsSelect label={t('settings.settle')} hint={t('settings.settleHint')} value={String(v.settleMinutes)} options={options(SETTLE_CHOICES, DEFAULT_CONFIG.settleMinutes)} onValueChange={number('settleMinutes')} />
              <SettingsSwitch label={m.auto.settingNames.autoReviewLarge} hint={m.auto.settingHelp.autoReviewLarge} value={v.large} onValueChange={apply('large')} />
              <SettingsSwitch label={m.auto.settingNames.autoReviewBacklog} hint={m.auto.settingHelp.autoReviewBacklog} value={v.backlog} onValueChange={apply('backlog')} />
              <SettingsSelect label={m.auto.settingNames.autoReviewMaxTurns} hint={m.auto.settingHelp.autoReviewMaxTurns} value={String(v.maxTurns)}
                options={options(TURN_CHOICES, DEFAULT_CONFIG.maxTurns)} onValueChange={number('maxTurns')} />
              <SeverityRow key={v.severityNames} c={c} label={t('settings.severityNames')} hint={t('settings.severityNamesHint')} initialValue={draft.severityNames ?? v.severityNames}
                fallback={SEVERITIES.map(s => m.auto.severities[s])} onChangeText={set('severityNames')} />
              {/* One file a line, saved as the setting's comma-separated list. */}
              <TextAreaRow key={v.ruleFiles} c={c} label={t('settings.ruleFiles')} hint={t('settings.ruleFilesHint')} initialValue={rulesAsLines(draft.ruleFiles ?? v.ruleFiles)}
                placeholder="~/.claude/CLAUDE.md" onChangeText={lines => set('ruleFiles')(linesAsRules(lines))} />
              {saveRow(['severityNames', 'ruleFiles'])}
            </SettingsCard>
          </View>
        )}
      </SettingsSection>
    </>
  )
}

// A setting that lets a pull request run commands here, asked before it is set: what it lets a pull request do and how to undo it.
function Confirm({ c, open, onClose, onAgree, title, lead, points, undo }: {
  c: PluginSurfaceProps['theme']['colors']
  open: boolean
  onClose: () => void
  onAgree: () => void
  title: string
  lead: string
  points: [icon: string, text: string][]
  undo: string
}) {
  const { m, t } = useMessages()
  const point = (icon: string, text: string) => (
    <View key={icon} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
      <Icon name={icon} size={14} color={c.statusWarning} />
      <Text style={{ flex: 1, color: c.foreground, fontSize: 12, lineHeight: 18 }}>{text}</Text>
    </View>
  )
  const button = (label: string, main: boolean, onPress: () => void) => (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={{ minHeight: 32, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 8, borderWidth: main ? 0 : 1, borderColor: c.border, backgroundColor: main ? c.statusDanger : 'transparent' }}>
      <Text style={{ color: main ? c.accentForeground : c.foreground, fontSize: 12, fontWeight: main ? '600' : '400' }}>{label}</Text>
    </Pressable>
  )
  return (
    <Modal title={title} open={open} onOpenChange={next => (next ? undefined : onClose())}>
      <Modal.Content contentContainerStyle={{ padding: 16, gap: 12 }}>
        <Text style={{ color: c.foreground, fontSize: 13, lineHeight: 19 }}>{lead}</Text>
        <View style={{ gap: 8 }}>{points.map(([icon, text]) => point(icon, text))}</View>
        <Text style={{ color: c.foregroundMuted, fontSize: 12, lineHeight: 18 }}>{undo}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
          {button(m.direct.cancel, false, onClose)}
          {button(t('skip.agree'), true, onAgree)}
        </View>
      </Modal.Content>
    </Modal>
  )
}

// The drawer's /review-inbox buttons as one row: where my buttons file is on the daemon machine, what it holds, each entry left out
// with its reason, and Add a button and Add a saved search, which ask the agent on screen to write one with me.
function ButtonsRow({ small }: { small: (label: string, onPress: () => void, icon?: string) => ReactNode }) {
  const { m, t } = useMessages()
  const buttons = useButtons()
  const fill = useFill()
  if (buttons.data === undefined) {
    return buttons.isPending ? <Loading /> : <SettingsRow label={t('buttons.title')} error={t('buttons.failed', { message: buttons.error instanceof Error ? buttons.error.message : String(buttons.error) })} />
  }
  const { path, actions } = buttons.data
  const isEmpty = actions.buttons.length + actions.groups.length + actions.errors.length === 0
  const problems = [
    ...actions.errors.map(error => errorText(error, m)),
    ...crowdedScopes(mergeById(builtInButtons(m), actions.buttons)).map(([scope, n]) => m.buttons.tooMany(n, m.buttons.scopes[scope])),
  ]
  return (
    <SettingsRow label={t('buttons.title')} hint={`${isEmpty ? m.buttons.none : m.buttons.counts(actions.buttons.length, actions.groups.length)}\n${m.buttons.file(path)}`} error={problems.length > 0 ? problems.join('\n') : null}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {small(t('buttons.add'), () => fill(d => onNewLine(d, m.prompt.addButton(path, VARIABLES.join(', ')))), 'Plus')}
        {small(t('buttons.addSearch'), () => fill(d => onNewLine(d, m.prompt.addGroup(path))), 'Plus')}
      </View>
    </SettingsRow>
  )
}
