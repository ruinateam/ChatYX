import {
  createEffect,
  createMemo,
  For,
  Show,
  onCleanup,
  onMount,
} from "solid-js";
import { LIST_MOTION_EASING } from "~/config/chatAnimation";
import type { ChatConfig } from "~/config/chatUrlParams";
import type { ChatMessage, ChatPresentationService } from "~/services/chat";
import { ChatMessageRow } from "~/components/chat/ChatMessage";
import {
  measureFlowBatch,
  remainingOffsetsAfterRowResize,
} from "~/components/chat/flowBatch";
import {
  getListMotionMode,
  usesRowShift,
  type ListMotionMode,
} from "~/components/chat/listMotion";
import {
  indexMessageRows,
  pruneMessageIds,
} from "~/components/chat/messageKeys";
import { installMessageImageFallback } from "~/utils/chat/messageImageFallback";
import { shouldHideLinkedReward } from "~/utils/chat/linkUtils";

type ChatMessageListProps = {
  messages: ChatMessage[];
  config: ChatConfig | null;
  service: ChatPresentationService | null;
  animationDurationMs: number;
  onMessageExpired?: (messageId: string) => void;
};

function currentTransformY(element: HTMLElement): number {
  const style = getComputedStyle(element);
  const parts = style.translate?.split(/\s+/) ?? [];
  const translateY = Number.parseFloat(parts[1] ?? "0") || 0;
  const transform = style.transform;
  if (!transform || transform === "none") return translateY;
  try {
    return (new DOMMatrixReadOnly(transform).m42 || 0) + translateY;
  } catch {
    const match = transform.match(
      /matrix\([^,]+,[^,]+,[^,]+,[^,]+,[^,]+,\s*([^)]+)\)/,
    );
    const parsed = match ? Number.parseFloat(match[1] ?? "") : Number.NaN;
    return (Number.isFinite(parsed) ? parsed : 0) + translateY;
  }
}

function prefersReducedMotion(): boolean {
  return (
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
  );
}

export const ChatMessageList = (props: ChatMessageListProps) => {
  let cleanupImageFallback: (() => void) | undefined;
  let listObserver: MutationObserver | undefined;
  let observeFlowRows: ((row: HTMLElement) => void) | undefined;
  let trackElement: HTMLDivElement | undefined;
  const knownMessageIds = new Set<string>();
  // Badge/asset refreshes recreate a row with the same id; each id animates once.
  const animatedMessageIds = new Set<string>();
  const orderedMessages = createMemo(() => {
    const config = props.config;
    if (!config) return props.messages;

    const messages = props.messages.filter(
      (message) => !shouldHideLinkedReward(message, config),
    );
    return getListMotionMode(config) ? messages.reverse() : messages;
  });
  const indexedMessages = createMemo(() => indexMessageRows(orderedMessages()));
  createEffect(() => {
    pruneMessageIds(knownMessageIds, props.messages);
    pruneMessageIds(animatedMessageIds, props.messages);
  });

  onMount(() => {
    const container = document.getElementById("chat_container");
    if (!container) return;

    cleanupImageFallback = installMessageImageFallback(container);
    // Rows already laid out are history, not a fresh batch.
    for (const message of props.messages) {
      if (message.restored !== true) knownMessageIds.add(message.id);
    }

    const rowAnimations = new Map<HTMLElement, Animation>();
    let trackAnimation: Animation | undefined;
    let trackHeight: number | undefined;
    let trackReady = false;
    let observedMode: ListMotionMode | null = getListMotionMode(props.config);

    const playRowShift = (row: HTMLElement, offset: number) => {
      if (Math.abs(offset) < 0.5) return;
      // The caller samples the in-flight position before replacing the animation.
      rowAnimations.get(row)?.cancel();
      const animation = row.animate(
        [
          { transform: `translateY(${offset}px)` },
          { transform: "translateY(0px)" },
        ],
        {
          duration: props.animationDurationMs,
          easing: LIST_MOTION_EASING,
          fill: "backwards",
        },
      );
      rowAnimations.set(row, animation);
      animation.onfinish = () => {
        if (rowAnimations.get(row) === animation) rowAnimations.delete(row);
      };
    };

    /** Track movement starts from wherever the previous one had reached. */
    const playTrackShift = (delta: number) => {
      if (!trackElement || Math.abs(delta) < 0.5) return;
      const from = currentTransformY(trackElement) + delta;
      trackAnimation?.cancel();
      trackAnimation = trackElement.animate(
        [
          { transform: `translateY(${from}px)` },
          { transform: "translateY(0px)" },
        ],
        {
          duration: props.animationDurationMs,
          easing: LIST_MOTION_EASING,
          fill: "backwards",
        },
      );
      trackAnimation.onfinish = () => {
        trackAnimation = undefined;
      };
    };

    const heldRowHeights = new WeakMap<HTMLElement, number>();
    const flowResizeObserver = new ResizeObserver((entries) => {
      const deltas = new Map<HTMLElement, number>();
      for (const entry of entries) {
        const row = entry.target as HTMLElement;
        if (!row.isConnected) continue;
        const previous = heldRowHeights.get(row);
        const height = row.getBoundingClientRect().height;
        heldRowHeights.set(row, height);
        if (previous !== undefined && Math.abs(height - previous) >= 0.01) {
          deltas.set(row, height - previous);
        }
      }
      if (
        deltas.size === 0 ||
        !usesRowShift(getListMotionMode(props.config)) ||
        prefersReducedMotion()
      ) {
        return;
      }

      // A late emote or badge resizes a row after it was painted. Folding every
      // delta of the frame into the running offsets keeps the stack continuous.
      const rows = Array.from(
        container.querySelectorAll<HTMLElement>(".chat_line"),
      );
      const currentOffsets = rows.map(currentTransformY);
      const adjusted = remainingOffsetsAfterRowResize(
        currentOffsets,
        rows.map((row) => deltas.get(row) ?? 0),
      );
      rows.forEach((row, index) => {
        const offset = adjusted[index]!;
        if (Math.abs(offset - currentOffsets[index]!) >= 0.01)
          playRowShift(row, offset);
      });
    });
    observeFlowRows = (row) => {
      if (heldRowHeights.has(row)) return;
      heldRowHeights.set(row, row.getBoundingClientRect().height);
      flowResizeObserver.observe(row, { box: "border-box" });
    };

    // The bottom-anchored feed keeps its last row pinned while it grows. The
    // track absorbs that growth as a transform, then glides it away, so any
    // number of arrivals or late image loads compose into one movement.
    const trackResizeObserver = new ResizeObserver((entries) => {
      if (!trackElement) return;
      const mode = getListMotionMode(props.config);
      const height =
        entries[0]?.contentRect.height ??
        trackElement.getBoundingClientRect().height;

      if (mode !== "track") {
        // Leaving the mode restores the track's own layout and forgets its
        // baseline, so re-entering never animates the whole history.
        observedMode = mode;
        trackHeight = height;
        trackReady = false;
        trackAnimation?.cancel();
        trackAnimation = undefined;
        trackElement.style.removeProperty("transform");
        return;
      }
      if (observedMode !== mode) {
        observedMode = mode;
        trackHeight = height;
        trackReady = true;
        return;
      }

      const previous = trackHeight;
      trackHeight = height;
      if (!trackReady || previous === undefined || prefersReducedMotion())
        return;
      playTrackShift(height - previous);
    });

    const handleListChange = () => {
      const rows = Array.from(
        container.querySelectorAll<HTMLElement>(".chat_line"),
      );
      const mode = getListMotionMode(props.config);
      // Seed every motion mode, so switching modes later never treats the
      // visible history as a fresh batch.
      if (mode) {
        for (const row of rows) observeFlowRows?.(row);
        const newMessages = orderedMessages()
          .filter((message) => message.restored !== true)
          .filter((message) => !knownMessageIds.has(message.id));
        const hadHistory = knownMessageIds.size > 0;
        for (const message of newMessages) knownMessageIds.add(message.id);
        if (newMessages.length === 0 || prefersReducedMotion()) return;

        const newIdSet = new Set(newMessages.map((message) => message.id));
        const newRows = rows.filter((row) =>
          newIdSet.has(row.dataset.id ?? ""),
        );
        const addedHeight = measureFlowBatch(newRows);

        if (mode === "track") {
          // The track moves by the height of the batch that just joined it.
          // ResizeObserver handles later image reflows; the insert itself must
          // be compensated before the browser paints.
          if (trackElement) {
            if (hadHistory && addedHeight >= 0.5) playTrackShift(addedHeight);
            trackHeight = trackElement.getBoundingClientRect().height;
          }
          return;
        }

        if (usesRowShift(mode) && newMessages.length > 0) {
          const existing = rows.filter(
            (row) => row.isConnected && !newIdSet.has(row.dataset.id ?? ""),
          );
          const remainingOffsets = existing.map(currentTransformY);
          // The initial bulk renders as history: nothing was on screen to move.
          if (addedHeight >= 0.5 && existing.length > 0) {
            const entryOffset = addedHeight + Math.max(0, ...remainingOffsets);
            existing.forEach((row, index) => {
              playRowShift(row, (remainingOffsets[index] ?? 0) + addedHeight);
            });
            // Fade lets the row's own opacity animation own the entrance.
            if (mode === "flow") {
              for (const row of newRows) playRowShift(row, entryOffset);
            }
          }
        }
      }
    };

    listObserver = new MutationObserver(handleListChange);
    listObserver.observe(container, { childList: true, subtree: true });

    if (trackElement) {
      trackResizeObserver.observe(trackElement, { box: "border-box" });
      // onMount runs with the initial batch already laid out: that height is
      // history, not motion.
      trackHeight = trackElement.getBoundingClientRect().height;
      trackReady = getListMotionMode(props.config) === "track";
    }

    onCleanup(() => {
      flowResizeObserver.disconnect();
      trackResizeObserver.disconnect();
      for (const animation of rowAnimations.values()) animation.cancel();
      rowAnimations.clear();
      trackAnimation?.cancel();
      trackAnimation = undefined;
    });
  });

  onCleanup(() => {
    cleanupImageFallback?.();
    listObserver?.disconnect();
  });

  // Restored history and the initial preview batch arrive as one bulk flush.
  // They render without an entry animation; the flag flips in a microtask so
  // every item created in the same synchronous flush sees the same value.
  let firstBatchDone = false;
  let firstBatchScheduled = false;

  return (
    <Show when={props.config && props.service}>
      <div
        class="chat-track"
        ref={(element) => {
          trackElement = element;
        }}
      >
        <For each={indexedMessages().keys}>
          {(key) => {
            const initialMessage = indexedMessages().messages.get(key)!;
            // Keep the last value until Solid disposes a removed row.
            const currentMessage = createMemo<ChatMessage>(
              (previous) => indexedMessages().messages.get(key) ?? previous,
              initialMessage,
            );
            const message = initialMessage;
            const animateEntry =
              firstBatchDone && !animatedMessageIds.has(message.id);
            animatedMessageIds.add(message.id);
            if (!firstBatchDone && !firstBatchScheduled) {
              firstBatchScheduled = true;
              queueMicrotask(() => {
                firstBatchScheduled = false;
                firstBatchDone = true;
              });
            }
            return (
              <ChatMessageRow
                message={currentMessage()}
                config={props.config!}
                service={props.service!}
                animationDurationMs={props.animationDurationMs}
                onExpired={props.onMessageExpired}
                animateEntry={animateEntry}
              />
            );
          }}
        </For>
      </div>
    </Show>
  );
};
