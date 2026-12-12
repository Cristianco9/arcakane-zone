/// <reference types="node" />

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const stylesheet = readFileSync("src/index.css", "utf8");

function readTheme(selector: string) {
  const declaration = stylesheet.split(`${selector} {`)[1]?.split("}")[0] ?? "";
  return new Map(
    Array.from(
      declaration.matchAll(/--ui-([\w-]+): #([\da-f]{6});/gi),
      ([, token, value]) => [token, value],
    ),
  );
}

function luminance(hex: string) {
  const channels = [0, 2, 4].map((offset) => {
    const channel = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

const pairs = [
  ["content", "canvas", 4.5],
  ["secondary-content", "surface", 4.5],
  ["muted", "elevated", 4.5],
  ["muted", "active", 4.5],
  ["primary", "canvas", 4.5],
  ["primary", "primary-tint", 4.5],
  ["on-primary", "primary", 4.5],
  ["on-primary", "primary-hover", 4.5],
  ["on-primary", "primary-active", 4.5],
  ["on-accent", "accent", 4.5],
  ["on-accent", "accent-hover", 4.5],
  ["on-accent", "accent-active", 4.5],
  ["secondary", "secondary-tint", 4.5],
  ["success", "success-tint", 4.5],
  ["warning", "warning-tint", 4.5],
  ["danger", "danger-tint", 4.5],
  ["info", "info-tint", 4.5],
  ["focus", "canvas", 3],
  ["focus", "elevated", 3],
  ["control", "canvas", 3],
  ["control", "elevated", 3],
  ["disabled-content", "disabled", 4.5],
  ["on-media", "media-scrim", 4.5],
] as const;

describe.each([["dark", ":root"], ["light", ':root[data-theme="light"]']])("%s theme", (_, selector) => {
  const palette = readTheme(selector);
  it.each(pairs)("%s on %s meets a %s:1 contrast ratio", (foreground, background, threshold) => {
    const foregroundValue = palette.get(foreground);
    const backgroundValue = palette.get(background);
    expect(foregroundValue).toBeDefined();
    expect(backgroundValue).toBeDefined();
    const first = luminance(foregroundValue!);
    const second = luminance(backgroundValue!);
    expect((Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)).toBeGreaterThanOrEqual(threshold);
  });
});
