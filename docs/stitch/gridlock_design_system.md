---
name: "GRIDLOCK Architectural Simulation System"
description: "A dark-mode obsidian architectural model and urban logistics simulation design system with deep charcoal surfaces, crisp off-white typography, and luminous signal-orange, amber, and emerald accents."
---

## Overview

GRIDLOCK is a real-time urban logistics and traffic simulation platform set in Guwahati, India. Its visual language draws from studio-lit night architectural scale models, precision cartography, and modern dark-mode telemetry interfaces. The interface prioritizes the interactive 3D city as the centerpiece, framing it with deep obsidian charcoal surfaces, crisp hairline divisions, and high-contrast off-white typography. Every control, readout, and panel serves a direct operational purpose—eliminating decorative badges and visual noise in favor of tactile clarity and spatial storytelling.

## Colors

The palette is anchored in deep obsidian charcoal surfaces (`#0B0B0C` to `#2D2D33`) and crisp off-white ink (`#F4F4F5`), paired with restrained luminous accents:

- **Primary (Signal Orange `#FF7A1A`):** Used for active simulation controls, selected navigation states, primary actions, data-viz highlights, and focused inspection rings.
- **Secondary (Warm Amber `#FFB04D`):** Used for active delivery incidents, rush-hour surges, congestion warnings, and high-priority rider routes.
- **Tertiary (Brahmaputra Emerald `#34D399`):** Used for on-time performance, clear arterial corridors, positive deltas, and completed delivery states.
- **Semantic Status:** `success` (`#34D399`), `warning` (`#FFB04D`), and `error` (`#F87171`) communicate operational state strictly—never used decoratively.

```yaml
colors:
  primary: "#FF7A1A"
  on-primary: "#1A0800"
  primary-container: "#3B1A06"
  on-primary-container: "#FFD8BF"
  secondary: "#FFB04D"
  on-secondary: "#261400"
  secondary-container: "#332008"
  on-secondary-container: "#FFE0B2"
  tertiary: "#34D399"
  on-tertiary: "#00291B"
  tertiary-container: "#0A2E22"
  on-tertiary-container: "#A7F3D0"
  success: "#34D399"
  on-success: "#00291B"
  warning: "#FFB04D"
  on-warning: "#261400"
  error: "#F87171"
  on-error: "#2A0505"
  error-container: "#3B0D0D"
  on-error-container: "#FECACA"
  background: "#0B0B0C"
  on-background: "#F4F4F5"
  surface: "#0B0B0C"
  surface-dim: "#070708"
  surface-bright: "#34343B"
  surface-container-lowest: "#111113"
  surface-container-low: "#17171A"
  surface-container: "#1E1E22"
  surface-container-high: "#252529"
  surface-container-highest: "#2D2D33"
  on-surface: "#F4F4F5"
  surface-variant: "#26262A"
  on-surface-variant: "#A1A1AA"
  outline: "#52525B"
  outline-variant: "#26262A"
  inverse-surface: "#F4F4F5"
  inverse-on-surface: "#111113"
  inverse-primary: "#9A3412"
  river-water: "#122B38"
  river-depth: "#0B1D26"
  terrain-hill: "#18241E"
  terrain-park: "#1E2E26"
  road-asphalt: "#1E2024"
  road-flyover: "#2A2D33"
```

## Typography

GRIDLOCK pairs **Alata** for architectural display and section headings with **Instrument Sans** for dense operational UI and **Source Code Pro** for live simulation clocks, coordinates, tabular metrics, and route IDs. All numerical metrics, timestamps, and percentages use `tabular-nums` so live simulation updates never cause layout jitter.

```yaml
typography:
  display-lg:
    fontFamily: "Alata"
    fontSize: 36px
    fontWeight: 400
    lineHeight: 42px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Alata"
    fontSize: 28px
    fontWeight: 400
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Alata"
    fontSize: 24px
    fontWeight: 400
    lineHeight: 30px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Alata"
    fontSize: 18px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Instrument Sans"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  title-sm:
    fontFamily: "Instrument Sans"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 19px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 17px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.2px
```

## Layout & Spacing

The primary simulation workspace dedicates at least 80% of the `1440×900` viewport to the interactive isometric Guwahati canvas, with floating HUD controls anchored cleanly to the perimeter so the city remains unobstructed. The Analytics view uses a structured 12-column grid with generous breathing room and consistent `20px`–`24px` gutters on a `4px` base spacing unit.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

Depth is achieved through **tonal surface layering** and **crisp 1px hairline borders** (`outline-variant`) rather than heavy drop shadows. Floating map HUDs (metrics bar, timeline dock, inspection cards, and the expandable operations drawer) sit on `surface-container-lowest` (`#111113`) with a subtle `1px` `outline-variant` border and minimal architectural shadow (`0 8px 24px rgba(0, 0, 0, 0.45)`), evoking precision dark-anodized instrument panels resting over a night scale model. Avoid backdrop blur and glassmorphism.

## Shapes

Corners are crisp and architectural—tighter than consumer apps—to reinforce precision engineering.

```yaml
rounded:
  xs: 2px
  sm: 4px
  DEFAULT: 6px
  md: 8px
  lg: 10px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, mechanical, and purposeful. UI controls respond immediately (`100ms`), while expandable panels and inspection cards slide or fade with clean deceleration (`220ms`). On the isometric canvas, delivery riders and traffic vehicles glide smoothly along spline road paths, and traffic signals cycle at realistic intervals without distracting pulsing effects.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  panel-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  panel-exit:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

Copy is concise, technical, and grounded in Guwahati's real geography and logistics operations (GS Road, Fancy Bazaar, Pan Bazaar, Six Mile Flyover, Saraighat Bridge, Beltola, Dispur, Zoo Road, Brahmaputra Riverfront).

- **Capitalisation:** Sentence case for all panel titles, buttons, and table headers; uppercase monospace (`tabular-nums`) only for compact telemetry codes (e.g., `ORD-4821`, `RDR-19`).
- **Action Labels:** Direct verb-object pairs (`Pause Simulation`, `Reset Scenario`, `Inspect Route`, `Export Report`).
- **Numbers & Units:** Distances in `km`, speeds in `km/h`, durations in `min` or `s`, currency in `₹`, and percentages to one decimal place (`94.2%`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
