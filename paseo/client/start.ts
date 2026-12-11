import { useRpc } from '@getpaseo/plugin/client'
import { useToast } from '@getpaseo/plugin/client/ui'
import { useMutation } from '@tanstack/react-query'
import { useContext } from 'react'
import { reviewKey } from '../shared/reviewspace'
import type { ReviewFindOut, ReviewStartIn, ReviewStartOut } from '../shared/rpc'
import { reviewFindRpc, reviewStartRpc } from '../shared/rpc'
import { OpenerContext } from './fill'
import { useMessages } from './messages'

// A review button that opens a workspace on the PR with a Claude coordinator that starts the review itself. Every such button goes through
// this one hook: the server is the one place the workspace is made, and the app only opens what it answers with. Without a way to open
// an agent or a workspace the app shows nothing for the answer to go to, so the button is not offered (`available`).
// The refusals' words, by the key each has in the plugin's own translations.
const REFUSED = { 'no-folder': 'noFolder', 'no-project': 'noProject', 'many-projects': 'manyProjects', 'no-claude': 'noClaude', 'other-repo': 'otherRepo', 'gh-failed': 'ghFailed' } as const

export function useStartReview() {
  const { t } = useMessages()
  const toast = useToast()
  const start = useRpc(reviewStartRpc)
  const find = useRpc(reviewFindRpc)
  const opener = useContext(OpenerContext)
  const say = (out: ReviewStartOut, repo: string) => {
    const { workspaceId, agentId } = out
    switch (out.outcome) {
      case 'created':
      case 'opened':
      case 'added':
        if (agentId !== undefined) opener?.show(agentId)
        // An `opened` with a message is a press whose daemon call threw after its coordinator registered: shown, with the error.
        return out.message === undefined ? undefined : toast.show(t('review.openedFailed', { message: out.message }))
      case 'stale':
        if (workspaceId !== undefined) opener?.showWorkspace(workspaceId)
        return toast.show(t('review.stale'))
      case 'agent-failed':
        if (workspaceId !== undefined) opener?.showWorkspace(workspaceId)
        return toast.show(t('review.agentFailed', { message: out.message ?? '' }))
      case 'refused':
        return toast.show(t(`review.refused.${REFUSED[out.reason ?? 'no-folder']}`, { repo, message: out.message ?? '' }))
      case 'failed':
        return toast.show(t('review.failed', { message: out.message ?? '' }))
    }
  }
  // After an answer got lost: what the press left, read once. Nothing is made or sent from here.
  const sayFound = (out: ReviewFindOut) => {
    switch (out.kind) {
      case 'creating':
        return toast.show(t('review.creating'))
      case 'opened':
        return out.agentId === undefined ? undefined : opener?.show(out.agentId)
      case 'no-coordinator':
        if (out.workspaceId !== undefined) opener?.showWorkspace(out.workspaceId)
        return toast.show(t('review.noCoordinator'))
      case 'none':
        return toast.show(t('review.none'))
    }
  }
  const mutation = useMutation({
    // The server answers a known failure as an answer, so a call that throws here got no answer (a timeout while a repository's setup runs,
    // a dropped connection): what it did is unknown, and the app reads what is there instead of pressing again.
    mutationFn: async (input: ReviewStartIn) => {
      try {
        return { kind: 'start' as const, out: await start(input) }
      } catch {
        return { kind: 'found' as const, out: await find({ repo: input.repo, number: input.number, head: input.head }) }
      }
    },
    onSuccess: (result, input) => (result.kind === 'start' ? say(result.out, input.repo) : sayFound(result.out)),
    onError: error => toast.show(t('review.failed', { message: error instanceof Error ? error.message : String(error) })),
  })
  return {
    available: opener !== undefined,
    // The press of this card is under way: the button waits for it rather than asking again.
    busy: (repo: string, number: number) => mutation.isPending && mutation.variables !== undefined && reviewKey(mutation.variables.repo, mutation.variables.number) === reviewKey(repo, number),
    start: (input: ReviewStartIn) => mutation.mutate(input),
  }
}
