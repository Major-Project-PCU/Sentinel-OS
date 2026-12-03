---
name: SentinelOS
description: One calm window for your Windows PC. Settings-style rows that explain, in plain words, what the machine is doing.
colors:
  desk: "#e7eaee"
  window: "#f7f8fa"
  card: "#ffffff"
  card-hover: "#fbfcfd"
  sunken: "#f0f2f5"
  stroke: "#e1e4e8"
  stroke-strong: "#cdd2d9"
  ink: "#1b1b1f"
  ink-2: "#474c55"
  ink-3: "#5d636d"
  blue: "#1a5fd6"
  blue-hover: "#154fb4"
  blue-press: "#11419a"
  blue-ink: "#0f4fc2"
  blue-tint: "#e7eefb"
  blue-tint-2: "#d6e2f8"
  sev-high: "#b42d18"
  sev-high-tint: "#fbe9e5"
  sev-medium: "#8f5000"
  sev-medium-tint: "#fdf0dc"
  sev-low: "#5b616b"
  sev-low-tint: "#eef0f3"
  ok: "#1d7434"
  ok-tint: "#e3f3e7"
  code-ground: "#1f2329"
  code-ink: "#e8eaee"
typography:
  display:
    fontFamily: "Mona Sans Variable, system-ui, sans-serif"
    fontSize: "clamp(3.5rem, 8.2vw, 6rem)"
    fontWeight: 780
    lineHeight: 0.95
    letterSpacing: "-0.035em"
    fontVariation: "'wdth' 125"
  headline:
    fontFamily: "Mona Sans Variable, system-ui, sans-serif"
    fontSize: "clamp(2rem, 3.4vw, 2.75rem)"
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: "-0.025em"
    fontVariation: "'wdth' 115"
  title:
    fontFamily: "Mona Sans Variable, system-ui, sans-serif"
    fontSize: "clamp(1.75rem, 2.8vw, 2.25rem)"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.025em"
    fontVariation: "'wdth' 115"
  subtitle:
    fontFamily: "Mona Sans Variable, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 680
    lineHeight: 1.2
    letterSpacing: "-0.015em"
    fontVariation: "'wdth' 110"
  row-title:
    fontFamily: "Mona Sans Variable, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.35
  lede:
    fontFamily: "Mona Sans Variable, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.5
  body:
    fontFamily: "Mona Sans Variable, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
  body-prose:
    fontFamily: "Mona Sans Variable, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.65
  small:
    fontFamily: "Mona Sans Variable, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Mona Sans Variable, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 650
    lineHeight: 1.5
    letterSpacing: "0.02em"
  mono:
    fontFamily: "Cascadia Mono, Cascadia Code, Consolas, ui-monospace, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
rounded:
  label: "4px"
  control: "6px"
  card: "8px"
  frame: "12px"
spacing:
  row-gap: "4px"
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  2xl: "48px"
  section: "96px"
  titlebar: "52px"
  pane: "272px"
components:
  button-primary:
    backgroundColor: "{colors.blue}"
    textColor: "{colors.card}"
    typography: "{typography.row-title}"
    rounded: "{rounded.control}"
    padding: "6px 16px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "{colors.blue-hover}"
    textColor: "{colors.card}"
  button-primary-active:
    backgroundColor: "{colors.blue-press}"
    textColor: "{colors.card}"
  button-secondary:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "6px 16px"
    height: "36px"
  button-secondary-hover:
    backgroundColor: "{colors.card-hover}"
    textColor: "{colors.ink}"
  button-large:
    padding: "10px 22px"
    height: "48px"
  setting-row:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "12px 20px 12px 16px"
    height: "68px"
  setting-row-hover:
    backgroundColor: "{colors.card-hover}"
  row-icon:
    backgroundColor: "{colors.sunken}"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.control}"
    size: "40px"
  row-icon-high:
    backgroundColor: "{colors.sev-high-tint}"
    textColor: "{colors.sev-high}"
    rounded: "{rounded.control}"
    size: "40px"
  section-icon:
    backgroundColor: "{colors.blue-tint}"
    textColor: "{colors.blue-ink}"
    rounded: "{rounded.card}"
    size: "48px"
  severity-high:
    backgroundColor: "{colors.sev-high-tint}"
    textColor: "{colors.sev-high}"
    typography: "{typography.label}"
    rounded: "{rounded.label}"
    padding: "2px 8px 2px 6px"
  severity-medium:
    backgroundColor: "{colors.sev-medium-tint}"
    textColor: "{colors.sev-medium}"
    typography: "{typography.label}"
    rounded: "{rounded.label}"
    padding: "2px 8px 2px 6px"
  severity-low:
    backgroundColor: "{colors.sev-low-tint}"
    textColor: "{colors.sev-low}"
    typography: "{typography.label}"
    rounded: "{rounded.label}"
    padding: "2px 8px 2px 6px"
  severity-ok:
    backgroundColor: "{colors.ok-tint}"
    textColor: "{colors.ok}"
    typography: "{typography.label}"
    rounded: "{rounded.label}"
    padding: "2px 8px 2px 6px"
  nav-item:
    textColor: "{colors.ink-2}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "40px"
  nav-item-current:
    backgroundColor: "{colors.blue-tint}"
    textColor: "{colors.blue-ink}"
    rounded: "{rounded.control}"
    height: "40px"
  find-box:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink-3}"
    rounded: "{rounded.control}"
    padding: "0 8px 0 12px"
    height: "34px"
  step-number:
    backgroundColor: "{colors.blue-tint}"
    textColor: "{colors.blue-ink}"
    rounded: "{rounded.control}"
    size: "40px"
  code-block:
    backgroundColor: "{colors.code-ground}"
    textColor: "{colors.code-ink}"
    typography: "{typography.mono}"
    rounded: "{rounded.card}"
    padding: "38px 18px 16px"
---

# Design System: SentinelOS

This file records the visual world of the SentinelOS marketing and documentation site in `website/` (home, download, about and the generated guides). It is the system of record for that world. The desktop app in `src/` still carries its older dark look; it will adopt this world in its own redesign, and until then the app's screens on the site are the only place the old look appears.

## Overview

**Creative North Star: "The Settings Window"**

The whole site is one calm desktop window resting on a cool grey desk, the way Windows Settings holds everything about a PC in one place. A slim title bar carries the brand, a guide search and a GitHub link; a navigation pane on the left lists the app's modules, the site pages and a pinned download action; the content pane on the right reads like a Settings page. Window chrome is translated, not copied: no Windows logos, no Segoe, no fake traffic lights.

The core unit is the setting row: a white card with a tinted icon square, a title, a one-line description and a value or chevron at the right. Rows open in place to reveal evidence, such as rule weights, file paths and score arithmetic, set in aligned tabular columns. Information density is moderate and orderly; numbers are data, so every figure uses tabular digits and sits in a column it can be compared in.

The voice is calm over alarm. One signal blue marks the current place and the main action; everything else is ink on near-white. Red, amber and green exist only to grade findings and always arrive with a word and an icon. Depth is a quiet stack of desk, window and cards, separated by hairline strokes more than by shadow.

**Key Characteristics:**
- One window frame on a desk, inset from the screen edges on wide screens, edge to edge below 960px.
- Settings-style rows as the core component, expandable in place with a rotating chevron.
- One typeface, Mona Sans, with the width axis carrying hierarchy: expanded for display, normal for UI.
- One accent, signal blue, for the selected nav item, the primary action and section icons.
- Severity colour only on findings, always with a word and a Phosphor icon.
- Real app screens framed as a window inside the window, one per section.

## Colors

A cool, near-white neutral world with one saturated blue and a strictly fenced severity palette.

### Primary
- **Signal Blue** (blue): the primary button, the pane's pinned download action, the focus ring, the lit scanner station and the brand mark's ground. Hover deepens to **Pressed Blue** (blue-hover) and press to **Night Blue** (blue-press).
- **Link Blue** (blue-ink): text in blue, for links, the current nav item, section icons and step numbers. Slightly darker than Signal Blue so small text keeps AA contrast on tints.
- **Selection Tint** (blue-tint): the current nav item, the sliding pane indicator, section icon squares, step numbers, search hits and guide callouts. **Selection Tint Deep** (blue-tint-2) is the text-selection colour, callout border and lit-station border.

### Tertiary (severity, fenced)
- **Brick Red** (sev-high) on **Blush** (sev-high-tint): HIGH and CRITICAL findings and the icon square of a high-risk row.
- **Umber** (sev-medium) on **Cream** (sev-medium-tint): MEDIUM findings.
- **Slate** (sev-low) on **Mist** (sev-low-tint): LOW findings. Low is grey on purpose, so mild findings stay calm.
- **Forest** (ok) on **Mint** (ok-tint): a clean result and the "copied" confirmation on copy buttons.

### Neutral
- **Desk Grey** (desk): the page background behind the window.
- **Window White** (window): the window body, table heads in guides and the "not reported" band.
- **Card White** (card): rows, cards, buttons, the find box, dialogs. **Card Hover** (card-hover) is its hover state.
- **Sunken Grey** (sunken): neutral icon squares, inline code ground, quiet hover fills.
- **Hairline** (stroke): card borders, row dividers, table rules. **Hairline Strong** (stroke-strong): window border, button and input borders, dashed borders on planned items.
- **Ink** (ink): headings and primary text. **Ink 2** (ink-2): descriptions, ledes, secondary text. **Ink 3** (ink-3): captions, notes, metadata, muted icons.
- **Code Ground** (code-ground) with **Code Ink** (code-ink): fenced code blocks only, the single dark surface in the world.

### Named Rules
**The One Signal Rule.** Signal Blue marks where you are and what to do next: the current nav item, the primary action, a section's icon. It never decorates, never fills a large area and never colours body text beyond links.

**The Severity Fence Rule.** Red, amber and green appear only on findings and results, and every use carries a word (HIGH, MEDIUM, LOW, CRITICAL, or a plain status) and a Phosphor icon. Colour alone never carries meaning.

## Typography

**Display Font:** Mona Sans Variable (with system-ui, sans-serif)
**Body Font:** Mona Sans Variable (with system-ui, sans-serif)
**Label/Mono Font:** Cascadia Mono, Cascadia Code, Consolas, ui-monospace (the system monospace stack, for code, rule ids, paths and hashes)

**Character:** One face does all the work. The width axis steps up with importance, so headings feel expanded and confident while UI text stays compact and readable; weight steps (500, 550, 600, 650, 700, 780) do the rest.

### Hierarchy
- **Display** (780, clamp(3.5rem, 8.2vw, 6rem), 0.95, width 125%): the product name on the home page only.
- **Headline** (700, clamp(2rem, 3.4vw, 2.75rem), 1.08, width 115%): page titles on download, about and each guide's H1.
- **Title** (700, clamp(1.75rem, 2.8vw, 2.25rem), 1.1, width 115%): module section headings on the home page. The closing download panel uses a heavier, wider variant (760, width 122%).
- **Subtitle** (680, 1.5rem, 1.2, width 110%): guide H2s; guide H3 is 650 at 1.1875rem.
- **Row title** (600, 1rem, 1.35): setting row titles, step titles, station names (650, width 110%).
- **Lede** (400, 1.125rem, 1.5, Ink 2, max 62ch): the line under a page or hero title; the home hero uses up to 1.3125rem.
- **Body** (400, 1rem, 1.55): page text, max 68ch. Guide prose uses 1.65 line height, max 72ch.
- **Small** (400, 0.875rem, 1.45): row descriptions, table cells, footer links.
- **Label** (650, 0.75rem, 0.02em): severity labels (uppercase words in the markup), the guide pane's group titles, "On this page", table heads in rule tickets.

### Named Rules
**The Width Ladder Rule.** Hierarchy climbs the width axis: 100% for UI and body, 110% for small headings and the brand, 112 to 115% for page and section titles, 122 to 125% for the single display moment. Do not add a second typeface to create contrast.

**The Tabular Numbers Rule.** Every score, weight, count, size and PID uses tabular figures and sits right-aligned in its column.

## Layout

The page is a window: on screens 960px and wider it is inset from the edges by clamp(16px, 2.8vw, 48px), capped at 1680px wide, with a 12px top radius and no bottom edge, so it runs off the bottom of the desk. Inside, a sticky 52px title bar sits over a two-column shell: a 272px sticky navigation pane and a fluid content pane (padding 8px 48px 0 24px).

Content columns are capped: home sections at 1120px, section heads at 820px, sub-pages at 920px, guide text at 760px with a 220px "On this page" rail and a 56px gap. Rows stack with a 4px gap, so a group of rows reads as one list. Home sections are separated by 96px (72px on phones). Split sections pair one real app screen with a column of rows at 1.55 to 1, and flip sides alternately.

Breakpoints: below 1240px the guide rail disappears; below 1180px split sections stack with the screen first; below 960px the window loses its inset, border and shadow and the pane becomes a drawer from the left (min(320px, 86vw)) with a dimmed page behind; below 900px scanner stations and severity bands become vertical lists; below 640px row values move under their text, the find box fills the bar and the hero's actions move above the example rows.

## Elevation & Depth

Depth is mostly tonal: Desk Grey, then Window White, then Card White, each edge drawn with a 1px hairline. Shadows are reserved for three things: the window itself, the real app screens that sit inside it, and things that float above the page (the search dialog and the mobile drawer). Cards and rows have no shadow at rest or on hover.

### Shadow Vocabulary
- **Window** (`box-shadow: 0 1px 2px rgb(27 27 31 / 0.04), 0 12px 32px -12px rgb(27 27 31 / 0.12)`): the site window on the desk.
- **Screen** (`box-shadow: 0 1px 2px rgb(27 27 31 / 0.05), 0 20px 40px -24px rgb(27 27 31 / 0.3)`): a framed app screenshot, a window inside the window.
- **Pop** (`box-shadow: 0 2px 4px rgb(27 27 31 / 0.06), 0 16px 40px -8px rgb(27 27 31 / 0.18)`): the search dialog and the navigation drawer.

### Named Rules
**The Hairline First Rule.** Separate surfaces with a 1px Hairline and a step in tone before reaching for a shadow. A shadow means "this is a window" or "this floats", never "this is a card".

## Shapes

Corners are gently rounded and tied to role: 4px for labels, keycaps, inline code and small hover fills; 6px for controls (buttons, nav items, the find box, icon squares); 8px for cards, rows, screens and code blocks; 12px for large frames (the window's top corners, the release card, the closing download panel). The brand mark is a 7/32 rounded square holding a shield and tick.

Borders are 1px solid. Buttons and the find box carry a slightly darker bottom edge (#b9bfc8, or Night Blue on the primary button), a quiet keycap bevel that echoes the `kbd` keys. Dashed strokes have exactly one meaning: planned, not built (planned module rows) or a boundary inside evidence (the origin block under a rule ticket). Icons sit in square tiles (40px in rows, 48px for section heads, 36px on phones), never in circles.

## Components

### Buttons
Quiet and solid, like a desktop dialog button.
- **Shape:** gently rounded (6px), min height 36px, padding 6px 16px, 600 weight at 0.9375rem, icon 18px with a 10px gap.
- **Primary:** Signal Blue fill, white text, Night Blue bottom edge. Hover Pressed Blue, press Night Blue.
- **Secondary:** Card White with a Hairline Strong border and darker bottom edge; hover to Card Hover.
- **Large:** 48px min height, 10px 22px padding, 1.0625rem; may carry a second line (0.8125rem, 500) for the release version.
- **Press:** every button moves down 1px on press (120ms, ease-out). Focus is a 2px Signal Blue outline at 2px offset.
- **Text link with arrow:** 600 weight, blue, a 16px arrow that slides 3px right on hover.

### Severity labels
- **Style:** a 4px-rounded tint chip, label type (0.75rem, 650, 0.02em), a 14px Phosphor icon before an uppercase word: warning-octagon for HIGH and CRITICAL, warning for MEDIUM, info for LOW.
- **State:** static. On phones the chip may hide inside a finding's row summary only when the row's title and icon already state the severity.

### Setting rows
The signature component. A row is a 68px-minimum white card (8px radius, 1px Hairline) on a three-column grid: a 40px icon tile, the title and description, and a right-aligned value or chevron.
- **Icon tile:** Sunken Grey with an Ink 2 icon (22px); Blush with a Brick Red icon only when the row is a high-risk finding.
- **Value:** Ink 2 at 0.875rem, or Ink at 650 for a fixed fact; a blue 600 link when the value is an action.
- **Expandable:** a native details element. The chevron rotates 180 degrees (220ms) and the row grows to its new height (260ms open, 200ms close, ease-out), with no JavaScript required to open. The body sits under a Hairline with a 72px left indent, aligning with the title.
- **Planned:** transparent ground, dashed Hairline Strong border, dashed hollow icon tile, Ink 3 icon.

### Evidence tables (ledger and ticket)
Rule tickets and the score ledger are borderless tables at 0.875rem: Hairline rules between rows, right-aligned tabular numbers at 650, rule ids in monospace Ink 2, and a 1px Ink rule above the total. An origin block (path, process) follows under a dashed rule, as a two-column definition list.

### Cards / Containers
- **Corner Style:** 8px for rows, stations, steps and pager links; 12px for release and closing panels.
- **Background:** Card White on Window White.
- **Shadow Strategy:** none; see Elevation & Depth.
- **Border:** 1px Hairline; hover may move to Hairline Strong.
- **Internal Padding:** 16 to 20px for rows and stations, 24px for the release card, 36px 40px for the closing download panel.

### Inputs / Fields
- **Find box (title bar):** a 34px button styled as a field, Card White, Hairline Strong border with a darker bottom edge, 16px magnifying-glass icon, Ink 3 placeholder and a `kbd` hint. Hover to Card Hover.
- **Search dialog:** a 640px native dialog, 10px radius, Pop shadow, 56px borderless input at 1.0625rem; results highlight with Selection Tint.

### Navigation
- **Pane items:** 40px tall, 6px radius, 20px Phosphor icon, 0.9375rem at 500 in Ink 2. Hover is a 4.5% ink wash; the current item is Selection Tint with Link Blue text at 620.
- **Scroll spy:** on the home page one tint highlight slides between items (260ms ease-out) as sections pass a line a third of the way down the viewport.
- **Pane foot:** the primary "Get SentinelOS" button pinned at the bottom with a small platform note; hidden on the download page.
- **Guides:** the pane lists every guide in small groups (34px items, 0.875rem); the right rail "On this page" marks the current heading with Selection Tint.
- **Mobile:** below 960px the pane is a drawer that slides in (240ms ease-out) over a 24% ink dim, closed by Escape, a link or a click outside.

### Window screens
A real app screenshot framed as a window: Card White, Hairline Strong border, 8px radius, Screen shadow, an optional 36px bar with the brand mark and title, and a muted caption under a Hairline. One dominant screen per section, never a collage.

### Scanner stations and severity bands
- **Stations:** five numbered cards in a row (a column on narrow screens) joined by short Hairline Strong connectors; each has a Sunken icon tile that turns Signal Blue with a white icon when the station lights, in order, as it scrolls into view.
- **Severity bands:** a five-cell scale whose column widths follow the true score ranges (20, 20, 20, 20, 21), each cell a tabular range plus a severity label and word, above an 8px ruler that fills from 0 to 100 once.

### Code blocks
Code Ground with Code Ink, 8px radius, monospace 0.875rem at 1.6, a small language label top left and a copy button top right that turns Forest with "Copied" on success. Inline code is a 4px Sunken chip with a Hairline border.

### Numbered steps
Install steps are white cards with a 40px Selection Tint tile holding the step number in Link Blue, 700, tabular. Numbers appear only where the order is real.

## Do's and Don'ts

### Do:
- **Do** build new pages inside the window frame: title bar, navigation pane, content pane, using the tokens above.
- **Do** present facts as setting rows (icon tile, title, description, value), and put detail inside an expandable row rather than on a new page.
- **Do** show every flag with its origin ticket: the rule id, its weight, and the file or process it came from.
- **Do** set every number in tabular figures, right-aligned in a column.
- **Do** climb the width axis for hierarchy (100% UI, 110 to 115% headings, 125% display) instead of adding a typeface.
- **Do** use one real app screen per section, framed as a window inside the window.
- **Do** keep motion short and quiet (120ms hovers, 200 to 260ms expansions, ease-out cubic-bezier(0.16, 1, 0.3, 1)) and respect reduced motion.
- **Do** keep visible focus: a 2px Signal Blue outline at 2px offset.

### Don't:
- **Don't** use em dashes anywhere, in copy, alt text, captions or this file. Use commas, colons or full stops.
- **Don't** use gradients of any kind, including gradient text, gradient fills and gradient overlays.
- **Don't** use any icon set other than Phosphor (regular weight, inlined as SVG); no emoji, no glyph icons, no icon fonts.
- **Don't** use red, amber or green for anything but severity and results, and never without a word and an icon beside the colour.
- **Don't** say "malware" as a verdict; the strongest word a finding gets is "high risk".
- **Don't** claim "open source" anywhere.
- **Don't** show planned modules as available; planned items use the dashed row and say so.
- **Don't** fall back to the category default: centred hero, gradient blob, three feature cards, logo strip.
- **Don't** copy Windows itself: no Windows logos, no Segoe, no imitation window controls.
- **Don't** put shadows on cards or rows; shadows belong to windows, screens and floating layers.
- **Don't** invent users, testimonials, download counts or reviews to fill a section.
