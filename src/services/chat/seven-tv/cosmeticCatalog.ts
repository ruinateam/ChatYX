/**
 * 7TV cosmetic definitions arrive either as `cosmetic.create` events or from
 * the cosmetics query. Entitlement events only reference a cosmetic ID, so the
 * definition has to be available before a badge or paint can be drawn.
 */
export type SevenTVBadgeDefinition = {
  id: string;
  data: {
    name: string;
    host: { url: string };
  };
};

export type SevenTVPaintDefinition = {
  id: string;
  data: {
    name: string;
    function?: string;
    color?: number;
    angle?: number;
    repeat?: boolean;
    shape?: string;
    image_url?: string;
    stops: Array<{ at: number; color: number }>;
    shadows: Array<{
      x_offset: number;
      y_offset: number;
      radius: number;
      color: number;
    }>;
  };
};

export type SevenTVCosmeticCatalog = {
  badges: SevenTVBadgeDefinition[];
  paints: SevenTVPaintDefinition[];
};

type Record_ = Record<string, unknown>;

function isRecord(value: unknown): value is Record_ {
  return typeof value === "object" && value !== null;
}

function stringOr(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function numberOrUndefined(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function booleanOrUndefined(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function parseStops(value: unknown): Array<{ at: number; color: number }> {
  if (!Array.isArray(value)) return [];
  return value.flatMap((stop) => {
    if (!isRecord(stop)) return [];
    const at = numberOrUndefined(stop.at);
    const color = numberOrUndefined(stop.color);
    return at === undefined || color === undefined ? [] : [{ at, color }];
  });
}

function parseShadows(value: unknown): SevenTVPaintDefinition["data"]["shadows"] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((shadow) => {
    if (!isRecord(shadow)) return [];
    const x = numberOrUndefined(shadow.x_offset);
    const y = numberOrUndefined(shadow.y_offset);
    const radius = numberOrUndefined(shadow.radius);
    const color = numberOrUndefined(shadow.color);
    return x === undefined || y === undefined || radius === undefined || color === undefined
      ? []
      : [{ x_offset: x, y_offset: y, radius, color }];
  });
}

function parseBadges(value: unknown): SevenTVBadgeDefinition[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((badge) => {
    if (!isRecord(badge)) return [];
    const id = stringOr(badge.id);
    const hostUrl = isRecord(badge.host) ? stringOr(badge.host.url) : "";
    if (!id || !hostUrl) return [];
    return [{ id, data: { name: stringOr(badge.name), host: { url: hostUrl } } }];
  });
}

function parsePaints(value: unknown): SevenTVPaintDefinition[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((paint) => {
    if (!isRecord(paint)) return [];
    const id = stringOr(paint.id);
    if (!id) return [];
    return [{
      id,
      data: {
        name: stringOr(paint.name),
        function: typeof paint.function === "string" ? paint.function : undefined,
        color: numberOrUndefined(paint.color),
        angle: numberOrUndefined(paint.angle),
        repeat: booleanOrUndefined(paint.repeat),
        shape: typeof paint.shape === "string" ? paint.shape : undefined,
        image_url: stringOr(paint.image_url),
        stops: parseStops(paint.stops),
        shadows: parseShadows(paint.shadows),
      },
    }];
  });
}

export function parseSevenTVCosmeticCatalog(
  payload: unknown,
): SevenTVCosmeticCatalog {
  const cosmetics = isRecord(payload) && isRecord(payload.data)
    ? payload.data.cosmetics
    : undefined;
  if (!isRecord(cosmetics)) return { badges: [], paints: [] };
  return {
    badges: parseBadges(cosmetics.badges),
    paints: parsePaints(cosmetics.paints),
  };
}

/**
 * 7TV serves badges as `…/3x.webp`; the extension-less path answers with a
 * redirect, which costs an extra round trip and can be cached as a failure by
 * a proxy that does not follow it.
 */
export function createSevenTVBadgeUrl(hostUrl: string, scale = 3): string {
  const base = (hostUrl.startsWith("//") ? `https:${hostUrl}` : hostUrl)
    .replace(/\/+$/, "");
  return `${base}/${scale}x.webp`;
}
