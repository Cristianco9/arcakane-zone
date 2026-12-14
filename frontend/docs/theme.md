# Color system

The storefront and administration share the semantic tokens in `src/index.css`.
The dark palette starts from charcoal surfaces and gives elevated elements a
slightly lighter background. The light palette starts from a soft gray canvas
and uses warmer, near-white reading surfaces. Both use the existing theme
switch and persistence key.

## Palette and distribution

The approximate triad is Iris (hue 254°), Fern (135°), and Copper (13°).
The swatches below refer to the light theme anchors.

| Hue | Anchor | Role |
| --- | --- | --- |
| Iris | `#5942a6` | Primary actions, links, selected controls, informational states |
| Fern | `#32663f` | Secondary supporting emphasis, success, and availability |
| Copper | `#9c442b` | Purchase and checkout actions |

| Surface | Dark | Light |
| --- | --- | --- |
| Canvas | `#181923` | `#f2f1f5` |
| Reading surface | `#222430` | `#faf9fc` |
| Elevated surface | `#2b2d3b` | `#ffffff` |
| Supporting surface | `#282a39` | `#e8e8ef` |
| Divider | `#464958` | `#d0cddc` |

Use the 60/30/10 split as a composition guideline. Aim for about 60% canvas and
large neutral surfaces, 30% cards, navigation, sections, and subdued supporting
surfaces, and 10% prominent actions and meaningful highlights. Product art
keeps its original colors. Status colors appear with a label or other visible
cue. Photography uses its own scrim where labels sit on top of artwork.

## Semantic tokens

| Use | Utilities or token families |
| --- | --- |
| Page and reading surfaces | `bg-canvas`, `bg-surface`, `bg-elevated`, `bg-supporting` |
| Text hierarchy | `text-content`, `text-secondary-content`, `text-muted` |
| Outlines and separators | `border-control`, `border-divider`, `outline-focus` |
| Primary actions | `bg-primary` with `text-on-primary` and the matching hover and active tokens |
| Purchase actions | `bg-accent` with `text-on-accent` and the matching hover and active tokens |
| Secondary surfaces and states | `bg-subtle`, `bg-hover`, `bg-active`, `bg-disabled` |
| Feedback | Pair `success`, `warning`, `danger`, or `info` with the corresponding `-tint` background |
| Charts and image overlays | Use the semantic CSS variables for chart strokes and fills, and `media-scrim` for labels over artwork |

Use the shared Button, Badge, and form components for new screens. The contrast
tests use WCAG relative luminance and require 4.5:1 for normal text and 3:1 for
control boundaries and focus indicators.

| Pair | Dark | Light |
| --- | ---: | ---: |
| Main text on canvas | 15.51:1 | 13.72:1 |
| Muted text on elevated surface | 6.66:1 | 6.78:1 |
| Primary action text on fill | 8.81:1 | 7.62:1 |
| Purchase action text on fill | 8.17:1 | 6.41:1 |
| Danger text on status surface | 6.44:1 | 5.96:1 |
| Focus ring on canvas | 10.32:1 | 7.44:1 |
| Control boundary on canvas | 4.87:1 | 3.90:1 |

| Feedback | Dark foreground / tint | Light foreground / tint |
| --- | --- | --- |
| Success | `#a7cab0` / `#293e33` | `#32663f` / `#e0ece2` |
| Warning | `#f3c583` / `#443727` | `#79511b` / `#fbedd8` |
| Error | `#f3aabc` / `#492f3b` | `#a02b48` / `#fae5eb` |
| Information | `#c3b3fa` / `#36304e` | `#5942a6` / `#ebe5f8` |

## Visual review

The review covered 23 storefront, account, checkout, and administrative routes
in Chrome at 320, 768, and 1280 CSS pixels in each theme. The browser checks
looked for page-level horizontal overflow, uncaught errors, and axe violations
against the WCAG 2.2 AA target. Wide administrative tables use their own
keyboard-focusable scroll regions.

Each comparison shows the baseline on the left and the updated theme on the
right. Capture pages with a populated local development database to make color
and layout comparisons at the same viewport and content.

- [Home, both themes](theme-review/home.webp)
- [Catalog, both themes](theme-review/catalog.webp)
- [Sign-in, both themes](theme-review/sign-in.webp)
- [Checkout and administrative catalog at 320 px](theme-review/mobile-review.webp)
