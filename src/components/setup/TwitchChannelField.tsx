import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  type JSX,
} from "solid-js";
import { locale, t } from "~/i18n";
import XIcon from "@hugeicons/core-free-icons/XIcon";
import { PlatformGlyph } from "~/components/brand/PlatformGlyph";
import { Icon } from "~/components/ui/icon";
import { loginFallbackName, normalizeLogin } from "~/services/setup/logins";
import {
  searchKickChannels,
  searchTwitchChannels,
  type ChannelSuggestion,
} from "~/services/setup/channelSearch";
import {
  loadChannelSummary,
  type TwitchChannelSummary,
} from "~/services/setup/channelSummary";
import "./TwitchChannelField.css";

type TwitchChannelFieldProps = {
  value: string;
  onChange: (login: string) => void;
  inputId?: string;
  placeholder?: string;
  platformName?: string;
  platform?: "youtube" | "kick";
  loadSummary?: boolean;
};

type Metric = {
  key: string;
  label: string;
  value: number;
  icon:
    "twitch" | "sevenTv" | "bttv" | "ffz" | "vip" | "mod" | "founder" | "lead";
};

const KICK_SEARCH_DELAY_MS = 220;
const METRIC_IMAGE_ICON_URLS: Partial<Record<Metric["icon"], string>> = {
  bttv: "https://betterttv.com/favicon.png",
  ffz: "https://www.frankerfacez.com/static/images/favicon-32.png",
  mod: "https://static-cdn.jtvnw.net/badges/v1/3267646d-33f0-4b17-b3df-f923a41db1d0/3",
  vip: "https://static-cdn.jtvnw.net/badges/v1/b817aba4-fad8-49e2-b88a-7cc744dfa6ec/3",
  founder:
    "https://static-cdn.jtvnw.net/badges/v1/511b78a9-ab37-472f-9569-457753bbe7d3/3",
};

function compactNumber(value: number, localeName: string): string {
  return new Intl.NumberFormat(localeName, {
    notation: value >= 10000 ? "compact" : "standard",
    maximumFractionDigits: 1,
  }).format(value);
}

function metricImageIcon(src: string): JSX.Element {
  return (
    <img
      class="twitch-channel-metric-image"
      src={src}
      alt=""
      aria-hidden="true"
      decoding="async"
      referrerPolicy="no-referrer"
    />
  );
}

function metricIcon(type: Metric["icon"]): JSX.Element {
  const imageUrl = METRIC_IMAGE_ICON_URLS[type];
  if (imageUrl) return metricImageIcon(imageUrl);

  switch (type) {
    case "twitch":
      return <PlatformGlyph name="twitch" />;
    case "sevenTv":
      return <PlatformGlyph name="seven-tv" />;
    case "bttv":
    case "ffz":
    case "vip":
    case "mod":
      return <span />;
    case "founder":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2.5 3 7v7c0 4 3.8 7.2 9 8 5.2-.8 9-4 9-8V7l-9-4.5Zm0 4.2 4.5 2.2v4.6c0 2.1-1.8 3.8-4.5 4.5-2.7-.7-4.5-2.4-4.5-4.5V8.9L12 6.7Z" />
          <path d="m12 8.3 1.2 2.4 2.7.4-2 1.9.5 2.7-2.4-1.3-2.4 1.3.5-2.7-2-1.9 2.7-.4L12 8.3Z" />
        </svg>
      );
    case "lead":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2 4 5.7v6.4c0 4.7 3.3 8.5 8 9.9 4.7-1.4 8-5.2 8-9.9V5.7L12 2Zm0 4 4 1.8v4.1c0 2.2-1.4 4.1-4 5.2-2.6-1.1-4-3-4-5.2V7.8L12 6Z" />
          <path d="M11 8.5h2v2.7h2.7v2H13V16h-2v-2.8H8.3v-2H11V8.5Z" />
        </svg>
      );
  }
}

export function TwitchChannelField(props: TwitchChannelFieldProps) {
  const [input, setInput] = createSignal("");
  const [summary, setSummary] = createSignal<TwitchChannelSummary | null>(null);
  const [loading, setLoading] = createSignal(false);
  const [failedLogin, setFailedLogin] = createSignal("");
  const [suggestions, setSuggestions] = createSignal<ChannelSuggestion[]>([]);
  const [searchLoading, setSearchLoading] = createSignal(false);
  const [activeSuggestion, setActiveSuggestion] = createSignal(-1);
  const [kickAvatarUrl, setKickAvatarUrl] = createSignal("");
  const [kickDisplayName, setKickDisplayName] = createSignal("");
  const numberLocale = () => (locale() === "ru" ? "ru-RU" : "en-US");

  const login = createMemo(() => normalizeLogin(props.value));
  const isKick = () => props.platform === "kick";
  const isSearchable = () => isKick() || props.platform === undefined;
  const suggestionsId = () => `${props.inputId || "setup-twitch"}-suggestions`;
  const metrics = createMemo<Metric[]>(() => {
    const data = summary();
    if (!data) return [];

    const allMetrics: Metric[] = [
      {
        key: "twitch",
        label: t("setup.channelMetrics.twitchEmotes"),
        value: data.emotes.twitch,
        icon: "twitch",
      },
      {
        key: "seven-tv",
        label: t("setup.channelMetrics.sevenTvEmotes"),
        value: data.emotes.sevenTv,
        icon: "sevenTv",
      },
      {
        key: "bttv",
        label: t("setup.channelMetrics.bttvEmotes"),
        value: data.emotes.bttv,
        icon: "bttv",
      },
      {
        key: "ffz",
        label: t("setup.channelMetrics.ffzEmotes"),
        value: data.emotes.ffz,
        icon: "ffz",
      },
      { key: "vips", label: "VIP", value: data.roles.vips, icon: "vip" },
      {
        key: "mods",
        label: t("setup.channelMetrics.moderators"),
        value: data.roles.moderators,
        icon: "mod",
      },
      {
        key: "founders",
        label: t("setup.channelMetrics.founders"),
        value: data.roles.founders,
        icon: "founder",
      },
      {
        key: "leadmods",
        label: t("setup.channelMetrics.leadModerators"),
        value: data.roles.leadModerators,
        icon: "lead",
      },
    ];

    return allMetrics.filter((metric) => metric.value > 0);
  });

  createEffect(() => {
    const currentLogin = login();
    if (!currentLogin || props.loadSummary === false) {
      setSummary(null);
      setLoading(false);
      setFailedLogin("");
      return;
    }

    let cancelled = false;
    setLoading(true);
    setFailedLogin("");

    const timeout = window.setTimeout(() => {
      void loadChannelSummary(currentLogin)
        .then((nextSummary) => {
          if (cancelled) return;
          setSummary(nextSummary);
          if (!nextSummary) setFailedLogin(currentLogin);
        })
        .catch(() => {
          if (cancelled) return;
          setSummary(null);
          setFailedLogin(currentLogin);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 160);

    onCleanup(() => {
      cancelled = true;
      window.clearTimeout(timeout);
    });
  });

  createEffect(() => {
    if (!isSearchable()) return;
    const query = normalizeLogin(input());
    setActiveSuggestion(-1);
    if (query.length < 2) {
      setSuggestions([]);
      setSearchLoading(false);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      setSearchLoading(true);
      const search = isKick() ? searchKickChannels : searchTwitchChannels;
      void search(query, controller.signal)
        .then((suggestions) => {
          if (!cancelled) setSuggestions(suggestions);
        })
        .catch(() => {
          if (!cancelled) setSuggestions([]);
        })
        .finally(() => {
          if (!cancelled) setSearchLoading(false);
        });
    }, KICK_SEARCH_DELAY_MS);

    onCleanup(() => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timeout);
    });
  });

  createEffect(() => {
    const currentLogin = login();
    if (!isKick() || !currentLogin) {
      setKickAvatarUrl("");
      setKickDisplayName("");
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    void searchKickChannels(currentLogin, controller.signal)
      .then((suggestions) => {
        if (cancelled) return;
        const matchingChannel = suggestions.find(
          (suggestion) => suggestion.login === currentLogin,
        );
        setKickAvatarUrl(matchingChannel?.avatarUrl || "");
        setKickDisplayName(matchingChannel?.displayName || "");
      })
      .catch(() => {
        if (!cancelled) {
          setKickAvatarUrl("");
          setKickDisplayName("");
        }
      });

    onCleanup(() => {
      cancelled = true;
      controller.abort();
    });
  });

  const commitInput = () => {
    const nextLogin = normalizeLogin(input());
    if (!nextLogin) return;
    props.onChange(nextLogin);
    setInput("");
    setSuggestions([]);
  };

  const selectSuggestion = (suggestion: ChannelSuggestion) => {
    props.onChange(suggestion.login);
    if (isKick()) {
      setKickAvatarUrl(suggestion.avatarUrl);
      setKickDisplayName(suggestion.displayName);
    }
    setInput("");
    setSuggestions([]);
    setActiveSuggestion(-1);
  };

  const clearChannel = () => {
    props.onChange("");
    setInput("");
    setSummary(null);
    setFailedLogin("");
    setKickAvatarUrl("");
    setKickDisplayName("");
    setSuggestions([]);
  };

  const displayName = createMemo(
    () =>
      summary()?.profile.displayName ||
      (isKick() && kickDisplayName()) ||
      (props.loadSummary === false ? login() : props.value || failedLogin()),
  );
  const avatarUrl = createMemo(
    () => summary()?.profile.avatarUrl || (isKick() ? kickAvatarUrl() : ""),
  );

  return (
    <div
      class="twitch-channel-field"
      classList={{
        "twitch-channel-field--youtube": props.platform === "youtube",
        "twitch-channel-field--kick": props.platform === "kick",
      }}
    >
      {login() ? (
        <div
          class="twitch-channel-chip"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Backspace" || event.key === "Delete") {
              event.preventDefault();
              clearChannel();
            }
          }}
        >
          {avatarUrl() ? (
            <img
              class="twitch-channel-avatar"
              src={avatarUrl()}
              alt=""
              loading="lazy"
            />
          ) : (
            <span class="twitch-channel-avatar-fallback">
              {loginFallbackName(login())}
            </span>
          )}
          <span
            class="twitch-channel-main"
            classList={{
              "twitch-channel-main--simple": props.loadSummary === false,
            }}
          >
            <span class="twitch-channel-title-row">
              <span class="twitch-channel-name" title={displayName()}>
                {displayName()}
              </span>
              {props.loadSummary !== false && loading() && (
                <span class="twitch-channel-loading" />
              )}
            </span>
            {props.loadSummary !== false && (
              <span
                class="twitch-channel-metrics"
                tabIndex={metrics().length ? 0 : undefined}
                role="group"
                aria-label={t("setup.channelMetrics.summary")}
              >
                <For each={metrics()}>
                  {(metric) => (
                    <span
                      class="twitch-channel-metric"
                      data-metric={metric.key}
                      title={metric.label}
                    >
                      {metricIcon(metric.icon)}
                      {compactNumber(metric.value, numberLocale())}
                    </span>
                  )}
                </For>
              </span>
            )}
          </span>
          <button
            type="button"
            class="twitch-channel-remove"
            onClick={clearChannel}
            aria-label={t("setup.channel.remove", {
              platform: props.platformName ?? "Twitch",
            })}
          >
            <Icon icon={XIcon} size={16} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div class="twitch-channel-input-wrap">
          <input
            class="twitch-channel-input"
            id={props.inputId}
            type="text"
            value={input()}
            role={isSearchable() ? "combobox" : undefined}
            aria-autocomplete={isSearchable() ? "list" : undefined}
            aria-controls={isSearchable() ? suggestionsId() : undefined}
            aria-expanded={
              isSearchable() ? suggestions().length > 0 : undefined
            }
            aria-activedescendant={
              isSearchable() && activeSuggestion() >= 0
                ? `${suggestionsId()}-option-${activeSuggestion()}`
                : undefined
            }
            onInput={(event) => setInput(event.currentTarget.value)}
            onBlur={() => {
              window.setTimeout(() => {
                setSuggestions([]);
                commitInput();
              }, 100);
            }}
            onKeyDown={(event) => {
              const availableSuggestions = suggestions();
              if (isSearchable() && availableSuggestions.length > 0) {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setActiveSuggestion((index) =>
                    Math.min(index + 1, availableSuggestions.length - 1),
                  );
                  return;
                }
                if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setActiveSuggestion((index) => Math.max(index - 1, 0));
                  return;
                }
                if (event.key === "Escape") {
                  event.preventDefault();
                  setSuggestions([]);
                  setActiveSuggestion(-1);
                  return;
                }
                if (event.key === "Enter" && activeSuggestion() >= 0) {
                  event.preventDefault();
                  selectSuggestion(availableSuggestions[activeSuggestion()]);
                  return;
                }
              }
              if (event.key === "Enter" || event.key === ",") {
                event.preventDefault();
                commitInput();
              }
            }}
            placeholder={props.placeholder ?? t("setup.channel.placeholder")}
          />
          {isSearchable() && (suggestions().length > 0 || searchLoading()) && (
            <div
              id={suggestionsId()}
              class="channel-suggestions"
              classList={{ "channel-suggestions--kick": isKick() }}
              role="listbox"
            >
              <For each={suggestions()}>
                {(suggestion, index) => (
                  <div
                    id={`${suggestionsId()}-option-${index()}`}
                    class="channel-suggestion"
                    classList={{
                      "channel-suggestion--active":
                        activeSuggestion() === index(),
                    }}
                    role="option"
                    aria-selected={activeSuggestion() === index()}
                    onPointerDown={(event) => {
                      event.preventDefault();
                      selectSuggestion(suggestion);
                    }}
                  >
                    {suggestion.avatarUrl ? (
                      <img src={suggestion.avatarUrl} alt="" loading="lazy" />
                    ) : (
                      <span class="channel-suggestion-avatar-fallback">
                        {loginFallbackName(suggestion.login)}
                      </span>
                    )}
                    <span class="channel-suggestion-copy">
                      <span>{suggestion.displayName}</span>
                      {suggestion.displayName.toLowerCase() !==
                        suggestion.login && <small>{suggestion.login}</small>}
                    </span>
                  </div>
                )}
              </For>
              {searchLoading() && suggestions().length === 0 && (
                <span class="channel-suggestions-loading" role="status" />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
