import { useRpc } from '@getpaseo/plugin/client'
import { useToast } from '@getpaseo/plugin/client/ui'
import { useMutation } from '@tanstack/react-query'
import { useContext } from 'react'
import { reviewKey } from '../shared/reviewspace'
import type { ReviewStartIn, ReviewStartOut } from '../shared/rpc'
import { reviewStartRpc } from '../shared/rpc'
import { OpenerContext } from './fill'
import { useMessages } from './messages'

// A review button that opens a workspace on the PR with a Claude coordinator that starts the review itself. Every such button goes through
// this one hook: the server is the one place the workspace is made, and the app only opens what it answers with. Without a way to open
// an agent or a workspace the app shows nothing for the answer to go to, so the button is not offered (`available`).
// The refusals' words, by the key each has in the plugin's own translations.
const REFUSED = { 'no-folder': 'noFolder', 'no-project': 'noProject', 'many-projects': 'manyProjects', 'no-claude': 'noClaude', 'other-repo': 'otherRepo' } as const

export function useStartReview() {
  const { t } = useMessages()
  const toast = useToast()
  const start = useRpc(reviewStartRpc)
  const opener = useContext(OpenerContext)
  const say = (out: ReviewStartOut, input: ReviewStartIn) => {
    const { workspaceId, agentId } = out
    const repo = input.repo
    switch (out.outcome) {
      case 'created':
      case 'opened':
      case 'added':
        return agentId === undefined ? undefined : opener?.show(agentId)
      case 'stale':
        if (workspaceId !== undefined) opener?.showWorkspace(workspaceId)
        return toast.show(t('review.stale'))
      case 'agent-failed':
        if (workspaceId !== undefined) opener?.showWorkspace(workspaceId)
        return toast.show(t('review.agentFailed', { message: out.message ?? '' }))
      case 'refused':
        return toast.show(t(`review.refused.${REFUSED[out.reason ?? 'no-folder']}`, { repo }))
      case 'failed':
        return toast.show(t('review.failed', { message: out.message ?? '' }))
    }
  }
  const mutation = useMutation({
    // Making a workspace can outlast the app's wait for an answer (a repository's setup runs with it). The server keeps going and answers a
    // second ask for the same PR with the same run, or with what it made, so the app says so and asks once more instead of reporting a failure.
    mutationFn: async (input: ReviewStartIn) => {
      try {
        return await start(input)
      } catch {
        toast.show(t('review.slow'))
        return start(input)
      }
    },
    onSuccess: (out, input) => say(out, input),
    onError: error => toast.show(t('review.failed', { message: error instanceof Error ? error.message : String(error) })),
  })
  return {
    available: opener !== undefined,
    // The press of this card is under way: the button waits for it rather than asking again.
    busy: (repo: string, number: number) => mutation.isPending && mutation.variables !== undefined && reviewKey(mutation.variables.repo, mutation.variables.number) === reviewKey(repo, number),
    start: (input: ReviewStartIn) => mutation.mutate(input),
  }
}
