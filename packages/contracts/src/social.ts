import { z } from 'zod'
import { cleanSingleLineText } from './player.ts'
import { Slug } from './scenario.ts'

export const HANDLE_REGEX = /^[a-z0-9_]{3,24}$/
export const HandleSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(HANDLE_REGEX)
  .refine((v) => !v.startsWith('_') && !v.endsWith('_') && !v.includes('__'), {
    message: 'invalid handle format',
  })

export const RESERVED_HANDLES = new Set([
  'admin',
  'administrator',
  'root',
  'staff',
  'official',
  'support',
  'help',
  'mod',
  'moderator',
  'system',
  'security',
  'api',
  'app',
  'web',
  'me',
  'profile',
  'settings',
  'create',
  'studio',
  'episodes',
  'explore',
  'stories',
  'story',
  'inbox',
  'chat',
  'feed',
  'posts',
  'post',
  'rooms',
  'room',
  'club',
  'login',
  'signin',
  'signup',
  'logout',
  'auth',
  'billing',
  'terms',
  'privacy',
  'docs',
  'guide',
  'swipe',
  'trophies',
  'community',
  'review',
  'library',
  'connect',
  'director',
  'excusepodium',
  'excuse_podium',
  'ep',
  'stickman',
  'stickman_25d_lab',
  'pixel_arcade',
  'voxel_forge',
])

export function isReservedHandle(raw: string): boolean {
  return RESERVED_HANDLES.has(raw.trim().toLowerCase())
}

export const HandleCheckResponse = z
  .object({
    handle: z.string(),
    available: z.boolean(),
    reason: z.enum(['ok', 'invalid', 'reserved', 'taken']).optional(),
    suggestion: z.string().optional(),
  })
  .strict()
export type HandleCheckResponse = z.infer<typeof HandleCheckResponse>

export const CommentTargetKind = z.enum(['catalog', 'story', 'post'])
export type CommentTargetKind = z.infer<typeof CommentTargetKind>

export const SocialAuthorBadge = z
  .object({
    creatorId: z.uuid().nullable(),
    name: z.string(),
    handle: z.string().nullable(),
    face: z.string().nullable(),
    avatarAssetId: z.string().nullable(),
    frame: z.string().optional(),
    isCreator: z.boolean().optional(),
    endingsFound: z.number().int().min(0).optional(),
  })
  .strict()
export type SocialAuthorBadge = z.infer<typeof SocialAuthorBadge>

const SocialReplyItem = z
  .object({
    id: z.uuid(),
    targetKind: CommentTargetKind,
    targetId: z.string(),
    parentId: z.uuid().nullable(),
    author: SocialAuthorBadge,
    body: z.string(),
    isSpoiler: z.boolean(),
    isPinned: z.boolean(),
    heartsCount: z.number().int().min(0),
    repliesCount: z.number().int().min(0),
    isHearted: z.boolean(),
    isMine: z.boolean(),
    canModerate: z.boolean(),
    createdAt: z.string(),
  })
  .strict()

export const SocialCommentItem = SocialReplyItem.extend({
  replies: z.array(SocialReplyItem).optional(),
}).strict()
export type SocialCommentItem = z.infer<typeof SocialCommentItem>

export const CommentListResponse = z
  .object({
    comments: z.array(SocialCommentItem),
    total: z.number().int().min(0),
    nextCursor: z.string().nullable(),
  })
  .strict()
export type CommentListResponse = z.infer<typeof CommentListResponse>

export const CreateCommentRequest = z
  .object({
    targetKind: CommentTargetKind,
    targetId: z.string().trim().min(1).max(80),
    parentId: z.uuid().nullable().optional(),
    body: z.string().trim().min(1).max(600),
    isSpoiler: z.boolean().optional(),
  })
  .strict()
export type CreateCommentRequest = z.infer<typeof CreateCommentRequest>

export const PostKind = z.enum(['update', 'release', 'teaser', 'poll'])
export type PostKind = z.infer<typeof PostKind>

export const AttachedStoryCard = z
  .object({
    kind: z.enum(['catalog', 'story']),
    id: z.string(),
    title: z.string(),
    tagline: z.string().optional(),
    backdrop: z.string().optional(),
    href: z.string(),
  })
  .strict()
export type AttachedStoryCard = z.infer<typeof AttachedStoryCard>

export const CreatorPostItem = z
  .object({
    id: z.uuid(),
    creatorId: z.uuid(),
    author: SocialAuthorBadge,
    body: z.string(),
    kind: PostKind,
    mediaUrls: z.array(z.string()).max(2),
    attachedStory: AttachedStoryCard.nullable(),
    isPinned: z.boolean(),
    heartsCount: z.number().int().min(0),
    repliesCount: z.number().int().min(0),
    isHearted: z.boolean(),
    isMine: z.boolean(),
    createdAt: z.string(),
  })
  .strict()
export type CreatorPostItem = z.infer<typeof CreatorPostItem>

export const PostFeedResponse = z
  .object({
    posts: z.array(CreatorPostItem),
    nextCursor: z.string().nullable(),
  })
  .strict()
export type PostFeedResponse = z.infer<typeof PostFeedResponse>

export const CreatePostRequest = z
  .object({
    body: z.string().trim().min(1).max(500),
    kind: PostKind.default('update'),
    mediaAssetIds: z
      .array(z.string().regex(/^cas\.post-image\.[a-f0-9]{32}$/))
      .max(2)
      .optional(),
    attachedStoryKind: z.enum(['catalog', 'story']).nullable().optional(),
    attachedStoryId: Slug.nullable().optional(),
  })
  .strict()
export type CreatePostRequest = z.infer<typeof CreatePostRequest>

export const SocialReportRequest = z
  .object({
    targetKind: z.enum(['comment', 'post']),
    targetId: z.uuid(),
    reason: cleanSingleLineText(1, 60).default('spam'),
  })
  .strict()
export type SocialReportRequest = z.infer<typeof SocialReportRequest>

export const NotificationItem = z
  .object({
    id: z.uuid(),
    actorName: z.string(),
    actorHandle: z.string().nullable(),
    actorFace: z.string().nullable(),
    actorAvatarAssetId: z.string().nullable(),
    kind: z.enum(['comment', 'reply', 'heart', 'post_heart', 'follow']),
    targetUrl: z.string(),
    preview: z.string(),
    readAt: z.string().nullable(),
    createdAt: z.string(),
  })
  .strict()
export type NotificationItem = z.infer<typeof NotificationItem>

export const NotificationListResponse = z
  .object({
    notifications: z.array(NotificationItem),
    unreadCount: z.number().int().min(0),
  })
  .strict()
export type NotificationListResponse = z.infer<typeof NotificationListResponse>

export const CreatorLetterItem = z
  .object({
    id: z.uuid(),
    creatorId: z.uuid(),
    senderName: z.string(),
    body: z.string(),
    replyBody: z.string().nullable(),
    repliedAt: z.string().nullable(),
    isPublic: z.boolean(),
    isMine: z.boolean(),
    createdAt: z.string(),
  })
  .strict()
export type CreatorLetterItem = z.infer<typeof CreatorLetterItem>

export const CreateLetterRequest = z
  .object({
    body: z.string().trim().min(1).max(400),
  })
  .strict()
export type CreateLetterRequest = z.infer<typeof CreateLetterRequest>

export const ReplyLetterRequest = z
  .object({
    replyBody: z.string().trim().min(1).max(400),
    isPublic: z.boolean().default(true),
  })
  .strict()
export type ReplyLetterRequest = z.infer<typeof ReplyLetterRequest>

export const PlaylistStoryRef = z
  .object({
    kind: z.enum(['catalog', 'story']),
    id: z.string().trim().min(1).max(80),
    title: z.string(),
    backdrop: z.string().optional(),
    href: z.string(),
  })
  .strict()
export type PlaylistStoryRef = z.infer<typeof PlaylistStoryRef>

export const CreatorPlaylistItem = z
  .object({
    id: z.uuid(),
    creatorId: z.uuid(),
    title: z.string(),
    visibility: z.enum(['public', 'private']),
    itemsCount: z.number().int().min(0),
    previewBackdrops: z.array(z.string()).max(3),
    items: z.array(PlaylistStoryRef).optional(),
    isMine: z.boolean(),
    createdAt: z.string(),
  })
  .strict()
export type CreatorPlaylistItem = z.infer<typeof CreatorPlaylistItem>

export const CreatePlaylistRequest = z
  .object({
    title: cleanSingleLineText(1, 60),
    visibility: z.enum(['public', 'private']).default('public'),
    items: z
      .array(
        z
          .object({
            kind: z.enum(['catalog', 'story']),
            id: z.string().trim().min(1).max(80),
          })
          .strict(),
      )
      .max(30)
      .optional(),
  })
  .strict()
export type CreatePlaylistRequest = z.infer<typeof CreatePlaylistRequest>
