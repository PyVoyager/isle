// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 zickrian

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';

import * as Palette from '../../gnome-extension/src/palette.js';
import * as Theme from '../../gnome-extension/src/theme.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../gnome-extension');

test('the schema offers Black, Glass, Clear Glass, Crystal and As system, Black by default', () => {
    const schema = readFileSync(resolve(root, 'schemas/org.gnome.shell.extensions.isle.gschema.xml'), 'utf8');
    const key = schema.match(/<key name="island-theme"[\s\S]*?<\/key>/)[0];
    assert.deepEqual([...key.matchAll(/<choice value="([^"]+)"\/>/g)].map(m => m[1]), ['black', 'glass', 'clear', 'crystal', 'system']);
    assert.match(key, /<default>'black'<\/default>/);
});

test('glass, clear and crystal show what is behind them; black, and any name it doesn\'t know, is solid black', () => {
    for (const name of ['glass', 'clear', 'crystal']) {
        Theme.setTheme(name);
        assert.equal(Theme.translucent(), true);
        assert.ok(Theme.blur());
    }
    for (const name of ['black', 'gnome', '']) {
        Theme.setTheme(name);
        assert.equal(Theme.translucent(), false);
        assert.equal(Theme.blur(), null);
        assert.deepEqual(Theme.fill(), [0, 0, 0, 1]);
    }
});

test('clear glass keeps Isle\'s blur while letting more of the backdrop through than glass', () => {
    const tone = () => {
        const b = Theme.blur(), [r, , , a] = Theme.fill();
        const toned = b.lo + b.span * 0.3 ** b.gamma;
        return toned * (1 - a) + r * a;
    };
    Theme.setTheme('glass', 0);
    const glassRadius = Theme.blur().radius;
    const glassTone = tone();
    Theme.setTheme('clear', 100);
    assert.equal(Theme.blur().radius, glassRadius);
    assert.ok(tone() > glassTone);
    assert.ok(Theme.fill()[3] < 0.1);
});

test('white text stays readable on glass, clear glass and crystal over a white page', () => {
    // A backdrop as light as `l` (0..1) after the tone and the smoke, as glass.js draws it.
    const toned = l => {
        const b = Theme.blur(), [r, , , a] = Theme.fill();
        const hold = Math.min(1, Math.max(0, (l - b.knee) / (1 - b.knee)));
        const light = b.lo + b.span * l ** b.gamma * (1 - b.deep * hold * hold * (3 - 2 * hold));
        return light * (1 - a) + r * a;
    };
    const luminance = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    const contrast = l => 1.05 / (luminance(toned(l)) + 0.05);
    for (const [name, least] of [['glass', 7], ['clear', 4.5], ['crystal', 4.5]]) {
        Theme.setTheme(name, 0);
        // All the way from a black backdrop to a white one.
        for (let l = 0; l <= 1; l += 0.05)
            assert.ok(contrast(l) >= least, `${name} over a backdrop ${l.toFixed(2)} light: ${contrast(l).toFixed(1)}:1`);
    }
});

test('crystal has no smoke: what is behind keeps its colour, blurred less than Glass, in ripples, bent at the edge', () => {
    Theme.setTheme('glass', 0);
    const glass = Theme.blur();
    // The tint is Glass's alone.
    for (const tint of [0, 100]) {
        Theme.setTheme('crystal', tint);
        const b = Theme.blur();
        assert.equal(Theme.fill()[3], 0);
        // What is dark or middling comes through as it is, no hue moved; only what is light is held deeper.
        assert.deepEqual([b.lo, b.span, b.gamma, b.small, b.large, b.brightness], [0, 1, 1, 1, 1, 1]);
        assert.ok(b.knee >= 0.25 && b.deep > 0.5);
        // Enough that text in a window behind does not read through the island's own.
        assert.ok(b.radius >= 10 && b.radius < glass.radius);
        assert.ok(b.frost > 0 && b.ripple > b.frost);
        // A round bezel, its colours parted, under a line of light.
        assert.ok(b.lens > 0 && b.band >= b.lens && b.spread > 0);
        assert.ok(Theme.edge().top > Theme.edge().bottom);
    }
});

test('glass and clear glass have no ripples', () => {
    for (const [name, tint] of [['glass', 0], ['glass', 100], ['clear', 0]]) {
        Theme.setTheme(name, tint);
        assert.equal(Theme.blur().frost ?? 0, 0);
    }
});

test('the glass tint runs from clear glass to dark smoked glass, still blurred', () => {
    // How light a mid-grey backdrop ends up, after the tone and the smoke (as glass.js draws it).
    const tone = () => {
        const b = Theme.blur(), [r, , , a] = Theme.fill();
        const toned = b.lo + b.span * 0.3 ** b.gamma;
        return toned * (1 - a) + r * a;
    };
    Theme.setTheme('glass', 0);
    const clear = [...Theme.fill()], light = tone();
    assert.ok(Theme.blur());
    Theme.setTheme('glass', 100);
    assert.ok(Theme.blur() && tone() < light * 0.7);
    Theme.setTheme('glass', 50);
    const mid = tone();
    Theme.setTheme('glass', 100);
    assert.ok(mid < light && mid > tone());
    Theme.setTheme('black', 100);
    assert.deepEqual(Theme.fill(), [0, 0, 0, 1]);
    Theme.setTheme('glass', 0);
    assert.deepEqual(Theme.fill(), clear);
});

test('resolveSystemScheme and resolveSystemAccent interpret GNOME interface settings', () => {
    assert.equal(Theme.resolveSystemScheme('prefer-dark', 'Yaru'), 'dark');
    assert.equal(Theme.resolveSystemScheme('prefer-light', 'Yaru-dark'), 'light');
    assert.equal(Theme.resolveSystemScheme('default', 'Yaru-dark'), 'dark');
    assert.equal(Theme.resolveSystemScheme('default', 'Adwaita-dark'), 'dark');
    assert.equal(Theme.resolveSystemScheme('default', 'Yaru'), 'light');
    assert.equal(Theme.resolveSystemScheme('default', 'Adwaita'), 'light');

    assert.equal(Theme.resolveSystemAccent('Yaru'), 'orange');
    assert.equal(Theme.resolveSystemAccent('Yaru-dark'), 'orange');
    assert.equal(Theme.resolveSystemAccent('Yaru-blue-dark'), 'blue');
    assert.equal(Theme.resolveSystemAccent('Yaru-purple'), 'purple');
    assert.equal(Theme.resolveSystemAccent('Yaru-sage-dark'), 'green');
    assert.equal(Theme.resolveSystemAccent('Adwaita'), null);
});

test('system theme follows light and dark schemes, validates shell surfaces, and keeps contrast', () => {
    assert.equal(Theme.isLightColor([0.96, 0.96, 0.97]), true);
    assert.equal(Theme.isLightColor([0.14, 0.14, 0.15]), false);

    Theme.setTheme('system', 0, {scheme: 'light', surface: [0.95, 0.95, 0.96]});
    assert.equal(Theme.isSystem(), true);
    assert.equal(Theme.isLight(), true);
    assert.equal(Theme.translucent(), false);
    assert.equal(Theme.blur(), null);
    assert.deepEqual(Theme.fill(), [0.95, 0.95, 0.96, 1]);
    assert.deepEqual(Theme.solid(), [0.95, 0.95, 0.96]);
    assert.equal(Theme.isLightColor(Theme.ink()), false);

    // A dark shell surface (e.g. standard Adwaita dark panel) must not override a light scheme.
    Theme.setTheme('system', 0, {scheme: 'light', surface: [0.12, 0.12, 0.13]});
    assert.equal(Theme.isLight(), true);
    assert.equal(Theme.isLightColor(Theme.solid()), true);

    // Light neutral/AI colours darken on a light island for contrast.
    assert.equal(Theme.isLightColor(Theme.semantic([1, 1, 1])), false);
    assert.equal(Theme.isLightColor(Theme.toneColor('grok', {neutral: [1, 1, 1]})), false);
    assert.equal(Theme.isLightColor(Theme.toneColor('opencode', {neutral: [1, 1, 1]})), false);

    Theme.setTheme('system', 0, {scheme: 'dark', surface: [0.16, 0.16, 0.18]});
    assert.equal(Theme.isSystem(), true);
    assert.equal(Theme.isLight(), false);
    assert.deepEqual(Theme.fill(), [0.16, 0.16, 0.18, 1]);
    assert.deepEqual(Theme.ink(), [1, 1, 1]);

    // Reset back to black.
    Theme.setTheme('black');
    assert.equal(Theme.isSystem(), false);
    assert.equal(Theme.isLight(), false);
});

test('contrastRatio, rgbHex, and pickContrastFg handle pastel and dark accents', () => {
    const mauve = [0xc6 / 255, 0xa0 / 255, 0xf6 / 255]; // #c6a0f6
    const darkInk = [0x18 / 255, 0x19 / 255, 0x26 / 255]; // #181926
    const blue = [0x35 / 255, 0x84 / 255, 0xe4 / 255]; // #3584e4
    const orange = [0xe9 / 255, 0x54 / 255, 0x20 / 255]; // #e95420

    assert.equal(Theme.rgbHex(mauve), '#c6a0f6');
    assert.ok(Theme.contrastRatio(mauve, darkInk) > 7);
    assert.deepEqual(Theme.pickContrastFg(mauve, darkInk), darkInk);
    assert.equal(Theme.isLightColor(Theme.pickContrastFg(mauve)), false);
    assert.deepEqual(Theme.pickContrastFg(blue), [1, 1, 1]);
    assert.deepEqual(Theme.pickContrastFg(orange), [1, 1, 1]);
    assert.deepEqual(Theme.pickContrastFg([0.6, 0.6, 0.6]), [0.094, 0.098, 0.149]);
});

test('resolveSystemPalette selects high-contrast fallback fg when probed fg is unusable on light user surface', () => {
    const palette = Theme.resolveSystemPalette({
        colorScheme: 'prefer-dark',
        gtkTheme: 'Custom-Dark',
        userTheme: 'Custom-User',
        probed: {
            surface: [0.7, 0.7, 0.7],
            fg: [0.72, 0.72, 0.72],
        },
    });
    assert.ok(Theme.contrastRatio(palette.surface, palette.fg) >= 4.5,
        `expected >= 4.5:1 contrast, got ${Theme.contrastRatio(palette.surface, palette.fg)}`);
    Theme.setTheme('system', 0, palette);
    const neutral = Theme.semantic([1, 1, 1]);
    assert.deepEqual(neutral, palette.fg);
    assert.ok(Theme.contrastRatio(palette.surface, neutral) >= 4.5);

    const css = Theme.buildSystemStylesheet(palette);
    const fgHex = Theme.rgbHex(palette.fg);
    assert.ok(css.includes(`.isle-clip,\n#isleIsland.isle-system.isle-system-palette .isle-peek-code { color: ${fgHex}; }`),
        'expected .isle-clip and .isle-peek-code to receive palette fg color');

    const midSurfacePalette = Theme.resolveSystemPalette({
        colorScheme: 'prefer-dark',
        gtkTheme: 'Custom-Dark',
        userTheme: 'Custom-User',
        probed: {
            surface: [0.5, 0.5, 0.5],
            fg: [0.52, 0.52, 0.52],
        },
    });
    assert.ok(Theme.contrastRatio(midSurfacePalette.surface, midSurfacePalette.fg) >= 4.5,
        `expected >= 4.5:1 contrast on [0.5, 0.5, 0.5], got ${Theme.contrastRatio(midSurfacePalette.surface, midSurfacePalette.fg)}`);

    const lowContrastCardPalette = Theme.resolveSystemPalette({
        colorScheme: 'prefer-dark',
        gtkTheme: 'Custom-Dark',
        userTheme: 'Custom-Dark',
        probed: {
            surface: [0.14, 0.14, 0.14],
            fg: [1, 1, 1],
            card: [0.65, 0.65, 0.65],
            cardHover: [0.7, 0.7, 0.7],
        },
    });
    for (const bg of [lowContrastCardPalette.card, lowContrastCardPalette.cardHover, lowContrastCardPalette.cardActive]) {
        assert.ok(Theme.contrastRatio(bg, lowContrastCardPalette.fg) >= 4.5,
            `expected >= 4.5:1 contrast between card state and fg, got ${Theme.contrastRatio(bg, lowContrastCardPalette.fg)}`);
    }
    Theme.setTheme('black');
});

test('resolveSystemPalette and buildSystemStylesheet adapt to Catppuccin, light user themes, Adwaita and Yaru', () => {
    const hex = rgb => rgb.map(c => c / 255);
    // Catppuccin-Macchiato-Mauve-Dark
    const macchiato = Theme.resolveSystemPalette({
        colorScheme: 'prefer-dark',
        gtkTheme: 'Catppuccin-Macchiato-Mauve-Dark',
        userTheme: 'Catppuccin-Macchiato-Mauve-Dark',
        probed: {
            surface: hex([0x24, 0x27, 0x3a]),
            card: hex([0x36, 0x3a, 0x4f]),
            fg: hex([0xca, 0xd3, 0xf5]),
            accent: hex([0xc6, 0xa0, 0xf6]),
            accentFg: hex([0x18, 0x19, 0x26]),
        },
    });
    assert.equal(macchiato.scheme, 'dark');
    assert.equal(macchiato.light, false);
    Theme.setTheme('system', 0, macchiato);
    assert.equal(Theme.rgbHex(Theme.solid()), '#24273a');
    assert.equal(Theme.rgbHex(Theme.ink()), '#cad3f5');
    assert.equal(Theme.rgbHex(Theme.accentInk()), '#181926');
    const macchiatoCss = Theme.buildSystemStylesheet(macchiato);
    for (const token of ['#24273a', '#363a4f', '#cad3f5', '#c6a0f6', '#181926'])
        assert.ok(macchiatoCss.includes(token), `expected ${token} in generated CSS`);
    assert.ok(macchiatoCss.includes('#isleIsland.isle-system.isle-system-palette .isle-pill-accent'));
    assert.doesNotMatch(macchiatoCss, /^#isleIsland\.isle-system\s/m);
    assert.match(macchiatoCss, /\.isle-slider-fill,[^}]*\{[^}]*background-color: #c6a0f6;/);
    assert.match(macchiatoCss, /\.isle-slider-wave \{ color: #c6a0f6; \}/);
    assert.match(macchiatoCss, /\.isle-tab:checked,[^}]*\{[^}]*background-color: rgba\(198, 160, 246, 0\.24\);/);
    assert.match(macchiatoCss, /\.isle-home-music\.cover \.isle-slider-fill,[^}]*\{[^}]*background-color: #ffffff;/);
    assert.match(macchiatoCss, /\.isle-home-music\.cover \.isle-slider-wave \{ color: #ffffff; \}/);

    // Light user-theme (e.g. Catppuccin-Latte)
    const latte = Theme.resolveSystemPalette({
        colorScheme: 'prefer-light',
        gtkTheme: 'Catppuccin-Latte',
        userTheme: 'Catppuccin-Latte',
        probed: {
            surface: hex([0xef, 0xf1, 0xf5]),
            fg: hex([0x4c, 0x4f, 0x69]),
            accent: hex([0x88, 0x39, 0xef]),
        },
    });
    assert.equal(latte.scheme, 'light');
    assert.equal(latte.light, true);
    Theme.setTheme('system', 0, latte);
    assert.equal(Theme.isLight(), true);
    assert.equal(Theme.rgbHex(Theme.solid()), '#eff1f5');
    assert.equal(Theme.rgbHex(Theme.ink()), '#4c4f69');
    assert.deepEqual(Theme.accentInk(), [1, 1, 1]);
    const latteCss = Theme.buildSystemStylesheet(latte);
    assert.match(latteCss, /\.isle-cal-day\.today,[^}]*\.isle-cal-day\.today\.selected \{ color: #ffffff; background-color: #e0342b; \}/);

    // Stock Adwaita Light (no userTheme, dark shell probe rejected)
    const stockLight = Theme.resolveSystemPalette({
        colorScheme: 'default',
        gtkTheme: 'Adwaita',
        userTheme: '',
        probed: {surface: hex([0x22, 0x22, 0x22])},
    });
    assert.equal(stockLight.light, true);
    assert.equal(Theme.isLightColor(stockLight.surface), true);

    // Ubuntu Yaru fallback when no probed accent exists
    const yaru = Theme.resolveSystemPalette({
        colorScheme: 'prefer-dark',
        gtkTheme: 'Yaru-dark',
        userTheme: '',
        probed: null,
    });
    assert.equal(Theme.rgbHex(yaru.accent), '#e95420');

    Theme.setTheme('black');
});

test('toneColor returns neutral fallback for unknown provider across dark, glass, and light themes', () => {
    Theme.setTheme('black');
    assert.deepEqual(Theme.toneColor('unknown-provider', {neutral: Palette.BLUE}), Palette.BLUE);

    Theme.setTheme('glass');
    const glassTone = Theme.toneColor('unknown-provider', {neutral: Palette.BLUE});
    assert.equal(glassTone.length, 3);
    assert.ok(glassTone.every(c => Number.isFinite(c) && c >= 0 && c <= 1));

    const lightPalette = Theme.resolveSystemPalette({colorScheme: 'prefer-light', gtkTheme: 'Adwaita', userTheme: '', probed: null});
    Theme.setTheme('system', 0, lightPalette);
    const lightTone = Theme.toneColor('unknown-provider', {neutral: Palette.BLUE});
    assert.equal(lightTone.length, 3);
    assert.ok(lightTone.every(c => Number.isFinite(c) && c >= 0 && c <= 1));

    Theme.setTheme('black');
});

test('collectShellProbe includes popup-menu on Quick Settings, handles 8-bit 0.12 alpha and sliderActive', () => {
    const rgba = (r, g, b, a = 255) => [r / 255, g / 255, b / 255, a / 255];
    const mockProbe = (classes, pseudoClass = null) => {
        const rootClasses = classes[0].split(/\s+/);
        const leaf = classes[classes.length - 1];
        if (leaf === 'popup-menu-content quick-settings') {
            if (!rootClasses.includes('popup-menu'))
                return {bg: rgba(0x1d, 0x1d, 0x1d), fg: rgba(0xf7, 0xf7, 0xf7)};
            return {bg: rgba(0x24, 0x27, 0x3a), fg: rgba(0xef, 0xf1, 0xf5, 179)};
        }
        if (leaf === 'popup-menu-content')
            return {bg: rgba(0x24, 0x27, 0x3a), fg: rgba(0xef, 0xf1, 0xf5, 179)};
        if (leaf === 'quick-toggle button') {
            if (pseudoClass === 'hover')
                return {bg: rgba(0xc6, 0xa0, 0xf6, 64)};
            if (pseudoClass === 'checked')
                return {bg: rgba(0xc6, 0xa0, 0xf6, 242), fg: rgba(0x24, 0x27, 0x3a)};
            // 8-bit truncation of rgba(239, 241, 245, 0.12) -> 30/255 (~0.1176)
            return {bg: rgba(0xef, 0xf1, 0xf5, 30)};
        }
        if (leaf === 'slider')
            return {sliderActive: rgba(0xc6, 0xa0, 0xf6)};
        return {};
    };

    const probed = Theme.collectShellProbe(mockProbe);
    const palette = Theme.resolveSystemPalette({
        colorScheme: 'prefer-dark',
        gtkTheme: 'Catppuccin-Macchiato-Mauve-Dark',
        userTheme: 'Catppuccin-Macchiato-Mauve-Dark',
        probed,
    });
    assert.equal(Theme.rgbHex(palette.surface), '#24273a');
    assert.equal(Theme.rgbHex(palette.fg), '#eff1f5');
    assert.equal(Theme.rgbHex(palette.card), '#3c3f50');
    assert.equal(Theme.rgbHex(palette.accent), '#be9aec');
    assert.equal(Theme.rgbHex(palette.accentFg), '#24273a');

    // Slider active fallback when quickToggleChecked is absent
    const sliderFallback = Theme.collectShellProbe((classes, pseudo) => {
        if (classes[classes.length - 1] === 'quick-toggle button' && pseudo === 'checked')
            return {};
        return mockProbe(classes, pseudo);
    });
    assert.equal(Theme.rgbHex(sliderFallback.accent), '#c6a0f6');
});

test('resolveSystemPalette rejects dark Shell cards, hovers and borders in stock light mode', () => {
    const hex = rgb => rgb.map(c => c / 255);
    const lightYaru = Theme.resolveSystemPalette({
        colorScheme: 'default',
        gtkTheme: 'Yaru',
        userTheme: '',
        probed: {
            surface: hex([0x1d, 0x1d, 0x1d]),
            card: hex([0x29, 0x29, 0x29]),
            cardHover: hex([0x38, 0x38, 0x38]),
            border: [1, 1, 1, 0.12],
            accent: hex([0xc5, 0x41, 0x13]),
        },
    });
    assert.equal(lightYaru.light, true);
    assert.equal(Theme.isLightColor(lightYaru.surface), true);
    assert.equal(Theme.isLightColor(lightYaru.card), true);
    assert.equal(Theme.isLightColor(lightYaru.cardHover), true);
    assert.equal(Theme.rgbHex(lightYaru.accent), '#c54113');
    assert.deepEqual(lightYaru.border.color, [0, 0, 0]);
});

test('buildSystemStylesheet preserves mic button, warning/critical/done states, and cover button hover', () => {
    const lightCss = Theme.buildSystemStylesheet(Theme.resolveSystemPalette({
        colorScheme: 'prefer-light',
        gtkTheme: 'Adwaita',
        userTheme: '',
        probed: null,
    }));
    const sendIdx = lightCss.indexOf('.isle-voice-send,');
    const micIdx = lightCss.indexOf('.isle-voice-send.isle-voice-send-mic {');
    assert.ok(sendIdx >= 0 && micIdx > sendIdx, 'mic button rule must follow .isle-voice-send accent rule');

    const currentDayIdx = lightCss.indexOf('.isle-cal-day.current-day {');
    const todayIdx = lightCss.indexOf('.isle-cal-day.today,');
    assert.ok(currentDayIdx >= 0 && todayIdx > currentDayIdx, 'current-day must come before .today');

    const outputIdx = lightCss.indexOf('.isle-card-output,');
    const outputFailedIdx = lightCss.indexOf('.isle-card-output.isle-card-output-failed {');
    assert.ok(outputIdx >= 0 && outputFailedIdx > outputIdx, 'failed output rule must follow .isle-card-output');

    const calActionFocusIdx = lightCss.indexOf('.isle-cal-action:focus,');
    const calPrimaryFocusIdx = lightCss.indexOf('.isle-cal-primary:focus {');
    assert.ok(calActionFocusIdx >= 0 && calPrimaryFocusIdx > calActionFocusIdx, '.isle-cal-primary:focus must follow .isle-cal-action:focus');

    const pillWhiteFocusIdx = lightCss.indexOf('.isle-pill-white:focus {');
    const pillDecisionFocusIdx = lightCss.indexOf('.isle-pill-decision:focus {');
    assert.ok(pillWhiteFocusIdx >= 0 && pillDecisionFocusIdx > pillWhiteFocusIdx, '.isle-pill-decision:focus must follow .isle-pill-white:focus');

    for (const selector of [
        '.isle-system-fill.warm {',
        '.isle-system-fill.hot {',
        '.isle-system-detail.warm {',
        '.isle-system-detail.hot {',
        '.isle-device-card.low .isle-device-connected {',
        '.isle-home-row-figure.critical {',
        '.isle-card-output.isle-card-output-failed {',
        '.isle-reminder-title.done,',
        '.isle-home-row-title.done {',
        '.isle-volume-row .isle-mode-toggle.on {',
        '.isle-stepper-locked .isle-stepper-entry {',
        '.isle-home-music.cover .isle-button:hover {',
        '.isle-pill-white:focus {',
        '.isle-voice-attachment-remove,',
        '.isle-voice-attachment-remove:hover {',
        '.isle-clip-action:hover,',
        '.isle-shelf-remove:hover {',
    ])
        assert.ok(lightCss.includes(selector), `expected ${selector} in generated CSS`);

    assert.match(lightCss, /\.isle-clip-action:hover,\s*#isleIsland\.isle-system\.isle-system-palette \.isle-shelf-remove:hover \{[^}]*background-color: #ffffff;/);
});

test('collectShellProbe and resolveSystemPalette skip checked backgrounds matching surface or card', () => {
    const rgba = (r, g, b, a = 255) => [r / 255, g / 255, b / 255, a / 255];
    const probed = Theme.collectShellProbe((classes, pseudo) => {
        const leaf = classes[classes.length - 1];
        if (leaf === 'popup-menu-content quick-settings')
            return {bg: rgba(0x24, 0x27, 0x3a), fg: rgba(0xef, 0xf1, 0xf5)};
        if (leaf === 'quick-toggle button') {
            if (pseudo === 'checked')
                return {bg: rgba(0x24, 0x27, 0x3a)};
            return {bg: rgba(0x36, 0x3a, 0x4f)};
        }
        if (leaf === 'slider')
            return {sliderActive: rgba(0xc6, 0xa0, 0xf6)};
        return {};
    });
    assert.equal(Theme.rgbHex(probed.accent), '#c6a0f6');
    assert.equal(probed.accentCandidates.length, 1);

    const palette = Theme.resolveSystemPalette({
        colorScheme: 'prefer-dark',
        gtkTheme: 'Catppuccin-Macchiato-Mauve-Dark',
        userTheme: 'Catppuccin-Macchiato-Mauve-Dark',
        probed,
    });
    assert.equal(Theme.rgbHex(palette.accent), '#c6a0f6');

    const lightPalette = Theme.resolveSystemPalette({
        colorScheme: 'default',
        gtkTheme: 'Adwaita',
        userTheme: '',
        probed,
    });
    assert.equal(Theme.rgbHex(lightPalette.accent), '#c6a0f6');
});
