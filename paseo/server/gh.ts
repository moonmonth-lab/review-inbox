/// <reference types="node" />
import { execCommand, spawnProcess, terminateProcess } from '@getpaseo/plugin/server'
import { GH_MISSING, type Gh } from '../shared/fetch'

// The mod's limits: two minutes a call, and a search page cut by jq stays far under this.
const TIMEOUT_MS = 120_000
const MAX_OUTPUT = 64 * 1024 * 1024

// `gh` on the daemon's PATH; a failure throws gh's first stderr line, as the mod's does.
export const gh: Gh = (args, env, stdin) =>
  new Promise((resolve, reject) => {
    const child = spawnProcess('gh', args, { stdio: 'pipe', env: { ...process.env, ...env } })
    let out = ''
    let err = ''
    const fail = (message: string) => {
      clearTimeout(timer)
      void terminateProcess(child)
      reject(new Error(message))
    }
    const timer = setTimeout(() => fail(`gh ${args[0]} timed out`), TIMEOUT_MS)
    child.stdout.on('data', (chunk: Buffer) => {
      out += chunk.toString()
      if (out.length > MAX_OUTPUT) fail(`gh ${args[0]} output too large`)
    })
    child.stderr.on('data', (chunk: Buffer) => (err += chunk.toString()))
    child.on('error', error => fail(spawnFailure(error)))
    child.on('close', code => {
      clearTimeout(timer)
      if (code === 0) resolve(out)
      else reject(new Error(err.trim().split('\n')[0] || `gh ${args[0]} failed`))
    })
    child.stdin.end(stdin ?? '')
  })

// A gh that could not start: missing from PATH is setup, anything else is its own message.
export const spawnFailure = (error: Error & { code?: string }): string => (error.code === 'ENOENT' ? GH_MISSING : error.message)

// The account named in the settings, read through gh's own login; none named means gh's active one.
export const ghEnv = async (run: Gh, githubUser: string): Promise<Record<string, string>> =>
  githubUser ? { GH_TOKEN: (await run(['auth', 'token', '-u', githubUser], {})).trim() } : {}

// `git` on the daemon's PATH in `cwd`, under the same two minutes a call; false when it fails or cannot start.
export const git = (cwd: string, args: string[], env?: Record<string, string>) => execCommand('git', ['-C', cwd, ...args], { timeout: TIMEOUT_MS, ...(env ? { env: { ...process.env, ...env } } : {}) }).then(() => true, () => false)

// The GitHub repository gh takes as the folder's own, as the daemon reads it to find a PR by its number (gh repo view in the project's root),
// as owner/name; or why gh could not say, which is not the same as another repository.
export const defaultRepo = (cwd: string): Promise<{ repo: string } | { error: string }> =>
  execCommand('gh', ['repo', 'view', '--json', 'owner,name'], { cwd, timeout: TIMEOUT_MS }).then(
    out => {
      const view = JSON.parse(out.stdout) as { owner?: { login?: string }; name?: string }
      return view.owner?.login && view.name ? { repo: `${view.owner.login}/${view.name}` } : { error: 'gh repo view named no repository' }
    },
    (error: Error & { code?: string; stderr?: string }) => ({ error: error.code === 'ENOENT' ? GH_MISSING : (error.stderr ?? error.message).trim().split('\n')[0] || 'gh repo view failed' }),
  )

// Whether the checkout in `dir` is at or past `head`: true when its HEAD is that commit or holds it; false when it does not; undefined when
// the commit is not known there, so the caller falls back on what was recorded.
export async function covers(dir: string, head: string): Promise<boolean | undefined> {
  const now = await gitOut(dir, ['rev-parse', 'HEAD'])
  if (now === undefined) return undefined
  if (now === head) return true
  if (!(await git(dir, ['cat-file', '-e', `${head}^{commit}`]))) return undefined
  return git(dir, ['merge-base', '--is-ancestor', head, 'HEAD'])
}

// `git`'s output in `cwd`, trimmed; undefined when it fails or cannot start.
export const gitOut = (cwd: string, args: string[]) => execCommand('git', ['-C', cwd, ...args], { timeout: TIMEOUT_MS }).then(out => out.stdout.trim(), () => undefined)
