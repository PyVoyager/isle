// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 zickrian

import {AI} from './palette.js';

// What is behind is blurred and toned in one pass (glass.js): its lightness mapped to lo + span × l^gamma, its
// colour kept × saturation (`small` on a closed island or an alert, `large` open), a sheen and a glow added.
const LOOKS = {
    black: {fill: [0, 0, 0, 1], solid: [0, 0, 0], edge: null, blur: null},
    // Clear glass, thick at its edge: what is behind it lightly blurred, its shapes and colours still there, a little
    // darkened; a light backdrop held deeper from a fifth of the way up.
    glass: {fill: [0.03, 0.04, 0.05, 0.22], solid: [0.12, 0.13, 0.15],
        edge: {color: [1, 1, 1], top: 0.16, bottom: 0.1},
        blur: {radius: 14, brightness: 1, small: 0.95, large: 1.15, lo: 0.03, span: 0.64, gamma: 1, deep: 0.52,
            knee: 0.22, sheen: 0.03, glow: 0.05, lens: 26, band: 24, spread: 0.7, rim: 0.5, rimWidth: 1.1}},
    // Clear Glass (#81): the same blur and edge under a much thinner smoke, more of what is behind let through, its
    // colours as they are; a light backdrop still held deeper from a quarter of the way up, less than Glass holds it.
    clear: {fill: [0.02, 0.025, 0.035, 0.07], solid: [0.12, 0.13, 0.15],
        edge: {color: [1, 1, 1], top: 0.16, bottom: 0.1},
        blur: {radius: 14, brightness: 1, small: 1.0, large: 1.15, lo: 0.02, span: 0.88, gamma: 1, deep: 0.58,
            knee: 0.26, sheen: 0.02, glow: 0.05, lens: 24, band: 26, spread: 0.8, rim: 0.55, rimWidth: 1.1}},
    // Crystal (#155): flowing clear glass with no smoke, as Blur my Shell's Vapor Glass draws a pill. What is behind
    // keeps its light and colour, blurred less than Glass (text in a window behind must not read through), and flows
    // in waves that grow from the middle out (`frost`, `ripple`),
    // its red and blue a little apart, under a fine grain; at the edge it is bent far in as a round bezel (`lens` px
    // thick, `band` deep at most), the colour behind gathered there under a line of light along the top and bottom.
    // Dark and middling colours come through as they are; the lighter one is, the deeper it is held, so white text
    // still reads over a white page.
    crystal: {fill: [0, 0, 0, 0], solid: [0.2, 0.21, 0.23],
        edge: {color: [1, 1, 1], top: 0.16, bottom: 0.1},
        blur: {radius: 12, brightness: 1, small: 1, large: 1, lo: 0, span: 1, gamma: 1, deep: 0.6, knee: 0.3,
            sheen: 0, glow: 0, lens: 22, band: 54, spread: 0.117, rim: 0, rimWidth: 1, frost: 0.1, ripple: 0.5, grain: 0.1}},
};

// Glass at its darkest (Settings' tint at 100): dark smoked glass, as GNOME's blurred menus look: what is behind
// blurred, its light dimmed to about two fifths and its colour kept, under a thin dark smoke; a faint rim.
const DARK_GLASS = {fill: [0.02, 0.025, 0.03, 0.3], solid: [0.06, 0.07, 0.07],
    edge: {top: 0.07, bottom: 0.04},
    blur: {radius: 40, small: 0.7, large: 0.85, lo: 0, span: 0.48, gamma: 1, deep: 0.25, knee: 0.55, sheen: 0, glow: 0,
        lens: 0, band: 20, spread: 0, rim: 0, rimWidth: 1.1}};

const SYSTEM_DARK = {
    fill: [0.141, 0.141, 0.149, 1],
    solid: [0.141, 0.141, 0.149],
    edge: {color: [1, 1, 1], top: 0.12, bottom: 0.06},
    blur: null,
};

const SYSTEM_LIGHT = {
    fill: [0.965, 0.965, 0.973, 1],
    solid: [0.965, 0.965, 0.973],
    edge: {color: [0, 0, 0], top: 0.08, bottom: 0.14},
    blur: null,
};

const SYSTEM_INK_LIGHT = [0.11, 0.11, 0.13];
const SYSTEM_INK_DARK = [1, 1, 1];
const DARK_CONTRAST_INK = [0.094, 0.098, 0.149];
const LIGHT_AI_TONE = [0.22, 0.23, 0.27];
const DEFAULT_ACCENT = [0x35 / 255, 0x84 / 255, 0xe4 / 255];

const YARU_ACCENTS = [
    [/^Yaru-blue(?:-|$)/i, 'blue'],
    [/^Yaru-purple(?:-|$)/i, 'purple'],
    [/^Yaru-red(?:-|$)/i, 'red'],
    [/^Yaru-(?:sage|olive|viridian)(?:-|$)/i, 'green'],
    [/^Yaru-(?:bark|wartybrown)(?:-|$)/i, 'bark'],
    [/^Yaru-magenta(?:-|$)/i, 'magenta'],
    [/^Yaru-prussiangreen(?:-|$)/i, 'teal'],
    [/^Yaru(?:-dark)?$/i, 'orange'],
];

const YARU_ACCENT_RGB = {
    orange: [0xe9 / 255, 0x54 / 255, 0x20 / 255],
    blue: [0x00 / 255, 0x73 / 255, 0xe5 / 255],
    purple: [0x77 / 255, 0x64 / 255, 0xd8 / 255],
    red: [0xda / 255, 0x34 / 255, 0x50 / 255],
    green: [0x65 / 255, 0x7b / 255, 0x69 / 255],
    bark: [0x78 / 255, 0x78 / 255, 0x59 / 255],
    magenta: [0xb3 / 255, 0x4c / 255, 0xb3 / 255],
    teal: [0x30 / 255, 0x82 / 255, 0x80 / 255],
};

let current = 'black';
/** The look taken from Blur My Shell while Isle follows it (see `setFollowed`), or null. */
let followed = null;
/** Glass with Settings' tint applied (see `setTheme`). */
let tinted = LOOKS.glass;
let systemScheme = 'dark';
let systemLook = SYSTEM_DARK;
let currentPalette = null;

const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = v => Math.min(1, Math.max(0, v));

/** WCAG sRGB relative luminance in 0..1. */
export function luminance([r, g, b]) {
    const lin = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Whether an RGB colour in 0..1 has WCAG relative luminance above 0.5. */
export function isLightColor(rgb) {
    return luminance(rgb) > 0.5;
}

/** WCAG contrast ratio between two RGB colours in 0..1. */
export function contrastRatio(a, b) {
    const la = luminance(a), lb = luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Formats an RGB 0..1 triple as '#rrggbb'. */
export function rgbHex([r, g, b]) {
    return `#${[r, g, b].map(c => Math.round(clamp01(c) * 255).toString(16).padStart(2, '0')).join('')}`;
}

/** Formats an RGB 0..1 triple (with optional alpha) as CSS rgb()/rgba(). */
export function rgbaCss([r, g, b], a = 1) {
    const [rr, gg, bb] = [r, g, b].map(c => Math.round(clamp01(c) * 255));
    return a >= 1 ? `rgb(${rr}, ${gg}, ${bb})` : `rgba(${rr}, ${gg}, ${bb}, ${Number(clamp01(a).toFixed(3))})`;
}

/** Composites `top` (with `alpha`) over `base`. */
export function blendRgb(base, top, alpha) {
    const a = clamp01(alpha);
    return base.map((c, i) => clamp01(c * (1 - a) + top[i] * a));
}

/** Shifts RGB channels towards 1 (delta > 0) or 0 (delta < 0). */
export function shiftLightness(rgb, delta) {
    return rgb.map(c => delta >= 0 ? clamp01(c + (1 - c) * delta) : clamp01(c * (1 + delta)));
}

/** Picks readable foreground ink over `bg`, preferring `preferred` when contrast >= 4.5. */
export function pickContrastFg(bg, preferred = null) {
    if (Array.isArray(preferred) && preferred.length >= 3 && contrastRatio(bg, preferred) >= 4.5)
        return preferred.slice(0, 3);
    // Keep white ink on standard medium-saturated accents (e.g. Adwaita blue, Yaru orange), switching to dark ink on
    // lighter accents (including mid-bright greys and pastels) where white contrast drops below 3:1.
    const whiteContrast = contrastRatio(bg, SYSTEM_INK_DARK);
    const darkContrast = contrastRatio(bg, DARK_CONTRAST_INK);
    return whiteContrast < 3 && darkContrast > whiteContrast
        ? DARK_CONTRAST_INK : SYSTEM_INK_DARK;
}

const maxChannelDiff = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

/** Resolves 'light' or 'dark' from GNOME's color-scheme and gtk-theme. */
export function resolveSystemScheme(colorScheme, gtkTheme = '') {
    if (colorScheme === 'prefer-dark')
        return 'dark';
    if (colorScheme === 'default' && /(?:^|-)dark$/i.test(gtkTheme ?? ''))
        return 'dark';
    return 'light';
}

/** Maps Ubuntu Yaru gtk-theme variants to an accent token for GNOME 46, or null. */
export function resolveSystemAccent(gtkTheme = '') {
    const name = (gtkTheme ?? '').trim();
    for (const [pattern, accent] of YARU_ACCENTS) {
        if (pattern.test(name))
            return accent;
    }
    return null;
}

/** Collects live surface, ink, card, border and accent colours from a GNOME Shell `probeChain` callback. */
export function collectShellProbe(probeChain) {
    const quickSettings = probeChain(['popup-menu-boxpointer popup-menu quick-settings-menu', 'popup-menu-content quick-settings']);
    const popupContent = probeChain(['popup-menu-boxpointer popup-menu', 'popup-menu-content']);
    const boxPointer = probeChain(['popup-menu-boxpointer popup-menu']);
    const modalDialog = probeChain(['modal-dialog']);
    const quickToggle = probeChain(['popup-menu-boxpointer popup-menu quick-settings-menu', 'popup-menu-content quick-settings', 'quick-settings-grid', 'quick-toggle button']);
    const quickToggleHover = probeChain(['popup-menu-boxpointer popup-menu quick-settings-menu', 'popup-menu-content quick-settings', 'quick-settings-grid', 'quick-toggle button'], 'hover');
    const quickToggleChecked = probeChain(['popup-menu-boxpointer popup-menu quick-settings-menu', 'popup-menu-content quick-settings', 'quick-settings-grid', 'quick-toggle button'], 'checked');
    const iconButtonChecked = probeChain(['popup-menu-boxpointer popup-menu quick-settings-menu', 'popup-menu-content quick-settings', 'icon-button button'], 'checked');
    const button = probeChain(['popup-menu-boxpointer popup-menu', 'popup-menu-content', 'button']);
    const buttonChecked = probeChain(['popup-menu-boxpointer popup-menu', 'popup-menu-content', 'button'], 'checked');
    const slider = probeChain(['popup-menu-boxpointer popup-menu quick-settings-menu', 'popup-menu-content quick-settings', 'quick-slider', 'slider']);
    const toggleSwitchChecked = probeChain(['popup-menu-boxpointer popup-menu', 'popup-menu-content', 'toggle-switch'], 'checked');
    const calendarToday = probeChain(['popup-menu-boxpointer popup-menu', 'popup-menu-content', 'calendar', 'calendar-day calendar-today']);

    const pickSurface = list => {
        const found = list.find(c => c && c[3] >= 0.5);
        return found ? found.slice(0, 3) : null;
    };
    const pickOpaque = list => {
        const found = list.find(c => c && c[3] >= 0.6);
        return found ? found.slice(0, 3) : null;
    };
    // Clutter stores CSS alpha in 8-bit (0..255), so 0.12 becomes 30/255 (~0.1176).
    const pickVisible = list => list.find(c => c && c[3] >= 0.05) ?? null;

    const surface = pickSurface([quickSettings?.bg, popupContent?.bg, boxPointer?.arrowBg, boxPointer?.bg, modalDialog?.bg]);
    const fg = pickOpaque([quickSettings?.fg, popupContent?.fg, button?.fg, modalDialog?.fg]);
    const border = pickVisible([quickSettings?.border, popupContent?.border, boxPointer?.arrowBorder, boxPointer?.border, modalDialog?.border]);
    const card = pickVisible([quickToggle?.bg, button?.bg]);
    const cardHover = pickVisible([quickToggleHover?.bg]);
    const toOpaque = rgba => surface && rgba.length >= 4 ? blendRgb(surface, rgba.slice(0, 3), rgba[3]) : rgba.slice(0, 3);
    const cardOpaque = card ? toOpaque(card) : null;
    const distinct = c => {
        const rgb = toOpaque(c);
        if (surface && maxChannelDiff(surface, rgb) <= 0.08)
            return false;
        if (cardOpaque && maxChannelDiff(cardOpaque, rgb) <= 0.08)
            return false;
        return true;
    };
    const chroma = c => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]);
    const accentCandidates = [
        quickToggleChecked?.bg,
        slider?.barActive,
        slider?.sliderActive,
        toggleSwitchChecked?.bg,
        iconButtonChecked?.bg,
        calendarToday?.bg,
        buttonChecked?.bg,
    ].filter(c => c && c[3] >= 0.05 && distinct(c));
    const accent = accentCandidates.find(c => c[3] >= 0.15 && chroma(c) >= 0.08)
        ?? accentCandidates[0]
        ?? null;
    const accentFg = pickOpaque([quickToggleChecked?.fg, iconButtonChecked?.fg, calendarToday?.fg, buttonChecked?.fg]);
    return {surface, fg, border, card, cardHover, accent, accentCandidates, accentFg};
}

/** Resolves the full system palette from GNOME settings and live Shell theme probes. */
export function resolveSystemPalette({colorScheme = 'prefer-dark', gtkTheme = '', userTheme = '', probed = null} = {}) {
    const hasUserTheme = Boolean((userTheme ?? '').trim());
    const hasSurface = Array.isArray(probed?.surface) && probed.surface.length >= 3;
    const scheme = hasUserTheme && hasSurface
        ? (isLightColor(probed.surface) ? 'light' : 'dark')
        : resolveSystemScheme(colorScheme, gtkTheme);
    const light = scheme === 'light';
    const useShellSurface = hasSurface && (hasUserTheme || isLightColor(probed.surface) === light);

    const surface = useShellSurface
        ? probed.surface.slice(0, 3)
        : (light ? SYSTEM_LIGHT.solid : SYSTEM_DARK.solid);

    const preferredFallback = light ? SYSTEM_INK_LIGHT : SYSTEM_INK_DARK;
    const fallbackFg = contrastRatio(surface, preferredFallback) >= 4.5
        ? preferredFallback
        : [SYSTEM_INK_LIGHT, SYSTEM_INK_DARK, [0, 0, 0]].reduce((best, candidate) =>
            contrastRatio(surface, candidate) > contrastRatio(surface, best) ? candidate : best);
    const fg = useShellSurface && Array.isArray(probed?.fg) && probed.fg.length >= 3 && contrastRatio(surface, probed.fg) >= 4.5
        ? probed.fg.slice(0, 3)
        : fallbackFg;

    let border = light ? SYSTEM_LIGHT.edge : SYSTEM_DARK.edge;
    if (useShellSurface && Array.isArray(probed?.border) && probed.border.length >= 4 && probed.border[3] >= 0.08 &&
        maxChannelDiff(surface, probed.border.slice(0, 3)) > 0.02) {
        const a = probed.border[3];
        border = {
            color: probed.border.slice(0, 3),
            top: Math.min(0.45, Math.max(0.1, a)),
            bottom: Math.min(0.45, Math.max(0.08, a)),
        };
    }

    const toOpaque = rgba => rgba.length >= 4 ? blendRgb(surface, rgba.slice(0, 3), rgba[3]) : rgba.slice(0, 3);
    const safeCardStep = (base, primaryDelta) => {
        const primary = shiftLightness(base, primaryDelta);
        if (contrastRatio(primary, fg) >= 4.5)
            return primary;
        const opposite = shiftLightness(base, -primaryDelta);
        if (contrastRatio(opposite, fg) >= 4.5)
            return opposite;
        return shiftLightness(base, !isLightColor(fg) ? -Math.abs(primaryDelta) : Math.abs(primaryDelta));
    };
    const cardCandidate = useShellSurface && Array.isArray(probed?.card) && probed.card.length >= 3 ? toOpaque(probed.card) : null;
    const card = cardCandidate && isLightColor(cardCandidate) === light &&
        maxChannelDiff(surface, cardCandidate) > 0.015 && contrastRatio(cardCandidate, fg) >= 4.5
        ? cardCandidate
        : safeCardStep(surface, light ? -0.055 : 0.075);

    const hoverCandidate = useShellSurface && Array.isArray(probed?.cardHover) && probed.cardHover.length >= 3 ? toOpaque(probed.cardHover) : null;
    const cardHover = hoverCandidate && isLightColor(hoverCandidate) === light &&
        maxChannelDiff(card, hoverCandidate) > 0.015 && contrastRatio(hoverCandidate, fg) >= 4.5
        ? hoverCandidate
        : safeCardStep(card, light ? -0.045 : 0.06);
    const cardActive = safeCardStep(cardHover, light ? -0.05 : 0.06);

    const rawAccents = Array.isArray(probed?.accentCandidates)
        ? probed.accentCandidates
        : (probed?.accent ? [probed.accent] : []);
    const validAccents = rawAccents
        .filter(c => Array.isArray(c) && c.length >= 3)
        .map(c => ({raw: c, rgb: toOpaque(c)}))
        .filter(({rgb}) => maxChannelDiff(surface, rgb) > 0.08 && maxChannelDiff(card, rgb) > 0.08);
    const chroma = c => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]);
    const pickedAccent = (validAccents.find(({raw, rgb}) => (raw.length < 4 || raw[3] >= 0.15) && chroma(rgb) >= 0.08) ?? validAccents[0])?.rgb ?? null;
    let accent = DEFAULT_ACCENT;
    if (pickedAccent) {
        accent = pickedAccent;
    } else {
        const yaru = resolveSystemAccent(gtkTheme);
        if (yaru && YARU_ACCENT_RGB[yaru])
            accent = YARU_ACCENT_RGB[yaru];
    }

    const accentFg = pickContrastFg(accent, probed?.accentFg ?? null);
    const accentHover = shiftLightness(accent, isLightColor(accent) ? -0.08 : 0.1);
    const accentActive = shiftLightness(accent, isLightColor(accent) ? -0.16 : -0.12);

    return {scheme, light, surface, fg, border, card, cardHover, cardActive, accent, accentHover, accentActive, accentFg};
}

/** Generates a complete `#isleIsland.isle-system.isle-system-palette` St CSS stylesheet from `palette`. */
export function buildSystemStylesheet(palette) {
    const {light, surface, fg, card, cardHover, cardActive, accent, accentHover, accentActive, accentFg} = palette;
    const P = '#isleIsland.isle-system.isle-system-palette';
    const surfaceHex = rgbHex(surface);
    const fgHex = rgbHex(fg);
    const fg88 = rgbaCss(fg, 0.88);
    const fg72 = rgbaCss(fg, 0.72);
    const fg58 = rgbaCss(fg, 0.58);
    const fg48 = rgbaCss(fg, 0.48);
    const fg42 = rgbaCss(fg, 0.42);
    const fg24 = rgbaCss(fg, 0.24);
    const fg14 = rgbaCss(fg, 0.14);
    const warnBg = light ? '#d98200' : '#ffd60a';
    const hotBg = light ? '#d1242f' : '#ff453a';
    const warnFg = light ? '#b27600' : '#ffd60a';
    const hotFg = light ? '#d1242f' : '#ff453a';
    const criticalFg = light ? '#c9252d' : '#ff453a';
    const currentDayFg = light ? '#d1242f' : '#ff6961';
    const cardHex = rgbHex(card);
    const hoverHex = rgbHex(cardHover);
    const activeHex = rgbHex(cardActive);
    const accentHex = rgbHex(accent);
    const accentHoverHex = rgbHex(accentHover);
    const accentActiveHex = rgbHex(accentActive);
    const accentFgHex = rgbHex(accentFg);
    const accentFg75 = rgbaCss(accentFg, 0.75);
    const accentSoft = rgbaCss(accent, 0.35);
    const accentTint = rgbaCss(accent, light ? 0.16 : 0.24);
    const fgSelection = rgbaCss(fg, 0.22);
    const todayBg = light ? '#e0342b' : '#ff453a';
    const todayHoverBg = light ? '#ee483f' : '#ff5f55';

    return `/* Dynamic system theme (generated by Isle theme.js) */
${P} { color: ${fgHex}; }
${P} .isle-button { color: ${fgHex}; }
${P} .isle-button:hover { background-color: ${hoverHex}; }
${P} .isle-button:active { background-color: ${activeHex}; }
${P} .isle-button:focus { color: ${fgHex}; }
${P} .isle-button-round,
${P} .isle-pill-small,
${P} .isle-start-pill,
${P} .isle-cal-today,
${P} .isle-cal-action,
${P} .isle-cal-target,
${P} .isle-call-control,
${P} .isle-voice-idea,
${P} .isle-voice-action,
${P} .isle-voice-stop,
${P} .isle-voice-send-mic,
${P} .isle-chat-new,
${P} .isle-phone-remove,
${P} .isle-notification-dismiss,
${P} .isle-notification-glyph,
${P} .isle-device-tile,
${P} .isle-usage-plan,
${P} .isle-mode-toggle.on { color: ${fgHex}; background-color: ${cardHex}; }
${P} .isle-volume-row .isle-mode-toggle.on { background-color: transparent; }
${P} .isle-volume-row .isle-mode-toggle.on:hover { background-color: ${hoverHex}; }
${P} .isle-corner-close { color: ${fgHex}; background-color: ${cardHex}; border-color: ${fg14}; }
${P} .isle-corner-close:hover { color: ${fgHex}; background-color: ${hoverHex}; }
${P} .isle-corner-close:active { background-color: ${activeHex}; }
${P} .isle-button-round:hover,
${P} .isle-pill-small:hover,
${P} .isle-start-pill:hover,
${P} .isle-cal-today:hover,
${P} .isle-cal-action:hover,
${P} .isle-cal-target:hover,
${P} .isle-call-control:hover,
${P} .isle-voice-idea:hover,
${P} .isle-voice-action:hover,
${P} .isle-voice-send-mic:hover,
${P} .isle-chat-new:hover,
${P} .isle-phone-remove:hover,
${P} .isle-tab:hover,
${P} .isle-tab:focus,
${P} .isle-header-settings:hover,
${P} .isle-stepper-button:hover,
${P} .isle-reminder-remove:hover,
${P} .isle-cal-world-toggle:hover,
${P} .isle-cal-month-title:hover,
${P} .isle-cal-target-row:hover,
${P} .isle-cal-day:hover,
${P} .isle-cal-action:focus,
${P} .isle-cal-action:checked,
${P} .isle-cal-target:checked,
${P} .isle-timer-row:hover,
${P} .isle-timer-row:focus,
${P} .isle-output-button:hover,
${P} .isle-output-button.active { background-color: ${hoverHex}; color: ${fgHex}; }
${P} .isle-button-round:active,
${P} .isle-pill-small:active,
${P} .isle-voice-action:active { background-color: ${activeHex}; }

${P} .isle-home-card,
${P} .isle-clip,
${P} .isle-segmented,
${P} .isle-stepper,
${P} .isle-call-preview,
${P} .isle-device-card,
${P} .isle-system-card,
${P} .isle-notification-row,
${P} .isle-cal-event,
${P} .isle-cal-world-row,
${P} .isle-cal-time-editor,
${P} .isle-card-terminal,
${P} .isle-chat-user,
${P} .isle-chat-image,
${P} .isle-chat-command-text,
${P} .isle-voice-attachment,
${P} .isle-peek-code { background-color: ${cardHex}; }
${P} .isle-clip,
${P} .isle-peek-code { color: ${fgHex}; }
${P} .isle-home-card:hover,
${P} .isle-clip:hover,
${P} .isle-notification-row:hover,
${P} .isle-shelf-tile:hover { background-color: ${hoverHex}; }
${P} .isle-notification-row.critical { background-color: ${light ? 'rgba(209, 36, 47, 0.14)' : 'rgba(255, 69, 58, 0.16)'}; }
${P} .isle-notification-row.critical:hover { background-color: ${light ? 'rgba(209, 36, 47, 0.2)' : 'rgba(255, 69, 58, 0.22)'}; }
${P} .isle-system-card.unavailable { background-color: ${cardHex}; }
${P} .isle-system-card.unavailable .isle-system-name,
${P} .isle-system-card.unavailable .isle-system-value,
${P} .isle-system-card.unavailable .isle-system-detail { color: ${fg42}; }
${P} .isle-home-card:focus,
${P} .isle-shelf-tile:focus { background-color: ${activeHex}; color: ${fgHex}; }
${P} .isle-tab:checked,
${P} .isle-cal-day.selected { background-color: ${accentTint}; color: ${fgHex}; }
${P} .isle-tab { color: ${fgHex}; }
${P} .isle-clip:selected { border-color: ${accentHex}; }
${P} .isle-app-badge { background-color: ${surfaceHex}; }
${P} .isle-clip-feedback { background-color: ${surfaceHex}; color: ${fgHex}; }

${P} .isle-pill-white { color: ${surfaceHex}; background-color: ${fgHex}; }
${P} .isle-pill-white:focus { color: ${surfaceHex}; }
${P} .isle-pill-white:hover { background-color: ${fg88}; }
${P} .isle-pill-white:active { background-color: ${fg72}; }
${P} .isle-level,
${P} .isle-slider-track,
${P} .isle-usage-track,
${P} .isle-apps-track,
${P} .isle-system-track { background-color: ${fg14}; }
${P} .isle-switch { background-color: ${fg24}; }
${P} .isle-bar,
${P} .isle-unseen-dot,
${P} .isle-slider-knob,
${P} .isle-lyric-dot { background-color: ${fgHex}; }
${P} .isle-level-fill,
${P} .isle-slider-fill,
${P} .isle-usage-dot.shown,
${P} .isle-timer-switch:checked .isle-switch { background-color: ${accentHex}; }
${P} .isle-slider-wave { color: ${accentHex}; }
${P} .isle-apps-fill,
${P} .isle-system-fill { background-color: ${fg72}; }
${P} .isle-system-fill.warm { background-color: ${warnBg}; }
${P} .isle-system-fill.hot { background-color: ${hotBg}; }
${P} .isle-usage-dot { background-color: ${fg24}; }
${P} .isle-usage-dot:hover { background-color: ${fg48}; }
${P} .isle-reminder-line,
${P} .isle-cal-world-strip { border-top-color: ${fg14}; background-color: ${fg14}; }
${P} .isle-cal-world-strip { background-color: transparent; }

${P} .isle-compact-meridiem,
${P} .isle-compact-date,
${P} .isle-header-meridiem,
${P} .isle-header-settings,
${P} .isle-header-mic,
${P} .isle-player-modes .isle-button,
${P} .isle-lyrics-controls .isle-mode-toggle,
${P} .isle-lyrics-pin,
${P} .isle-track-subtitle,
${P} .isle-side-artist,
${P} .isle-time,
${P} .isle-output-detail,
${P} .isle-peek-subtitle,
${P} .isle-voice-heard,
${P} .isle-voice-text-dim,
${P} .isle-voice-hint,
${P} .isle-voice-step-text,
${P} .isle-voice-earlier,
${P} .isle-voice-still,
${P} .isle-voice-undo-text,
${P} .isle-card-subtitle,
${P} .isle-card-output,
${P} .isle-card-denied,
${P} .isle-chat-title,
${P} .isle-chat-time,
${P} .isle-call-hint,
${P} .isle-call-kind,
${P} .isle-call-control-label,
${P} .isle-timer-phase,
${P} .isle-timer-note,
${P} .isle-stepper-name,
${P} .isle-timer-switch-name,
${P} .isle-cal-year,
${P} .isle-cal-weekday,
${P} .isle-cal-day.weekend,
${P} .isle-cal-event-at,
${P} .isle-cal-event-time,
${P} .isle-cal-world-meta,
${P} .isle-cal-world-chip-city,
${P} .isle-cal-empty,
${P} .isle-cal-target-row-account,
${P} .isle-notifications-dnd-text,
${P} .isle-notification-row.low .isle-notification-title,
${P} .isle-notification-body,
${P} .isle-notification-time,
${P} .isle-segment,
${P} .isle-shelf-hint,
${P} .isle-clip-app,
${P} .isle-clip-age,
${P} .isle-clip-url,
${P} .isle-clip-subtle,
${P} .isle-phone-hint,
${P} .isle-phone-copy-text,
${P} .isle-usage-stamp,
${P} .isle-usage-reset,
${P} .isle-usage-empty,
${P} .isle-usage-plan-plain,
${P} .isle-apps-heading,
${P} .isle-apps-time,
${P} .isle-system-value.unavailable,
${P} .isle-system-rate.unavailable,
${P} .isle-system-detail,
${P} .isle-system-arrow,
${P} .isle-system-empty-hint,
${P} .isle-device-connected,
${P} .isle-device-level,
${P} .isle-device-none,
${P} .isle-home-caption-label,
${P} .isle-home-quiet,
${P} .isle-home-row-detail,
${P} .isle-home-more,
${P} .isle-home-timer-label,
${P} .isle-empty-hint,
${P} .isle-reminders-empty { color: ${fg58}; }
${P} .isle-notification-row.low .isle-notification-body,
${P} .isle-notification-caption,
${P} .isle-cal-hidden,
${P} .isle-cal-empty-hint { color: ${fg42}; }
${P} .isle-header-date,
${P} .isle-volume-text,
${P} .isle-voice-text-long,
${P} .isle-chat-reply,
${P} .isle-lyric-line.plain,
${P} .isle-system-name,
${P} .isle-apps-name,
${P} .isle-home-row-figure { color: ${fg88}; }
${P} .isle-lyric-line,
${P} .isle-home-row-title,
${P} .isle-home-figure,
${P} .isle-system-value,
${P} .isle-system-rate,
${P} .isle-device-name,
${P} .isle-device-icon,
${P} .isle-cal-day,
${P} .isle-cal-target-tick,
${P} .isle-reminder-title,
${P} .isle-shelf-tile,
${P} .isle-segment:hover,
${P} .isle-segment:checked,
${P} .isle-shelf-hint.active,
${P} .isle-lyrics-pin:hover,
${P} .isle-lyrics-pin.on,
${P} .isle-header-settings:hover,
${P} .isle-header-mic:hover { color: ${fgHex}; }
${P} .isle-system-detail.warm { color: ${warnFg}; }
${P} .isle-system-detail.hot { color: ${hotFg}; }
${P} .isle-device-card.low .isle-device-connected { color: ${criticalFg}; }
${P} .isle-notification-row.critical .isle-notification-time { color: ${criticalFg}; font-weight: 600; }
${P} .isle-home-row-figure.critical { color: ${criticalFg}; }
${P} .isle-card-output.isle-card-output-failed { color: ${criticalFg}; }
${P} .isle-reminder-title.done,
${P} .isle-home-row-title.done { color: ${fg42}; }
${P} .isle-usage-stamp.warning,
${P} .isle-usage-empty.warning,
${P} .isle-voice-heard-button:hover .isle-voice-heard,
${P} .isle-cal-world-strip:hover .isle-cal-world-chip-city { color: ${fg88}; }
${P} .isle-cal-day.current-day { color: ${currentDayFg}; }
${P} .isle-segment:checked {
  background-gradient-direction: none;
  background-color: ${light ? '#ffffff' : activeHex};
}

${P} .isle-entry {
  color: ${fgHex} !important;
  background-color: ${cardHex} !important;
  caret-color: ${accentHex};
  selection-background-color: ${accentSoft};
  selected-color: ${fgHex};
}
${P} .isle-entry:focus { background-color: ${hoverHex} !important; box-shadow: none !important; }
${P} .isle-entry StLabel.hint-text { color: ${fg48} !important; }
${P} .isle-voice-entry,
${P} .isle-voice-entry:hover,
${P} .isle-voice-entry:focus,
${P} .isle-voice-entry:focus:hover {
  color: ${fgHex} !important;
  background-color: ${cardHex} !important;
  caret-color: ${accentHex};
  selection-background-color: ${fgSelection};
  selected-color: ${fgHex};
}
${P} .isle-voice-entry:focus,
${P} .isle-voice-entry:focus:hover { border: 1px solid ${fg24} !important; }
${P} .isle-voice-entry StLabel.hint-text { color: ${fg48} !important; }
${P} .isle-stepper-entry,
${P} .isle-stepper-entry:hover,
${P} .isle-stepper-entry:focus,
${P} .isle-stepper-entry:focus:hover {
  color: ${fgHex} !important;
  caret-color: ${accentHex};
  selection-background-color: ${accentSoft};
  selected-color: ${fgHex};
}
${P} .isle-stepper-entry:hover { background-color: ${hoverHex} !important; }
${P} .isle-stepper-entry:focus,
${P} .isle-stepper-entry:focus:hover { background-color: ${activeHex} !important; }
${P} .isle-stepper-locked .isle-stepper-entry { color: ${fg58} !important; }
${P} .isle-reminder-field,
${P} .isle-reminder-field:focus {
  color: ${fgHex} !important;
  caret-color: ${accentHex};
  selection-background-color: ${fgSelection};
  selected-color: ${fgHex};
}
${P} .isle-reminder-field StLabel.hint-text { color: ${fg48}; }

/* System accent across controls & toggles. */
${P} .isle-pill-accent,
${P} .isle-card-run,
${P} .isle-pill-decision,
${P} .isle-voice-send,
${P} .isle-call-control:checked,
${P} .isle-cal-world-toggle:checked,
${P} .isle-dnd-toggle:checked,
${P} .isle-cal-primary {
  color: ${accentFgHex};
  background-color: ${accentHex};
}
${P} .isle-pill-accent:focus,
${P} .isle-card-run:focus,
${P} .isle-pill-decision:focus { color: ${accentFgHex}; background-color: ${accentHex}; }
${P} .isle-pill-accent:hover,
${P} .isle-card-run:hover,
${P} .isle-pill-decision:hover,
${P} .isle-voice-send:hover,
${P} .isle-call-control:checked:hover,
${P} .isle-cal-world-toggle:checked:hover,
${P} .isle-dnd-toggle:checked:hover,
${P} .isle-cal-primary:hover,
${P} .isle-cal-primary:focus { background-color: ${accentHoverHex}; color: ${accentFgHex}; }
${P} .isle-pill-accent:active,
${P} .isle-card-run:active,
${P} .isle-pill-decision:active,
${P} .isle-cal-primary:active { background-color: ${accentActiveHex}; color: ${accentFgHex}; }
${P} .isle-card-run .isle-card-key { color: ${accentFg75}; }
${P} .isle-cal-accounts { color: ${accentHex}; }
${P} .isle-voice-send.isle-voice-send-mic { color: ${fgHex}; background-color: ${cardHex}; }
${P} .isle-voice-send.isle-voice-send-mic:hover { color: ${fgHex}; background-color: ${hoverHex}; }
${P} .isle-voice-send.isle-voice-send-mic:active { color: ${fgHex}; background-color: ${activeHex}; }

/* Preserve white text on dark-scrim overlays and red/badge surfaces. */
${P} .isle-voice-attachment-remove,
${P} .isle-voice-attachment-remove:focus { color: rgba(255, 255, 255, 0.9); background-color: rgba(0, 0, 0, 0.78); }
${P} .isle-voice-attachment-remove:hover { color: #ffffff; background-color: rgba(0, 0, 0, 0.94); }
${P} .isle-voice-attachment-remove:active { color: #ffffff; background-color: #000000; }
${P} .isle-clip-action,
${P} .isle-shelf-remove { color: ${light ? '#1d1d1f' : fgHex}; background-color: ${light ? 'rgba(255, 255, 255, 0.85)' : cardHex}; }
${P} .isle-clip-action:hover,
${P} .isle-shelf-remove:hover { color: ${light ? '#1d1d1f' : fgHex}; background-color: ${light ? '#ffffff' : hoverHex}; }
${P} .isle-clip-action:active,
${P} .isle-shelf-remove:active { color: ${light ? '#1d1d1f' : fgHex}; background-color: ${light ? 'rgba(240, 240, 244, 0.95)' : activeHex}; }
${P} .isle-home-music.cover .isle-home-music-artist,
${P} .isle-home-music.cover .isle-home-music-title,
${P} .isle-home-music.cover .isle-button,
${P} .isle-clip-image .isle-clip-header,
${P} .isle-clip-badge,
${P} .isle-shelf-copied,
${P} .isle-home-count-news { color: #ffffff; }
${P} .isle-home-music.cover .isle-button:hover { background-color: rgba(255, 255, 255, 0.16); color: #ffffff; }
${P} .isle-home-music.cover .isle-button:active { background-color: rgba(255, 255, 255, 0.24); color: #ffffff; }
${P} .isle-home-music.cover .isle-button:focus { color: #ffffff; }
${P} .isle-cal-day.today,
${P} .isle-cal-day.today.selected { color: #ffffff; background-color: ${todayBg}; }
${P} .isle-cal-day.today:hover,
${P} .isle-cal-day.today.selected:hover { color: #ffffff; background-color: ${todayHoverBg}; }
${P} .isle-home-music.cover .isle-home-music-album,
${P} .isle-home-music.cover .isle-time,
${P} .isle-clip-image .isle-clip-age { color: rgba(255, 255, 255, 0.84); }
${P} .isle-home-music.cover .isle-slider-track { background-color: rgba(255, 255, 255, 0.25); }
${P} .isle-home-music.cover .isle-slider-fill,
${P} .isle-home-music.cover .isle-slider-knob { background-color: #ffffff; }
${P} .isle-home-music.cover .isle-slider-wave { color: #ffffff; }
`;
}

/** Sets the look by its Settings name (anything unknown is black), glass `tint` 0 (clear) to 100 (dark). */
export function setTheme(name, tint = 0, system = null) {
    current = name === 'system' || name in LOOKS ? name : 'black';
    tinted = glassAt(tint);
    if (current === 'system') {
        const hasResolved = Array.isArray(system?.surface) && Array.isArray(system?.fg) && Array.isArray(system?.accent);
        currentPalette = hasResolved ? system : resolveSystemPalette({
            colorScheme: system?.colorScheme ?? (system?.scheme === 'light' ? 'default' : 'prefer-dark'),
            gtkTheme: system?.gtkTheme ?? '',
            userTheme: system?.userTheme ?? '',
            probed: system?.probed ?? (system?.surface ? {surface: system.surface} : null),
        });
        systemScheme = currentPalette.scheme;
        systemLook = {
            fill: [...currentPalette.surface, 1],
            solid: [...currentPalette.surface],
            edge: currentPalette.border,
            blur: null,
        };
    } else {
        systemScheme = 'dark';
        systemLook = SYSTEM_DARK;
        currentPalette = null;
    }
}

/** Glass at `tint`, 0 (clear) to 100 (dark). */
function glassAt(tint) {
    const t = Math.min(1, Math.max(0, tint / 100));
    // Not one blend: the smoke's grey comes early and the sheen goes early, the backdrop's tone late, so along the
    // slider the glass only ever greys and settles (a plain blend dipped darker than both ends halfway).
    const early = Math.sqrt(t), late = t * t;
    const ease = {sheen: early, glow: early};
    const clear = LOOKS.glass, dark = DARK_GLASS;
    return {
        fill: clear.fill.map((v, i) => mix(v, dark.fill[i], i < 3 ? early : t)),
        solid: clear.solid.map((v, i) => mix(v, dark.solid[i], early)),
        edge: {...clear.edge, top: mix(clear.edge.top, dark.edge.top, t), bottom: mix(clear.edge.bottom, dark.edge.bottom, t)},
        blur: {...clear.blur, ...Object.fromEntries(Object.entries(dark.blur).map(([k, v]) => [k, mix(clear.blur[k], v, ease[k] ?? late)]))},
    };
}

/** The look `name` ({fill, solid, edge, blur}; glass at `tint`) for a shape beside the island with a look of its own
 * (the dock); Blur My Shell's instead while that is followed. */
export function lookOf(name, tint = 0) {
    return followed ?? (name === 'glass' ? glassAt(tint) : LOOKS[name] ?? LOOKS.black);
}

/** The look in use, glass with its tint (clear glass has none). */
const look = () => followed ?? (current === 'system' ? systemLook : current === 'glass' ? tinted : LOOKS[current]);

/** Whether the island follows the system theme. */
export function isSystem() {
    return !followed && current === 'system';
}

/** Whether the island is currently in light mode (system theme with a light scheme). */
export function isLight() {
    return isSystem() && systemScheme === 'light';
}

/** The resolved system palette when `isSystem()`, else null. */
export function systemPalette() {
    return isSystem() ? currentPalette : null;
}

/** Primary foreground ink colour as RGB in 0..1. */
export function ink() {
    return isSystem() && currentPalette ? currentPalette.fg : SYSTEM_INK_DARK;
}

/** Foreground ink colour over the active accent colour as RGB in 0..1. */
export function accentInk() {
    return isSystem() && currentPalette ? currentPalette.accentFg : SYSTEM_INK_DARK;
}

/** A light colour is laid on no thicker than this: all on the island is white, and must read on it. */
const LIGHT_TINT_MOST = 0.18;

/** Follows Blur My Shell (bmsRules.js `followedLook`: its blur's `radius` and `brightness`, its `color` or null), or
 * with null goes back to the look set by name. Flat glass, as Blur My Shell draws: what is behind blurred by its
 * radius and dimmed to its brightness under its colour, with no lens, sheen or glow; a light backdrop is still held
 * down so the island's white text reads, and a faint rim sets it apart. */
export function setFollowed(from) {
    if (!from) {
        followed = null;
        return;
    }
    const [r, g, b, a] = from.color ?? [0, 0, 0, 0];
    const light = 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5;
    const span = Math.max(0.2, from.brightness);
    followed = {
        name: 'followed',
        fill: [r, g, b, light ? Math.min(a, LIGHT_TINT_MOST) : a],
        solid: [0.1, 0.11, 0.12].map(v => mix(v * span, light ? v : (r + g + b) / 3, a / 2)),
        edge: {color: [1, 1, 1], top: 0.09, bottom: 0.05},
        blur: {radius: Math.max(1, from.radius), brightness: 1, small: 1, large: 1, lo: 0, span, gamma: 1,
            deep: Math.min(0.5, span), knee: 0.3, sheen: 0, glow: 0, lens: 0, band: 20, spread: 0, rim: 0, rimWidth: 1.1},
        dark: span * (1 - (light ? 0 : a)),
        pale: light && a >= 0.35 && from.brightness >= 0.8,
    };
}

/** The look's name: Settings' ('black', 'glass', 'clear', 'crystal'), or 'followed' while Blur My Shell's is used. */
export function name() {
    return followed ? 'followed' : current;
}

/** Whether the followed look is a pale one (a light colour laid on thick, undimmed): Blur My Shell's bar then
 * takes dark text. */
export function followedPale() {
    return Boolean(followed?.pale);
}

/** How much of the light behind a followed look comes through, 0..1 (its brightness under its colour): what its
 * controls are shaded for. 1 for a look of Isle's own. */
export function followedLight() {
    return followed ? followed.dark : 1;
}

/** Whether the island shows what is behind it (every look but black), with all on it made to match. */
export function translucent() {
    return look().blur !== null;
}

/** The island's colour as RGBA in 0..1; glass lets the blur behind show through. */
export function fill() {
    return look().fill;
}

/** An opaque colour as dark as the island looks, as RGB: for rings and corners painted over it. */
export function solid() {
    return look().solid;
}

/** The rim of light round the island ({color, top, bottom}: its alpha at the top and the bottom), or null. */
export function edge() {
    return look().edge;
}

/** A signal colour (green, red, orange…) as RGB for the island: on black as it is, lifted a quarter towards white on
 * glass, whose lighter grey would dull it (an icon, a ring, a badge), or darkened on a light system island. */
export function semantic(rgb) {
    if (translucent())
        return rgb.map(c => c + (1 - c) * 0.25);
    if (isSystem()) {
        if (isLightColor(rgb) && Math.max(...rgb) - Math.min(...rgb) < 0.08)
            return ink();
        if (isLight())
            return rgb.map(c => c * 0.78);
    }
    return rgb;
}

/** An alert's colour from its tone's name in `colors`: an AI's own colour (palette.js `AI`) as it is on dark/glass
 * looks (darkened if too light on a light system island), any other through `semantic`; `colors.neutral` for unknown. */
export function toneColor(tone, colors) {
    if (Object.hasOwn(AI, tone ?? '')) {
        const ai = AI[tone];
        return isLight() && isLightColor(ai) ? LIGHT_AI_TONE : ai;
    }
    return semantic(Object.hasOwn(colors, tone ?? '') ? colors[tone] : colors.neutral);
}

/** How what is behind the island is blurred and toned (see above and glass.js), or null for not at all. */
export function blur() {
    return look().blur;
}
