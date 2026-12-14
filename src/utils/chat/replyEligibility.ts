import type { TwitchEventType } from "~/types/chat";

export function isReplyEligibleEvent(
  eventType: TwitchEventType | undefined,
): boolean {
  return (
    eventType === undefined ||
    eventType === "first-message" ||
    eventType === "highlighted-message"
  );
}
