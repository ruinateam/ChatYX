import type { ReplyThread } from "~/types/replyThread";

/**
 * The platform-neutral chat model.
 *
 * This module is the single source of truth for the shape every chat adapter
 * produces and every renderer consumes. It is type-only and dependency-free
 * (apart from `replyThread`), so services, features, components and utilities
 * can all depend on it without depending on each other.
 */

export type ChatPlatform = "twitch" | "youtube" | "kick";

export type TwitchEventType =
  | "first-message"
  | "raid"
  | "subscription"
  | "watch-streak"
  | "highlighted-message"
  | "reward"
  | "power-up"
  | "announcement";

export type TwitchEvent = {
  type: TwitchEventType;
  label: string;
  detail?: string;
  level?: string;
  count?: number;
  points?: number;
  color?: string;
};

export type ChatGif = {
  start: number;
  end: number;
  id: string;
  url: string;
};

/** Minimal shape the renderer needs from an emote; the service type extends it. */
export type ChatEmote = {
  id: string;
  name: string;
  url: string;
  source?: string;
  zero_width?: boolean;
  width?: number;
  height?: number;
  original_name?: string;
};

export type ChatEmotes = Record<string, string[]>;

export type MessageToken = {
  raw: string;
  isWhitespace: boolean;
  withPlaceholders: string;
  emojis: string[];
  cleanText: string;
};

export type MessageTokenSnapshot = {
  source: string;
  tokens: MessageToken[];
};

/** Shared normalized message shape used by every chat platform. */
export interface ChatMessage {
  id: string;
  username: string;
  displayName: string;
  message: string;
  color: string;
  badges: string[];
  emotes: ChatEmotes;
  userType: string;
  isModerator: boolean;
  isSubscriber: boolean;
  timestamp: Date;
  platform: ChatPlatform;
  restored?: boolean;
  userId?: string;
  reply?: ReplyThread;
  msgId?: string;
  customRewardId?: string;
  channelPointReward?: {
    id: string;
    title: string;
    prompt: string;
    cost: number;
  };
  gifs?: ChatGif[];
  platformBadges?: Array<{ url: string; title?: string }>;
  isGigantifiedEmote?: boolean;
  bits?: number;
  cheerPrefix?: string;
  emoteSnapshot?: Map<string, ChatEmote>;
  tokenSnapshot?: MessageTokenSnapshot;
  sourceChannel?: string;
  sourceMessageId?: string;
  sourceChannelId?: string;
  targetChannelId?: string;
  targetBadges?: string[];
  sourceChannelLogin?: string;
  sourceChannelDisplayName?: string;
  sourceChannelAvatarUrl?: string;
  showSourceChannelBadge?: boolean;
  twitchEvent?: TwitchEvent;
}
