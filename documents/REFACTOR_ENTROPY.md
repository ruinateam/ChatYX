# ChatYX Entropy Reduction — Progress And Decisions

> Scope: repository-wide architectural consolidation after the completed
> `documents/REFACTOR_PLAN.md` work.
> Branch: `refactor/entropy-reduction`.
> Method: one closed migration batch per commit; every batch removes the
> implementation it replaces, adds or updates characterization tests, and runs
> `bun run check`.

This file is the working record: current architecture map, ownership, the
duplicate/entropy inventory, the task pool, the decisions taken, and the
verification for each batch. It is intentionally append-friendly; update it
when a new batch closes or a new debt is found.

---

## 1. Current architecture map

### 1.1 Layers and allowed direction

```text
routes -> features -> services/config/utils
         components -> config/services/styles/utils/i18n/types/lib
         features   -> config/services/styles/utils/types
         services   -> config/utils/styles/types
         config     -> utils/types
         utils      -> types
         styles     -> config/types
         types      -> types
```

`tests/architectureBoundaries.test.ts` enforces this graph and rejects import
cycles. Two exceptions are recorded in the test and here:

| Edge | Why it is allowed |
| --- | --- |
| `components` → `features/setup/model/*` | The setup section identity is a shared contract; the route, workspace layout and search all need it. Components may import that model, never feature behaviour. |
| `config/setupTemplates` → `services/storage/setupStorage` | Storage is a dependency-free capability leaf; templates own validation/serialization but not browser storage. |

### 1.2 Ownership map

| Concept | Authoritative owner |
| --- | --- |
| Platform-neutral chat message model | `src/types/chat.ts` (`ChatMessage`, `TwitchEvent`, `ChatGif`, token snapshots) |
| Chat URL contract, defaults, parsing, serialization | `src/config/chatUrlParams.ts` |
| Setup form → config → overlay URL | `src/config/setupConfig.ts` |
| Form-value coercion | `src/config/formValues.ts` |
| Setup import formats (ChatYX/ChatIS/Cyan/Davii) | `src/config/setupImport.ts`, `src/config/setupImportMapping.ts` |
| Twitch constants and public Twitch/IVR endpoints | `src/config/twitch.ts` |
| 7TV/BTTV/FFZ endpoints | `src/config/providerEndpoints.ts` |
| HTTP routing, timeouts, JSON parsing | `src/services/network/networkClient.ts` |
| RTE host allowlist and proxy transport | `src/services/network/rteProxyTransport.ts` |
| Chat overlay composition and lifecycle | `src/features/chat-overlay/application/` |
| Preview iframe protocol (setup side) | `src/features/setup/previewSync.ts` |
| Setup document lock and reduced motion | `src/features/setup/setupDocument.ts` |
| Setup settings search | `src/features/setup/settingsSearch.ts` |
| Setup storage addresses and access | `src/services/storage/setupStorage.ts` |
| Setup bot/channel lookups | `src/services/setup/botProfiles.ts`, `channelSearch.ts`, `channelSummary.ts`, `logins.ts` |
| Stale-async ownership token | `src/utils/generation.ts` (`GenerationGate`) |
| Non-array record guard | `src/utils/isRecord.ts` |
| Inclusive numeric clamp | `src/utils/clamp.ts` |
| Overlay runtime CSS values | `src/styles/chatStyles.ts` → `overlayStyleManager` → `chat.css` |
| Brand glyphs | `src/components/brand/PlatformGlyph.tsx` |
| Generic UI icons | `src/components/ui/icon.tsx` over `@hugeicons/solid-js` |

### 1.3 State and lifecycle ownership

- `createChatOverlayApplication` is the chat route's composition root: one live
  or preview runtime plus one predictions controller. `destroy()` is
  idempotent, terminal and safe before `start()` completes.
- `emoteService`, `badgeService`, `sevenTVCosmeticsService`,
  `mentionStyleService` and `chatFeatureIntegration` are process-wide
  singletons. The runtime that fills them resets them in `destroy()`.
- Every resettable singleton carries a `GenerationGate`; a load captures the
  token before its first await and skips its commit when the gate moved on.
  This is the canonical stale-async rule.
- `ChatAssetLoader` is per-live-runtime; its maps die with the instance.
- Preview is the only runtime in its document (it runs in an iframe), so its
  teardown releases the RTE proxy flag and the shared stores it claimed.

---

## 2. Entropy inventory (current)

### 2.1 Resolved in this branch

| Entropy | Resolution |
| --- | --- |
| Chat message model lived in `services/chat/message.ts`, was re-exported as `TwitchMessage`/`TwitchGif`, and leaked into `utils`/`styles` | Moved to `src/types/chat.ts`; aliases deleted; all callers import `ChatMessage`/`ChatGif`; the row component is `ChatMessageRow`. |
| `config/twitch.ts` exported `fetchWithFallback` and imported `services/network` | Network function moved to `services/network/twitchApiFallback.ts`; config is constants only. |
| Twitch GQL endpoint/client-id declared in three modules | One declaration in `config/twitch.ts`; predictions derives its `#origin=twilight` URL from it. |
| IVR endpoints rebuilt in seven modules | `IVR_API` builders in `config/twitch.ts`. |
| 7TV/BTTV/FFZ endpoint literals rebuilt across loaders, cosmetics, setup summary and diagnostics | `SEVEN_TV_API`, `BTTV_API`, `FFZ_API` in `config/providerEndpoints.ts`. |
| `TwitchChannelField` owned five provider clients, URL construction and parsing (714 lines) | Network/parsing moved to `services/setup/channelSummary.ts`; component is presentation (449 lines). |
| Four hand-rolled generation counters and commit checks | One `GenerationGate` in `utils/generation.ts`. |
| `fetchJsonWithTimeout`, `userPool.fetchWithTimeout`, manual AbortController blocks and HTTP status checks | `networkClient.requestWithTimeout` / `requestJson`; old helper deleted. |
| `isTwitchUserId` four copies; `isRecord` four copies with two meanings | `services/chat/twitch/twitchId.ts` and `utils/isRecord.ts`. |
| `clamp` re-declared in three modules | `utils/clamp.ts`. |
| Layer direction and cycle-free property verified only by hand | `tests/architectureBoundaries.test.ts` fails on a violation or cycle. |
| Test suite transpiled but never type-checked | `tsconfig.tests.json` + `@types/bun`; `typecheck` now includes tests. 24 real test-type errors fixed. |
| Locale completeness and storage addresses unguarded | `tests/i18n.test.ts` key-set equality; `tests/setupStorage.test.ts` pins `chatyx.setup.*`. |
| Dead 7TV paint registry (`SevenTVPaintService` maps, singleton, unreachable `getPaint`) | Replaced by the pure `generateSevenTVPaintCSS`; registry and unused barrel export deleted. |
| Disabled 7TV EventAPI path in `ChatPresentationService` (~100 lines behind `return`) | Deleted; the real owner is `chatFeatureIntegration`. |
| Six unused UI primitives (`badge`, `card`, `collapsible`, `label`, `separator`, `switch`) | Deleted; no importer existed. |
| Two different `THIRD_PARTY_BADGE_ORDER` constants | Service-local rank renamed `THIRD_PARTY_SOURCE_RANK`; unused flattener deleted. |
| `rteCosmeticsService.clear()` had no caller and in-flight loads could repopulate it | `liveRuntime.destroy()` clears it; the service carries a `GenerationGate`; deferred-promise test added. |
| `requestJson` cleared its abort timer at response headers, leaving body reads unbounded | `withAbortTimeout` wraps the whole request + JSON read; test with a stalled body. |
| Boundary guard missed dynamic `import()` | Pattern now scans static and dynamic imports; root → routes bootstrap edge recorded. |
| A 7TV connect that outlived `destroy()` could arm a retry timer or leave a socket | `connect7TVEventAPI` checks the generation after connect/failure and tracks the connect-in-flight window, so destroy invalidates a pending connect. The socket service has its own connection generation; its handlers ignore a socket that is no longer current, and a new connect closes the previous one. Tests cover both layers. |
| `chatyx.setup.templates.v1` was outside `SETUP_STORAGE_KEYS` | Added to the registry and used by `setupTemplates`; contract test covers all five keys. |
| `ChatMessage.emotes` / `emoteSnapshot` were `any` | `ChatEmote` and `ChatEmotes` in `types/chat`; renderer accepts the minimal contract, service type stays assignable. |

### 2.2 Accepted / deferred (with reason)

| Item | Status | Reason |
| --- | --- | --- |
| `ChatMessage.emotes` / `emoteSnapshot` typing | Done | `ChatEmote`/`ChatEmotes` live in `types/chat`; `Emote` remains a structurally compatible service type and no call site needed a cast. |
| Components reading singleton services (`ChatBadges` → `badgeService`, `ChatMessageRow` → `sevenTVCosmeticsService`, `renderMessageContent` → `bitsService`) | Deferred | The overlay renderer needs those providers; converting to injected dependencies changes the render pipeline's public shape. No correctness bug found. |
| `src/lib/utils.ts` (`cn`) vs `src/utils/` | Deferred | Naming inconsistency only; moving 17 imports is churn without an ownership change. Keep the shadcn-compatible path until a real utility split is needed. |
| Hex-colour normalization repeated with different case/alpha/fallback semantics | Deferred | The copies are not equivalent: `formValues` preserves case and allows alpha, event colours lower-case, the GQL reader returns `""`, the picker upper-cases. A canonical function needs a product decision on canonical case and alpha. |
| `setup.tsx` further decomposition | Closed | Remaining code is route composition: signals, effects, section wiring, clipboard and UI status. No independently testable contract was found that would not become a mini-route. |
| `renderMessageContent.ts` physical split | Closed | One cohesive tokenize-then-assemble pipeline; splitting buys organisation only. |
| Tailwind/Panda/Ark migration | Deferred | Explicitly outside this work by `documents/REFACTORING_FOLLOWUP.md` §4/§51. |
| Three WebSocket reconnect loops (Twitch IRC, 7TV EventAPI, external bridge) | Deferred | Different protocols, heartbeat rules and close semantics. A shared retry abstraction would leak provider detail. |
| `services/chat/seven-tv/eventApi.ts` and `cosmeticsService.ts` size | Accepted | Each owns one provider capability (realtime events vs cosmetics catalogue); no duplicated responsibility found in this pass. |
| Two live `ChatFeatureIntegrationService` instances sharing one 7TV socket | Deferred | Production has one module singleton per document and tests instantiate separate instances without overlapping. A structural per-socket owner token would be needed only if concurrent instances become real. |
| Three paint CSS dialects | Deferred | `generateSevenTVPaintCSS` (inline), `ChatPresentationService.generate7TVPaintCSS` (EventAPI inline; rgba/filter/`!important`) and `SevenTVCosmeticsService.updatePaintStyle` (global stylesheet keyed by `data-seventv-paint-id`) look similar but emit different declarations. Unifying them changes rendered paint appearance and needs visual verification first. |

### 2.3 Task pool

| # | Task | Value | Risk | Status |
| --- | --- | --- | --- | --- |
| 1 | Move chat model to `types/chat`, delete aliases | High | Low | Done |
| 2 | Make `config/` pure; share Twitch constants | High | Low | Done |
| 3 | Extract channel summary service | High | Medium | Done |
| 4 | Enforce layer boundaries and cycles | High | Low | Done |
| 5 | Share stale-async guard | High | Low | Done |
| 6 | Consolidate HTTP timeout/JSON paths | Medium | Medium | Done |
| 7 | Centralise IVR endpoints | Medium | Low | Done |
| 8 | Centralise 7TV/BTTV/FFZ endpoints | Medium | Low | Done |
| 9 | Type-check tests in `check` | High | Low | Done |
| 10 | Pin locale and storage contracts | Medium | Low | Done |
| 11 | Share Twitch-id and record guards | Low | Low | Done |
| 12 | Share clamp | Low | Low | Done |
| 13 | Type the emote snapshot model | Medium | Medium | Done |
| 14 | Decouple renderer from singleton providers | Medium | High | Pending |
| 15 | Canonical hex-colour contract | Low | Medium | Pending (product decision) |
| 16 | Unify `lib/utils` with `utils` | Low | Low | Deferred |
| 17 | Unify the three paint CSS dialects | Medium | Medium | Deferred (visual verification) |
| 18 | Delete disabled/unused code | Medium | Low | Done (batches 14–17) |
| 19 | Close independent-review findings | High | Low | Done (batches 19–23) |

---

## 3. Decisions

### D1 — The message model is a type module, not a service module

`ChatMessage` is a cross-layer data contract. Putting it in `services/chat`
forced utilities and styles to import the service layer and created two aliases
for one shape. `src/types/chat.ts` is type-only and dependency-free (apart from
`replyThread`), so every layer can depend on it downward.

### D2 — Config owns constants, services own behaviour

A configuration module may describe an endpoint, a default or a capability
flag. It may not perform a request. This is why `fetchWithFallback` moved and
why `config → services` has exactly one recorded exception (the storage leaf).

### D3 — Provider endpoints are shared data, not per-client strings

If two modules request the same provider resource, the URL builder belongs in
`config/providerEndpoints.ts`. RTE keeps its own host allowlist because that is
a security boundary, not a URL helper.

### D4 — One stale-async rule

A resettable owner bumps a generation; a load captures it and checks after each
await. The mechanism is shared; the reset and commit logic stays in the owning
service.

### D5 — Boundaries are executable

The layer graph is documented and tested. The test resolves real files and
fails on a new inversion or cycle, with a deliberately short exception list.

### D6 — Tests are part of the type surface

`bun test` transpiles without checking. `tsconfig.tests.json` makes tests part
of `bun run typecheck`, so a removed type cannot survive in a test that still
passes at runtime.

### D7 — Delete before adding

Each batch migrated the callers of the old implementation and removed it:
`services/chat/message.ts`, the `TwitchMessage`/`TwitchGif` aliases,
`config/twitch.fetchWithFallback`, `fetchJsonWithTimeout`, three local `clamp`
functions, four `isTwitchUserId` copies and four `isRecord` copies.

---

## 4. Batch log

| Batch | Commit | Verification |
| --- | --- | --- |
| 1 | `a54d07e` refactor(chat): move the shared message model into types/chat | lint, typecheck, 507 tests, build |
| 2 | `0ee05da` refactor(config): make the config layer pure and share twitch constants | lint, typecheck, 507 tests, build |
| 3 | `6f57caf` refactor(setup): move channel summary loading into a service | lint, typecheck, 507 tests, build |
| 4 | `91f232f` test(architecture): enforce documented layer boundaries | guard mutation-tested (injected utils → services edge failed as expected) |
| 5 | `8c1a1e2` refactor(state): share one stale-async generation guard | lint, typecheck, 513 tests, build |
| 6 | `ceb8029` refactor(network): fold timeout and JSON parsing into the client | lint, typecheck, 513 tests, build; client tests for success/non-2xx/timeout/abort |
| 7 | `e52b2a3` refactor(config): centralise IVR endpoint construction | lint, typecheck, 513 tests, build |
| 8 | `c412e02` refactor(config): centralise 7TV, BetterTTV and FrankerFaceZ endpoints | lint, typecheck, 517 tests, build |
| 9 | `228a4df` test(tooling): type-check the test suite in the project check | 24 test-type errors fixed; full check |
| 10 | `da407ae` test(setup): characterise channel summary parsing | 2 fetch-level tests; full check |
| 11 | `12c9cb9` test(contracts): pin locale keys and storage addresses | 5 contract tests |
| 12 | `15bfc0a` refactor(domain): share the twitch-id and record guards | lint, typecheck, 525 tests, build |
| 13 | `2017d63` refactor(utils): share one clamp implementation | lint, typecheck, 525 tests, build |
| 14 | `7695d43` refactor(seven-tv): make paint CSS a pure generator | lint, typecheck, 528 tests, build |
| 15 | `7a01ee8` refactor(chat): delete the disabled 7TV EventAPI path | lint, typecheck, 528 tests, build |
| 16 | `105d415` chore(ui): remove unused ui primitives | lint, typecheck, 528 tests, build |
| 17 | `b9c22e6` chore(badges): disambiguate source rank and drop an unused flattener | lint, typecheck, 528 tests, build |
| 18 | `1406ede` fix(rte): clear the cosmetics cache with its owner | lint, typecheck, 529 tests, build |
| 19 | `9ddf66c` fix(network): keep the request timeout armed through the body read | lint, typecheck, 532 tests, build |
| 20 | `bad4cce` test(architecture): scan dynamic imports in the boundary guard | mutation-tested with dynamic import edge |
| 21 | `278972d` fix(chat): stop 7TV work that outlives destroy | deferred reject/resolve tests |
| 22 | `917dd0a` refactor(chat): remove dead presentation flag and reuse isRecord | full check |
| 23 | `08b7807` refactor(storage): include the templates key in the storage registry | full check |
| 24 | `28a6d30` refactor(chat): type the emote map and snapshot | lint, typecheck, 532 tests, build |
| 25 | `95764ec` refactor(chat): type presentation emote lookups | lint, typecheck, 532 tests, build |
| 26 | `ebc481e` fix(seven-tv): scope connect completion to its own connection | lint, typecheck, 533 tests, build |
| 27 | `fc491bc` fix(seven-tv): make socket handlers and disconnect ownership generation-aware | lint, typecheck, 535 tests, build |
| 28 | `7d99e80` fix(seven-tv): invalidate an in-flight connect on destroy | lint, typecheck, 536 tests, build |

Final verification for this record: `bun run check` — lint 0 warnings/0 errors,
typecheck 0 (app, node, tests, youtube service), 536 tests pass, build ok.

---

## 5. How to continue safely

1. Run `bun run check` first; it now includes tests type-checking.
2. Scan the layer graph with the architecture test and by reading the import
   edges it permits.
3. For a new batch: prove the current behavior with a test, migrate every
   caller, delete the replaced implementation, then run the full check.
4. Do not add a new abstraction unless at least three real call sites share the
   same semantics; otherwise keep the duplication local and readable.
5. If a change needs a product decision (canonical colour case, dependency
   injection for the renderer, styling engine), record it in §2.2 and continue
   with an independent task.

---

## 6. Closing status

Closed on branch `refactor/entropy-reduction`: 37 commits over `main` at
`8073995`, clean worktree, no merge performed.

Delivered in this pass:

- one shared chat model (`types/chat`) and one stale-async rule;
- pure `config/` with single Twitch/IVR/provider endpoint owners;
- one HTTP timeout/JSON path and a pure paint CSS generator;
- one owner for setup channel summaries, locale keys and storage addresses;
- generation-scoped 7TV connect/socket lifecycle, including the in-flight window;
- removed dead UI primitives, dead paint registry, dead EventAPI path and an
  unused badge flattener;
- executable layer/cycle guard (static and dynamic imports), tests in typecheck,
  and contract tests for locale and persistence.

Verification on the final tree:

```text
bun run check
  lint       0 warnings, 0 errors
  typecheck  app + node + tests + youtube service, 0 errors
  tests      536 pass, 0 fail (73 files)
  build      ok
```

Remaining deferred items are recorded in §2.2. The only structural one in the
touched area is a per-socket owner token for two concurrent
`ChatFeatureIntegrationService` instances; production has one singleton per
document, so it is documented rather than implemented.
