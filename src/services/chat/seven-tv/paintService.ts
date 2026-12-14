/**
 * 7TV paint → CSS.
 *
 * A paint is protocol data: a gradient/URL function, integer ARGB colours and
 * optional text shadows. This module turns one paint into the inline
 * declarations the renderer applies to an author name or mention. It is
 * stateless; callers that need memoisation own that cache, because they know
 * when their paint objects change.
 */

export interface Paint {
  id: string;
  name: string;
  function: string;
  color: number | null;
  stops: Array<{ at: number; color: number }>;
  shadows?: Array<{
    x_offset: number;
    y_offset: number;
    radius: number;
    color: number;
  }>;
  angle?: number;
  shape?: string;
  image_url?: string;
}

export function generateSevenTVPaintCSS(paint: Paint): string {
  const { function: func, color, stops, shadows, angle, image_url } = paint;

  let css = "";

  // Handle gradients
  if (func === "LINEAR_GRADIENT" && stops && stops.length > 0) {
    const angleValue = angle || 0;
    const gradient = stops
      .map((stop) => {
        const colorHex = "#" + stop.color.toString(16).padStart(6, "0");
        return `${colorHex} ${stop.at * 100}%`;
      })
      .join(", ");

    css += `background: linear-gradient(${angleValue}deg, ${gradient});`;
    css += "background-clip: text;";
    css += "-webkit-background-clip: text;";
    css += "-webkit-text-fill-color: transparent;";
  } else if (func === "RADIAL_GRADIENT" && stops && stops.length > 0) {
    const gradient = stops
      .map((stop) => {
        const colorHex = "#" + stop.color.toString(16).padStart(6, "0");
        return `${colorHex} ${stop.at * 100}%`;
      })
      .join(", ");

    css += `background: radial-gradient(circle, ${gradient});`;
    css += "background-clip: text;";
    css += "-webkit-background-clip: text;";
    css += "-webkit-text-fill-color: transparent;";
  } else if (func === "URL" && image_url) {
    css += `background: url(${image_url});`;
    css += "background-clip: text;";
    css += "-webkit-background-clip: text;";
    css += "-webkit-text-fill-color: transparent;";
    css += "background-size: cover;";
  } else if (color !== null) {
    // Solid color
    const colorHex = "#" + color.toString(16).padStart(6, "0");
    css += `color: ${colorHex};`;
  }

  // Handle shadows
  if (shadows && shadows.length > 0) {
    const shadowStrings = shadows.map((shadow) => {
      const colorHex = "#" + shadow.color.toString(16).padStart(8, "0");
      return `${shadow.x_offset}px ${shadow.y_offset}px ${shadow.radius}px ${colorHex}`;
    });
    css += `text-shadow: ${shadowStrings.join(", ")};`;
  }

  return css;
}
