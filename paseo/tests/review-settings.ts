import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_CONFIG, inboxSettings } from '../shared/settings'

test('the review button fills the prompt unless the setting is workspace, and a value it does not know reads as fill', () => {
  assert.equal(DEFAULT_CONFIG.reviewOpens, 'composer')
  assert.equal(inboxSettings.schema.parse({ reviewOpens: 'workspace' }).reviewOpens, 'workspace')
  assert.equal(inboxSettings.schema.parse({ reviewOpens: 'later release' }).reviewOpens, 'composer')
})
