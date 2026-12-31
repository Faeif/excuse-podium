import type { ChatModels, CreatedStory } from '@ep/contracts'
import type { StoryChange, StoryTarget } from '@ep/contracts/story-tools'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'wouter'
import { BillingModals } from '../../components/BillingModals.tsx'
import { useCoinWallet } from '../../voice/useCoinWallet.ts'
import { ChatPanel } from '../story-chat/ChatPanel.tsx'
import { useChatModels } from '../story-chat/chatApi.ts'
import type { Idea } from '../story-chat/chatLog.ts'
import { type StoryChat, useStoryChat } from '../story-chat/useStoryChat.ts'
import { chosen, type HandTab, type moveTo, useStudioContext } from './studioContext.ts'
import { Thumb } from './Thumb.tsx'
import type { useStudio } from './useStudio.ts'

const TAB_OF: Record<StoryChange['part'], HandTab> = {
  story: 'cover',
  cast: 'cast',
  meter: 'meters',
  scene: 'scenes',
  thing: 'scenes',
  item: 'items',
  ending: 'endings',
  effect: 'scenes',
  rig: 'cast',
  widget: 'scenes',
  saga: 'scenes',
}
const placeOf = ({ part, id }: StoryTarget) => ({
  ...(part === 'scene' && { scene: id, line: 0 }),
  ...(part === 'thing' && { thing: id }),
  ...(part === 'item' && { item: id }),
  ...(part === 'cast' && { cast: id }),
  ...(part === 'ending' && { ending: id }),
  ...(part === 'effect' && { directing: 'effects' as const }),
})

interface StudioChatInput {
  studio: ReturnType<typeof useStudio>
  idea: Idea | null | undefined
  goTo: (to: Parameters<typeof moveTo>[1]) => void
  onDrawn: () => void
}

/** Lives as long as the studio, so the AI goes on while other tabs are open. */
export function useStudioChat({ studio, idea, goTo, onDrawn }: StudioChatInput) {
  const models = useChatModels()
  const offer = models === 'loading' || models === 'off' ? null : models
  const chat = useStoryChat({
    storyId: studio.saved?.id ?? 'new',
    story: studio.story,
    edit: studio.edit,
    onChange: (change) => goTo(placeOf(change)),
    onDrawn,
  })
  const waiting = useRef(idea)
  useEffect(() => {
    if (!offer || !waiting.current) return
    const order = waiting.current
    waiting.current = null
    void chat.send(order)
  })
  return { chat, offer }
}

function pictureOf({ cast, scenes }: CreatedStory, { part, id }: StoryChange) {
  const member = part === 'cast' && cast.find((one) => one.id === id)
  if (member) return <Thumb id={member.portrait} />
  const scene = part === 'scene' && scenes.find((one) => one.id === id)
  return scene ? <Thumb id={scene.backdrop} isPlace /> : null
}

/** The creator's coins, counted again after every answer. */
function useChatWallet(enabled: boolean, isWorking: boolean) {
  const { i18n } = useTranslation()
  const billing = useCoinWallet({
    enabled,
    playerToken: null,
    apiBase: '',
    defaultCurrency: i18n.language.startsWith('th') ? 'thb' : 'usd',
  })
  const { refreshWallet } = billing
  const wasWorking = useRef(isWorking)
  useEffect(() => {
    if (wasWorking.current && !isWorking) void refreshWallet()
    wasWorking.current = isWorking
  }, [isWorking, refreshWallet])
  return billing
}

interface StudioChatProps {
  chat: StoryChat
  offer: ChatModels
  signIn: string | null
  onPlay: () => void
  onPublishNow?: (() => void) | undefined
}

export function StudioChat(props: StudioChatProps) {
  const studio = useStudioContext()
  const { signIn, chat } = props
  const [, navigate] = useLocation()
  const billing = useChatWallet(signIn === null, chat.isWorking)
  const { story, edit, spot, goTo } = studio
  const { scene, member, ending } = chosen(studio)
  const targets = {
    cast: { only: { part: 'cast', id: member.id }, name: member.name },
    endings: { only: { part: 'ending', id: ending.id }, name: ending.title },
    scene: { only: { part: 'scene', id: scene.id }, name: scene.name },
  } as const
  return (
    <>
      <ChatPanel
        {...props}
        coins={billing.wallet && billing.wallet.aiTrialBalance + billing.wallet.paidBalance}
        playBonusCoins={billing.wallet?.promoBalance ?? 0}
        onTopUp={billing.openCoinShop}
        target={
          spot.hand === 'cast' || spot.hand === 'endings' ? targets[spot.hand] : targets.scene
        }
        isLatest={({ after }) => after === story}
        pictureOf={(change) => pictureOf(story, change)}
        onUndo={({ before }) => before && edit(() => before)}
        onShow={(change) => goTo({ tab: TAB_OF[change.part], ...placeOf(change) })}
      />
      {signIn === null && <BillingModals billing={billing} onSignIn={() => navigate('/login')} />}
    </>
  )
}
