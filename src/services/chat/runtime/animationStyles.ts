import type { AnimationOptions } from "~/config/chatAnimation";

const ANIMATION_STYLE_ID = "chat-animations";

/**
 * Generate CSS animation classes based on options
 */
export function getAnimationStyles(options: AnimationOptions): string {
  if (!options.enabled) return "";

  const { duration, easing, type } = options;
  // Row motion stacks the feed from the bottom. Horizontal reels and
  // newest-first layouts own their order, so they keep the plain container.
  const bottomAnchored = !options.horizontal && !options.reverseLineOrder;
  const anchoredRule = bottomAnchored
    ? `#chat_container.layout-vertical.layout-normal {
          flex-direction: column-reverse;
        }`
    : "";

  switch (type) {
    case "fade":
      return `
        @keyframes chatMessageFadeIn {
          from {
            opacity: 0;
          }
          to {
            opacity: 1;
          }
        }
        .message-enter {
          animation: chatMessageFadeIn var(--chat-message-enter-duration, ${duration}ms) ${easing} both;
        }
        ${anchoredRule}
        @media (prefers-reduced-motion: reduce) {
          .message-enter {
            animation: none;
          }
        }
      `;

    case "flow":
    case "reveal":
    case "track":
    case "slide":
    case "slide-right":
      // These modes stack from the bottom so a new message can open space
      // instead of shoving the feed. Row movement itself is a Web Animation
      // driven by the list, because it must continue from wherever a previous
      // message left it.
      return `
        ${anchoredRule}
        ${
          type === "track" && bottomAnchored
            ? `#chat_container.layout-vertical.layout-normal > .chat-track {
          display: flex;
          flex-direction: column-reverse;
          align-items: flex-start;
          inline-size: 100%;
          min-inline-size: 0;
        }`
            : ""
        }
      `;

    default:
      return "";
  }
}

/**
 * Apply animation class to element
 */
export function applyAnimation(
  element: HTMLElement,
  options: AnimationOptions,
): void {
  if (!options.enabled) return;

  element.classList.add("message-enter");

  // Remove animation class after animation completes
  setTimeout(() => {
    element.classList.remove("message-enter");
  }, options.duration);
}

/**
 * Writes the animation styles into the document, reusing the existing element
 * when there is one.
 *
 * Reuse is what keeps the element identifiable: callers that appended
 * unconditionally left duplicate elements behind, and a teardown that removes
 * "the" element by id can only ever remove one of them.
 */
export function injectAnimationStyles(
  options: AnimationOptions,
): HTMLStyleElement {
  const existing = document.getElementById(ANIMATION_STYLE_ID);
  if (existing?.tagName === "STYLE") {
    existing.textContent = getAnimationStyles(options);
    return existing as HTMLStyleElement;
  }

  const styleEl = document.createElement("style");
  styleEl.id = ANIMATION_STYLE_ID;
  styleEl.textContent = getAnimationStyles(options);
  document.head.appendChild(styleEl);
  return styleEl;
}

/**
 * Update existing animation styles
 */
export function updateAnimationStyles(options: AnimationOptions): void {
  injectAnimationStyles(options);
}

/**
 * Removes the animation stylesheet this module injects, so the runtime that
 * published it can take it down again.
 */
export function clearAnimationStyles(): void {
  document
    .querySelectorAll(`style[id="${ANIMATION_STYLE_ID}"]`)
    .forEach((element) => element.remove());
}
