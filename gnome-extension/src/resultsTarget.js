// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 zickrian

// Assistant Results routing kept apart from GNOME so tests run it anywhere (tests/).

/** Shared mutable target handed across live language reloads so in-flight batches reach the active daemon. */
export function createResultsTarget(daemon) {
    return {daemon, controller: null, controllerReady: false, waiters: [], generation: 0, pending: [], closed: false};
}

/** Binds `controller` as the current owner of `target` before its async build finishes. */
export function attachController(target, controller) {
    if (!target.closed) {
        target.controller = controller;
        target.controllerReady = false;
    }
}

/** Marks `controller` ready to handle UI confirmations and voice actions, waking any batch waiting across a reload. */
export function markControllerReady(target, controller) {
    if (target.closed || target.controller !== controller)
        return;
    target.controllerReady = true;
    const waiters = target.waiters.splice(0);
    for (const resolve of waiters)
        resolve(controller);
}

/** Detaches `controller` when tearing down for a live reload; queued waiters remain until the new controller is ready. */
export function detachController(target, controller) {
    if (target.controller === controller) {
        target.controller = null;
        target.controllerReady = false;
    }
}

/** Resolves to the active ready controller, waiting across a live reload if one is currently rebuilding, or null if closed or reset. */
export function waitActiveController(target, expectedGeneration = null) {
    if (target.closed || (expectedGeneration !== null && target.generation !== expectedGeneration))
        return Promise.resolve(null);
    if (target.controller && target.controllerReady)
        return Promise.resolve(target.controller);
    return new Promise(resolve => {
        target.waiters.push(controller => {
            if (!controller || target.closed || (expectedGeneration !== null && target.generation !== expectedGeneration))
                resolve(null);
            else
                resolve(controller);
        });
    });
}

/** Points `target` at the newly created daemon after a live reload, unless already closed. */
export function attachResultsTarget(target, daemon) {
    if (!target.closed)
        target.daemon = daemon;
}

/** Clears `target.daemon` when `daemon` tears down for a live reload, keeping queued Results for the new controller. */
export function detachResultsTarget(target, daemon) {
    if (target.daemon === daemon)
        target.daemon = null;
}

/** Sends an assistant batch's Results to the active daemon, or queues them until its assistant proxy connects. */
export function deliverResults(target, generation, owner, step, results) {
    if (target.closed || !owner || target.generation !== generation)
        return;
    const current = target.daemon?.owner('assistant') ?? null;
    if (!current) {
        target.pending.push({generation, owner, step, results});
        return;
    }
    if (current === owner)
        target.daemon.call('assistant', 'Results', step, JSON.stringify(results));
}

/** Flushes queued Results once the active daemon's assistant proxy connects, dropping any from another isled instance. */
export function flushResults(target) {
    if (target.closed || !target.daemon || !target.pending.length)
        return;
    const current = target.daemon.owner('assistant');
    if (!current)
        return;
    const pending = target.pending;
    target.pending = [];
    for (const {generation, owner, step, results} of pending) {
        if (generation === target.generation && owner && current === owner)
            target.daemon.call('assistant', 'Results', step, JSON.stringify(results));
    }
}

/** Invalidates in-flight and queued Results when isled restarts or goes away. */
export function resetResultsTarget(target) {
    target.generation++;
    target.pending = [];
    const waiters = target.waiters.splice(0);
    for (const resolve of waiters)
        resolve(null);
}

/** Stops forwarding Results once the island shuts down (not a live reload). */
export function closeResultsTarget(target) {
    target.closed = true;
    target.daemon = null;
    target.controller = null;
    target.controllerReady = false;
    target.pending = [];
    const waiters = target.waiters.splice(0);
    for (const resolve of waiters)
        resolve(null);
}
