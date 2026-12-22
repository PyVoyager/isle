// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 zickrian

// Isle's words in other languages: src/i18n.js as the extension uses it, and each po/ file whole and with
// the same blanks as the English (scripts/translations.sh checks they compile and match the template).

import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';

import {_, fill, ngettext, parseMo, pgettext, setLanguage, setTranslations} from '../../gnome-extension/src/i18n.js';

const po = resolve(dirname(fileURLToPath(import.meta.url)), '../../po');
/** How many plural forms each language has, as its Plural-Forms header must say. */
const PLURALS = {ru: 3};

/** A .po file's entries: {context, id, plural, strings: [msgstr or msgstr[n]...], fuzzy}, the header first. */
function entries(text) {
    const found = [];
    for (const block of text.split(/\n{2,}/)) {
        const entry = {context: null, id: null, plural: null, strings: [], fuzzy: false};
        let field = null;
        for (const line of block.split('\n')) {
            if (line.startsWith('#,'))
                entry.fuzzy ||= line.includes('fuzzy');
            const start = /^(msgctxt|msgid_plural|msgid|msgstr(?:\[\d+\])?) (".*")$/.exec(line);
            const more = /^(".*")$/.exec(line);
            if (start) {
                field = start[1];
                set(entry, field, JSON.parse(start[2]));
            } else if (more && field) {
                set(entry, field, JSON.parse(more[1]), true);
            }
        }
        if (entry.id !== null)
            found.push(entry);
    }
    return found;
}

/** Sets (or, `add`, continues) one field of an entry. */
function set(entry, field, value, add = false) {
    const key = {msgctxt: 'context', msgid: 'id', msgid_plural: 'plural'}[field];
    if (key) {
        entry[key] = add ? entry[key] + value : value;
        return;
    }
    const index = Number(/\[(\d+)\]/.exec(field)?.[1] ?? 0);
    entry.strings[index] = add ? entry.strings[index] + value : value;
}

/** The {names} in a text, sorted. */
const blanks = text => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

/** Identity of a message entry (context, id, plural), sorted, so .po files match the template's contexts too. */
const identities = list => list.map(m => `${m.context ?? ''}\u0004${m.id}\u0000${m.plural ?? ''}`).sort();
const [, ...templateMessages] = entries(readFileSync(resolve(po, 'isle.pot'), 'utf8'));

test('without translations, texts stay in English with their blanks filled in', () => {
    setTranslations(null);
    assert.equal(_('Opening {app}…', {app: 'Files'}), 'Opening Files…');
    assert.equal(_('{name} is done', {}), '{name} is done');
    assert.equal(ngettext('{count} new notification', '{count} new notifications', 1), '1 new notification');
    assert.equal(ngettext('{count} new notification', '{count} new notifications', 3), '3 new notifications');
    assert.equal(pgettext('glass', 'Clear'), 'Clear');
    assert.equal(fill('{a} and {b}', {a: 1}), '1 and {b}');
});

test('with translations, the domain is asked, and an empty text never is', () => {
    const asked = [];
    setTranslations({
        gettext: text => (asked.push(text), `«${text}»`),
        ngettext: (one, many, count) => count === 1 ? `«${one}»` : `«${many}»`,
        pgettext: (context, text) => `«${context}|${text}»`,
    });
    try {
        assert.equal(_('Opening {app}…', {app: 'Files'}), '«Opening Files…»');
        assert.equal(_(''), '');
        assert.deepEqual(asked, ['Opening {app}…']);
        assert.equal(ngettext('{count} file', '{count} files', 2), '«2 files»');
        assert.equal(pgettext('glass', 'Clear'), '«glass|Clear»');
    } finally {
        setTranslations(null);
    }
});

/** Builds a GNU gettext .mo binary in either little- or big-endian byte order for `pairs` of [orig, trans]. */
function buildMo(pairs, littleEndian = true) {
    const encoder = new TextEncoder();
    const encoded = pairs.map(([orig, trans]) => [encoder.encode(orig), encoder.encode(trans)]);
    const count = encoded.length;
    const origTableOffset = 28;
    const transTableOffset = origTableOffset + count * 8;
    let cursor = transTableOffset + count * 8;
    const origMeta = [];
    for (const [orig] of encoded) {
        origMeta.push([orig.length, cursor]);
        cursor += orig.length + 1;
    }
    const transMeta = [];
    for (const [, trans] of encoded) {
        transMeta.push([trans.length, cursor]);
        cursor += trans.length + 1;
    }
    const buffer = new ArrayBuffer(cursor);
    const view = new DataView(buffer);
    const bytes = new Uint8Array(buffer);
    view.setUint32(0, 0x950412de, littleEndian);
    view.setUint32(4, 0, littleEndian);
    view.setUint32(8, count, littleEndian);
    view.setUint32(12, origTableOffset, littleEndian);
    view.setUint32(16, transTableOffset, littleEndian);
    view.setUint32(20, 0, littleEndian);
    view.setUint32(24, 0, littleEndian);
    for (let i = 0; i < count; i++) {
        view.setUint32(origTableOffset + i * 8, origMeta[i][0], littleEndian);
        view.setUint32(origTableOffset + i * 8 + 4, origMeta[i][1], littleEndian);
        view.setUint32(transTableOffset + i * 8, transMeta[i][0], littleEndian);
        view.setUint32(transTableOffset + i * 8 + 4, transMeta[i][1], littleEndian);
        bytes.set(encoded[i][0], origMeta[i][1]);
        bytes.set(encoded[i][1], transMeta[i][1]);
    }
    return bytes;
}

test('setLanguage, loadCatalog, parseMo and pluralIndex handle ru, en and system modes for both endiannesses', () => {
    assert.equal(parseMo(new Uint8Array(10)).size, 0);
    assert.equal(parseMo(new Uint8Array(28)).size, 0);

    const pairs = [
        ['Opening {app}…', 'Открытие {app}…'],
        ['glass\u0004Clear', 'Прозрачное'],
        ['{count} file\u0000{count} files', '{count} файл\u0000{count} файла\u0000{count} файлов'],
    ];

    for (const littleEndian of [true, false]) {
        const moBytes = buildMo(pairs, littleEndian);
        const parsed = parseMo(moBytes);
        assert.deepEqual(parsed.get('Opening {app}…'), ['Открытие {app}…']);
        assert.deepEqual(parsed.get('glass\u0004Clear'), ['Прозрачное']);
        assert.deepEqual(parsed.get('{count} file'), ['{count} файл', '{count} файла', '{count} файлов']);

        const systemExt = {
            path: '/fake/ext',
            gettext: text => `sys:${text}`,
            ngettext: (one, many, count) => `sys:${count === 1 ? one : many}`,
            pgettext: (context, text) => `sys:${context}|${text}`,
        };
        const readPaths = [];
        setTranslations(systemExt, path => {
            readPaths.push(path);
            return moBytes;
        });
        try {
            setLanguage('ru');
            assert.equal(_('Opening {app}…', {app: 'Files'}), 'Открытие Files…');
            assert.equal(pgettext('glass', 'Clear'), 'Прозрачное');
            assert.equal(ngettext('{count} file', '{count} files', 1), '1 файл');
            assert.equal(ngettext('{count} file', '{count} files', 2), '2 файла');
            assert.equal(ngettext('{count} file', '{count} files', 5), '5 файлов');
            assert.equal(ngettext('{count} file', '{count} files', 11), '11 файлов');
            assert.equal(ngettext('{count} file', '{count} files', 21), '21 файл');
            assert.deepEqual(readPaths, ['/fake/ext/locale/ru/LC_MESSAGES/isle.mo']);

            setLanguage('en');
            assert.equal(_('Opening {app}…', {app: 'Files'}), 'Opening Files…');
            assert.equal(pgettext('glass', 'Clear'), 'Clear');
            assert.equal(ngettext('{count} file', '{count} files', 1), '1 file');
            assert.equal(ngettext('{count} file', '{count} files', 2), '2 files');

            setLanguage('system');
            assert.equal(_('Opening {app}…', {app: 'Files'}), 'sys:Opening Files…');
            assert.equal(pgettext('glass', 'Clear'), 'sys:glass|Clear');
            assert.equal(ngettext('{count} file', '{count} files', 2), 'sys:2 files');
        } finally {
            setLanguage('system');
            setTranslations(null);
        }
    }
});

for (const file of readdirSync(po).filter(name => name.endsWith('.po'))) {
    const language = file.replace(/\.po$/, '');
    const [header, ...messages] = entries(readFileSync(resolve(po, file), 'utf8'));

    test(`${file}: every text translated, none left fuzzy`, () => {
        assert.equal(header.id, '');
        assert.deepEqual(messages.filter(m => m.fuzzy || m.strings.some(s => !s)).map(m => m.id), []);
    });

    test(`${file}: each translation has the English text's blanks, no more, no fewer`, () => {
        const wrong = messages.filter(m => m.strings.some(s => blanks(s).join() !== blanks(m.plural ?? m.id).join() &&
            blanks(s).join() !== blanks(m.id).join()));
        assert.deepEqual(wrong.map(m => m.id), []);
    });

    test(`${file}: as many plural forms as the language has`, () => {
        const forms = Number(/nplurals=(\d+)/.exec(header.strings[0])?.[1]);
        if (PLURALS[language])
            assert.equal(forms, PLURALS[language]);
        assert.deepEqual(messages.filter(m => m.plural && m.strings.length !== forms).map(m => m.id), []);
    });

    test(`${file}: matches isle.pot entries including msgctxt and msgid_plural`, () => {
        assert.deepEqual(identities(messages), identities(templateMessages));
        // A fixture with an altered msgctxt is rejected.
        const wrongContext = messages.map(m => m.context === 'glass' ? {...m, context: 'wrong'} : m);
        assert.notDeepEqual(identities(wrongContext), identities(templateMessages));
    });
}
