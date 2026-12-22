// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 zickrian

import assert from 'node:assert/strict';
import {test} from 'node:test';

import {
    attachController,
    attachResultsTarget,
    closeResultsTarget,
    createResultsTarget,
    deliverResults,
    detachController,
    detachResultsTarget,
    flushResults,
    markControllerReady,
    resetResultsTarget,
    waitActiveController,
} from '../../gnome-extension/src/resultsTarget.js';

function mockDaemon(initialOwner = ':1.10') {
    let assistantOwner = initialOwner;
    const calls = [];
    return {
        calls,
        setOwner(nextOwner) {
            assistantOwner = nextOwner;
        },
        owner(iface) {
            return iface === 'assistant' ? assistantOwner : null;
        },
        call(iface, method, ...args) {
            calls.push([iface, method, ...args]);
        },
    };
}

test('delivers immediately when daemon is connected and owner matches', () => {
    const daemon = mockDaemon(':1.10');
    const target = createResultsTarget(daemon);
    const results = [{type: 'open', ok: true, detail: ''}];

    deliverResults(target, target.generation, ':1.10', 3, results);

    assert.deepEqual(daemon.calls, [
        ['assistant', 'Results', 3, JSON.stringify(results)],
    ]);
    assert.deepEqual(target.pending, []);
});

test('queues when owner is not yet known and flushes once assistant connects', () => {
    const daemon = mockDaemon(null);
    const target = createResultsTarget(daemon);
    const results = [{type: 'copy', ok: true, detail: ''}];

    deliverResults(target, target.generation, ':1.10', 1, results);
    assert.equal(daemon.calls.length, 0);
    assert.equal(target.pending.length, 1);

    // Flush before owner appears does nothing and keeps the item queued.
    flushResults(target);
    assert.equal(daemon.calls.length, 0);
    assert.equal(target.pending.length, 1);

    daemon.setOwner(':1.10');
    flushResults(target);

    assert.deepEqual(daemon.calls, [
        ['assistant', 'Results', 1, JSON.stringify(results)],
    ]);
    assert.deepEqual(target.pending, []);
});

test('live reload handoff queues results while detached and flushes to new daemon', () => {
    const oldDaemon = mockDaemon(':1.20');
    const newDaemon = mockDaemon(null);
    const target = createResultsTarget(oldDaemon);
    const results = [{type: 'write', ok: true, detail: 'done'}];

    detachResultsTarget(target, oldDaemon);
    deliverResults(target, target.generation, ':1.20', 2, results);

    assert.equal(oldDaemon.calls.length, 0);
    assert.equal(newDaemon.calls.length, 0);
    assert.equal(target.pending.length, 1);

    attachResultsTarget(target, newDaemon);
    newDaemon.setOwner(':1.20');
    flushResults(target);

    assert.equal(oldDaemon.calls.length, 0);
    assert.deepEqual(newDaemon.calls, [
        ['assistant', 'Results', 2, JSON.stringify(results)],
    ]);
    assert.deepEqual(target.pending, []);
});

test('detachResultsTarget is a no-op if a newer daemon is already attached', () => {
    const oldDaemon = mockDaemon(':1.20');
    const newDaemon = mockDaemon(':1.20');
    const target = createResultsTarget(oldDaemon);
    const results = [{type: 'open', ok: true, detail: ''}];

    attachResultsTarget(target, newDaemon);
    detachResultsTarget(target, oldDaemon);
    deliverResults(target, target.generation, ':1.20', 4, results);

    assert.equal(target.daemon, newDaemon);
    assert.deepEqual(newDaemon.calls, [
        ['assistant', 'Results', 4, JSON.stringify(results)],
    ]);
});

test('drops stale results when isled restarted with a different D-Bus owner', () => {
    const daemon = mockDaemon(':1.31');
    const target = createResultsTarget(daemon);

    deliverResults(target, target.generation, ':1.30', 1, [{type: 'open', ok: true}]);
    assert.equal(daemon.calls.length, 0);

    // Queued before new proxy connects, then a different owner appears.
    daemon.setOwner(null);
    deliverResults(target, target.generation, ':1.30', 2, [{type: 'open', ok: true}]);
    assert.equal(target.pending.length, 1);

    daemon.setOwner(':1.31');
    flushResults(target);

    assert.equal(daemon.calls.length, 0);
    assert.deepEqual(target.pending, []);
});

test('never queues or delivers results when owner is null or empty', () => {
    const daemon = mockDaemon(null);
    const target = createResultsTarget(daemon);

    deliverResults(target, target.generation, null, 1, [{type: 'open', ok: true}]);
    deliverResults(target, target.generation, '', 2, [{type: 'open', ok: true}]);
    assert.deepEqual(target.pending, []);

    daemon.setOwner(':1.40');
    flushResults(target);
    assert.equal(daemon.calls.length, 0);
});

test('resetResultsTarget bumps generation, clears pending, and drops old in-flight results', () => {
    const daemon = mockDaemon(null);
    const target = createResultsTarget(daemon);
    const oldGen = target.generation;

    deliverResults(target, oldGen, ':1.50', 1, [{type: 'open', ok: true}]);
    assert.equal(target.pending.length, 1);

    resetResultsTarget(target);
    assert.equal(target.generation, oldGen + 1);
    assert.deepEqual(target.pending, []);

    daemon.setOwner(':1.50');
    deliverResults(target, oldGen, ':1.50', 2, [{type: 'open', ok: true}]);
    flushResults(target);

    assert.equal(daemon.calls.length, 0);
});

test('closeResultsTarget drops queued items and blocks further attach, deliver, or flush', () => {
    const daemon = mockDaemon(null);
    const nextDaemon = mockDaemon(':1.60');
    const target = createResultsTarget(daemon);

    deliverResults(target, target.generation, ':1.60', 1, [{type: 'open', ok: true}]);
    assert.equal(target.pending.length, 1);

    closeResultsTarget(target);
    assert.equal(target.closed, true);
    assert.equal(target.daemon, null);
    assert.deepEqual(target.pending, []);

    attachResultsTarget(target, nextDaemon);
    assert.equal(target.daemon, null);

    deliverResults(target, target.generation, ':1.60', 2, [{type: 'open', ok: true}]);
    flushResults(target);

    assert.equal(daemon.calls.length, 0);
    assert.equal(nextDaemon.calls.length, 0);
    assert.deepEqual(target.pending, []);
});

test('waitActiveController resolves immediately when ready, waits across live reload, and resolves null when closed', async () => {
    const oldDaemon = mockDaemon(':1.70');
    const newDaemon = mockDaemon(':1.70');
    const target = createResultsTarget(oldDaemon);
    const oldController = {id: 'old'};
    const newController = {id: 'new'};

    attachController(target, oldController);
    markControllerReady(target, oldController);
    assert.equal(await waitActiveController(target), oldController);

    detachController(target, oldController);
    const pending = waitActiveController(target);

    attachController(target, newController);
    // Not ready until markControllerReady is called.
    let settled = false;
    pending.then(() => { settled = true; });
    await Promise.resolve();
    assert.equal(settled, false);

    attachResultsTarget(target, newDaemon);
    markControllerReady(target, newController);
    assert.equal(await pending, newController);

    detachController(target, newController);
    const closing = waitActiveController(target);
    closeResultsTarget(target);
    assert.equal(await closing, null);
    assert.equal(await waitActiveController(target), null);
});

test('resetResultsTarget resolves pending generation-scoped waiters with null and rejects stale generation checks', async () => {
    const daemon = mockDaemon(':1.80');
    const target = createResultsTarget(daemon);
    const controller = {id: 'c1'};
    const gen = target.generation;

    // Waiter queued across a reload, then isled restarts before controller becomes ready.
    const staleWaiter = waitActiveController(target, gen);
    resetResultsTarget(target);
    assert.equal(await staleWaiter, null);

    // Even once a controller is ready, an older generation must not run.
    attachController(target, controller);
    markControllerReady(target, controller);
    assert.equal(await waitActiveController(target, gen), null);
    assert.equal(await waitActiveController(target, target.generation), controller);
});
