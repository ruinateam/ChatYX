import {
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import { PerfMonitor } from "~/components/debug/PerfMonitor";
import { Title } from "@solidjs/meta";
import { LoadingScreen } from "~/components/LoadingScreen";
import { ChatMessageList } from "~/components/chat/ChatMessageList";
import { ConnectionInterrupted } from "~/components/chat/ConnectionInterrupted";
import { PredictionProgressOverlay } from "~/components/predictions/PredictionProgressOverlay";
import { parseChatConfigFromSearchParams } from "~/config/chatUrlParams";
import {
  type ChatPresentationService,
  type ChatMessage,
} from "~/services/chat";
import type { TwitchPredictionEvent } from "~/services/predictions/twitchPredictions";
import "~/styles/chat.css";
import type { ChatConfig } from "~/config/chatUrlParams";
import type { PreviewDemoKind } from "~/services/chat/preview";
import { DEFAULT_ANIMATION_OPTIONS } from "~/config/chatAnimation";
import {
  bindContentWidth,
  type ChatCommandStatus,
  createChatOverlayApplication,
  createChromeStyle,
  createContainerStyle,
  createLoadingBackground,
  createOverlayRootStyle,
  createSurfaceStyle,
  shouldShowPrediction,
} from "~/features/chat-overlay";

function parsePreviewDemoKind(raw: string | null): PreviewDemoKind {
  return raw === "emote" ? "emote" : "pasta";
}

// A brief reconnect should not flash the "no connection" overlay, so the icon
// only appears once the chat has stayed disconnected for this long.
const CONNECTION_ICON_DELAY_MS = 10_000;

declare global {
  interface Window {
    chatyxDebug?: {
      disconnect: () => void;
      reconnect: () => void;
    };
  }
}

export default function ChatOverlay() {
  const urlParams =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search)
      : new URLSearchParams();
  const isPreview = urlParams.get("preview") === "true";
  const isDebug = urlParams.get("debug") === "true";
  const initialConfig = parseChatConfigFromSearchParams(urlParams);
  const channel = initialConfig.channel || (isPreview ? "chatyxpreview" : "");
  const runtimeConfig = isPreview
    ? parseChatConfigFromSearchParams(urlParams, { channel })
    : initialConfig;
  const hasChannel = Boolean(
    channel || initialConfig.youtubeChannel || initialConfig.kickChannel,
  );

  const [channelDisplayName, setChannelDisplayName] = createSignal("");
  const [config, setConfig] = createSignal<ChatConfig | null>(null);
  const [messages, setMessages] = createSignal<ChatMessage[]>([]);
  const [isConnected, setIsConnected] = createSignal(false);
  const [wasConnected, setWasConnected] = createSignal(false);
  const [debugDisconnected, setDebugDisconnected] = createSignal(false);
  const [chatService, setChatService] =
    createSignal<ChatPresentationService | null>(null);
  const [animationDurationMs, setAnimationDurationMs] = createSignal(
    DEFAULT_ANIMATION_OPTIONS.duration,
  );
  const [loadingProgress, setLoadingProgress] = createSignal(0);
  const [loadingStatus, setLoadingStatus] = createSignal(
    "Подготавливаем чат...",
  );
  const [isLoading, setIsLoading] = createSignal(true);
  const [commandStatus, setCommandStatus] =
    createSignal<ChatCommandStatus | null>(null);
  const [prediction, setPrediction] =
    createSignal<TwitchPredictionEvent | null>(null);
  const [predictionNow, setPredictionNow] = createSignal(Date.now());
  const previewDemoKind = parsePreviewDemoKind(urlParams.get("demo"));

  const application = hasChannel
    ? createChatOverlayApplication(
        {
          channel,
          initialConfig: runtimeConfig,
          mode: isPreview ? "preview" : "live",
          previewDemoKind,
        },
        {
          onConfigResolved: setConfig,
          onServiceReady: setChatService,
          onLoadingChange: ({ status, progress }) => {
            setLoadingStatus(status);
            setLoadingProgress(progress);
          },
          onCommandStatusChange: setCommandStatus,
          onConnectionChange: (connected) => {
            if (connected) setWasConnected(true);
            setIsConnected(connected);
          },
          onMessagesChange: (updater) => setMessages(updater),
          onAnimationDurationChange: setAnimationDurationMs,
          onChannelResolved: ({ displayName }) =>
            setChannelDisplayName(displayName),
          onPredictionChange: setPrediction,
          onPredictionTimeChange: setPredictionNow,
          onLoadingComplete: () => setIsLoading(false),
        },
      )
    : null;

  const pageTitle = createMemo(() => {
    if (!hasChannel) return "ChatYX";
    if (isPreview) return "ChatYX • Preview";
    return `ChatYX • ${channelDisplayName() || channel || initialConfig.youtubeChannel || initialConfig.kickChannel}`;
  });
  const chatVisible = createMemo(
    () => !isLoading() || loadingProgress() >= 100,
  );
  const connectionInterruptedRaw = createMemo(
    () => debugDisconnected() || (wasConnected() && !isConnected()),
  );
  const [connectionInterrupted, setConnectionInterrupted] = createSignal(false);
  let connectionTimer: ReturnType<typeof setTimeout> | undefined;
  createEffect(() => {
    const interrupted = connectionInterruptedRaw();
    if (connectionTimer !== undefined) {
      clearTimeout(connectionTimer);
      connectionTimer = undefined;
    }
    if (!interrupted) {
      setConnectionInterrupted(false);
      return;
    }
    connectionTimer = setTimeout(
      () => setConnectionInterrupted(true),
      CONNECTION_ICON_DELAY_MS,
    );
  });
  onCleanup(() => {
    if (connectionTimer !== undefined) clearTimeout(connectionTimer);
  });

  const showPredictionsBar = createMemo(
    () =>
      Boolean((config() ?? runtimeConfig).showPredictions) && Boolean(channel),
  );
  const hasPredictionBar = createMemo(
    () =>
      shouldShowPrediction(
        prediction(),
        (config() ?? runtimeConfig).showPredictionsOnlyWhileActive,
      ) && showPredictionsBar(),
  );
  const removeMessageById = (messageId: string) => {
    setMessages((current) =>
      current.filter((message) => message.id !== messageId),
    );
  };

  const overlayRootStyle = createMemo(() =>
    createOverlayRootStyle(
      chatVisible(),
      config()?.overlayWidthMode ?? "parent",
    ),
  );

  const surfaceStyle = createMemo(() => {
    const cfg = config() ?? runtimeConfig;
    const fadeDurationMs =
      chatService()?.getConfig().fade.fadeOutDuration ?? 1000;
    const widthMode = cfg.overlayWidthMode;
    return createSurfaceStyle(cfg, fadeDurationMs, widthMode);
  });

  const chromeStyle = createChromeStyle();

  const loadingBackground = createMemo(() =>
    createLoadingBackground(config() ?? runtimeConfig),
  );

  const containerStyle = createContainerStyle();

  let debugCommands: Window["chatyxDebug"];
  let contentWidth: ReturnType<typeof bindContentWidth> | undefined;
  // The runtime config is the fallback the styles use before the service
  // resolves, so the binding must read the mode from the same source.
  const isContentWidth = () =>
    (config() ?? runtimeConfig).overlayWidthMode === "content";

  onMount(() => {
    const root = document.getElementById("chat_overlay_root");
    const surface = document.getElementById("chat_surface");
    const container = document.getElementById("chat_container");
    if (root && surface && container) {
      contentWidth = bindContentWidth({
        root,
        surface,
        container,
        isEnabled: isContentWidth,
      });
    }

    if (!application) {
      // Channel parameter required — URL will show error state;
      return;
    }
    void application.start();
    if (isDebug) {
      debugCommands = {
        disconnect: () => {
          if (!chatService() || isLoading()) {
            console.info("[ChatYX] Дождитесь загрузки оверлея.");
            return;
          }
          application.debugDisconnect();
          setDebugDisconnected(true);
        },
        reconnect: () => {
          application.debugReconnect();
          setDebugDisconnected(false);
        },
      };
      window.chatyxDebug = debugCommands;
    }
  });

  createEffect(() => {
    // Re-measure on a mode switch; the binding parks its property in parent mode.
    isContentWidth();
    contentWidth?.refresh();
  });

  onCleanup(() => {
    if (debugCommands && window.chatyxDebug === debugCommands) {
      delete window.chatyxDebug;
    }
    contentWidth?.destroy();
    application?.destroy();
  });

  return (
    <>
      <Title>{pageTitle()}</Title>
      <Show
        when={hasChannel}
        fallback={<div>Укажи канал в параметре ссылки</div>}
      >
        <>
          <Show when={isLoading()}>
            <LoadingScreen
              progress={loadingProgress()}
              status={loadingStatus()}
              onComplete={() => setIsLoading(false)}
              background={loadingBackground()}
            />
          </Show>
          <div id="chat_overlay_root" style={overlayRootStyle()}>
            <div
              id="chat_surface"
              style={surfaceStyle()}
              classList={{ "has-prediction": hasPredictionBar() }}
            >
              <Show when={hasPredictionBar()}>
                <div class="chat-prediction-slot">
                  <PredictionProgressOverlay
                    event={prediction()}
                    now={predictionNow()}
                    variant="chat"
                  />
                </div>
              </Show>
              <div id="chat_chrome" style={chromeStyle}>
                <div
                  id="chat_container"
                  data-connected={isConnected() ? "true" : "false"}
                  style={containerStyle}
                >
                  <Show when={!connectionInterrupted()}>
                    <ChatMessageList
                      messages={messages()}
                      config={config()}
                      service={chatService()}
                      animationDurationMs={animationDurationMs()}
                      onMessageExpired={removeMessageById}
                    />
                  </Show>
                </div>
              </div>
            </div>
            <Show when={connectionInterrupted()}>
              <ConnectionInterrupted />
            </Show>
          </div>
          <Show when={commandStatus()}>
            {(status) => (
              <LoadingScreen
                progress={0}
                status={status().text}
                overlay
                background={loadingBackground()}
              />
            )}
          </Show>
        </>
      </Show>
      <Show when={isDebug}>
        <PerfMonitor
          isConnected={isConnected()}
          onDisconnect={
            application ? () => window.chatyxDebug?.disconnect() : undefined
          }
          onReconnect={
            application ? () => window.chatyxDebug?.reconnect() : undefined
          }
          connectionControlsReady={!isLoading() && Boolean(chatService())}
          debugDisconnected={debugDisconnected()}
        />
      </Show>
    </>
  );
}
