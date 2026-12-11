export type ChangeListener = () => void;

interface ReactiveState {
    target: any;
    proxy: any;
    active: boolean;
    listeners: ChangeListener[];
    onChange: ChangeListener;
    cache: WeakMap<any, any>;
    suppress: number;
}

const proxyToState: WeakMap<any, ReactiveState> = new WeakMap();
const targetToState: WeakMap<any, ReactiveState> = new WeakMap();

const ARRAY_MUTATORS = ['push', 'pop', 'shift', 'unshift', 'splice', 'sort', 'reverse', 'fill', 'copyWithin'];

function isPlainObjectOrArray(value: any): boolean {
    if (value === null || typeof value !== 'object') return false;
    if (Array.isArray(value)) return true;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
}

function isWrapable(value: any): boolean {
    if (value === null || typeof value !== 'object') return false;
    if (value instanceof Date || value instanceof RegExp || value instanceof Error) return false;
    if (value.nodeType) return false;
    return true;
}

function getState(value: any): ReactiveState {
    if (value === null || (typeof value !== 'object' && typeof value !== 'function')) return null;
    return proxyToState.get(value) || targetToState.get(value) || null;
}

function sameValue(a: any, b: any): boolean {
    if (a === b) return true;
    if (a !== a && b !== b) return true;
    const aState = getState(a);
    const bState = getState(b);
    const aRaw = aState ? aState.target : a;
    const bRaw = bState ? bState.target : b;
    return aRaw === bRaw;
}

function notify(state: ReactiveState): void {
    if (!state.active || state.suppress > 0) return;
    if (state.onChange) state.onChange();
    const listeners = state.listeners.slice();
    listeners.forEach(listener => {
        try {
            listener();
        } catch (e) {
            if (typeof console !== 'undefined' && console.error) console.error(e);
        }
    });
}

function wrapNested(value: any, state: ReactiveState): any {
    if (!isPlainObjectOrArray(value)) return value;
    if (getState(value)) return value;
    const cached = state.cache.get(value);
    if (cached) return cached;
    const proxy = createProxy(value, state);
    state.cache.set(value, proxy);
    return proxy;
}

function createProxy(target: any, rootState?: ReactiveState): any {
    let state = rootState;
    if (!state) {
        state = {
            target: target,
            proxy: null,
            active: true,
            listeners: [],
            onChange: null,
            cache: new WeakMap(),
            suppress: 0
        };
    }

    const handler = {
        get(t: any, prop: string) {
            const value = t[prop];
            if (Array.isArray(t) && ARRAY_MUTATORS.indexOf(<string>prop) !== -1 && typeof value === 'function') {
                return function (...args: any[]) {
                    if (!state.active) return value.apply(t, args);
                    state.suppress++;
                    let result: any;
                    try {
                        result = value.apply(t, args);
                    } finally {
                        state.suppress--;
                    }
                    notify(state);
                    return result;
                };
            }
            return wrapNested(value, state);
        },
        set(t: any, prop: string, value: any) {
            const oldValue = t[prop];
            if (sameValue(oldValue, value)) {
                try { t[prop] = value; } catch (e) { }
                return true;
            }
            try {
                t[prop] = value;
            } catch (e) {
                return false;
            }
            notify(state);
            return true;
        },
        deleteProperty(t: any, prop: string) {
            const had = prop in t;
            let deleted = true;
            try {
                deleted = delete t[prop];
            } catch (e) {
                deleted = false;
            }
            if (had && deleted) notify(state);
            return deleted;
        },
        defineProperty(t: any, prop: string, descriptor: PropertyDescriptor) {
            let defined = true;
            try {
                Object.defineProperty(t, prop, descriptor);
            } catch (e) {
                defined = false;
            }
            if (defined) notify(state);
            return defined;
        }
    };

    const proxy = new Proxy(target, handler);
    if (!rootState) {
        state.proxy = proxy;
        proxyToState.set(proxy, state);
        targetToState.set(target, state);
    } else {
        proxyToState.set(proxy, rootState);
    }
    return proxy;
}

export function createReactive(target: any, onChange?: ChangeListener): any {
    if (!isWrapable(target)) return target;
    const existing = getState(target);
    if (existing) {
        if (onChange && !existing.onChange) existing.onChange = onChange;
        return existing.proxy;
    }
    const proxy = createProxy(target);
    proxyToState.get(proxy).onChange = onChange || null;
    return proxy;
}

export function makeReactiveAccessors(instance: any, onChange?: ChangeListener): any {
    if (!instance || (typeof instance !== 'object' && typeof instance !== 'function')) return instance;
    let state = getState(instance);
    if (state) {
        if (onChange && !state.onChange) state.onChange = onChange;
        return instance;
    }
    state = {
        target: instance,
        proxy: instance,
        active: true,
        listeners: [],
        onChange: onChange || null,
        cache: new WeakMap(),
        suppress: 0
    };
    proxyToState.set(instance, state);
    targetToState.set(instance, state);

    Object.keys(instance).forEach(key => {
        let descriptor: PropertyDescriptor;
        try {
            descriptor = Object.getOwnPropertyDescriptor(instance, key);
        } catch (e) {
            return;
        }
        if (!descriptor || !('value' in descriptor) || !descriptor.configurable) return;
        let stored = descriptor.value;
        try {
            Object.defineProperty(instance, key, {
                configurable: true,
                enumerable: descriptor.enumerable,
                get: () => wrapNested(stored, state),
                set: (newValue: any) => {
                    if (sameValue(stored, newValue)) return;
                    stored = newValue;
                    notify(state);
                }
            });
        } catch (e) { }
    });
    return instance;
}

export function isReactive(value: any): boolean {
    return !!getState(value);
}

export function toRaw(value: any): any {
    const state = getState(value);
    return state ? state.target : value;
}

export function subscribeReactive(value: any, listener: ChangeListener): () => void {
    const state = getState(value);
    if (!state || !state.active) return () => { };
    state.listeners.push(listener);
    return () => {
        const index = state.listeners.indexOf(listener);
        if (index !== -1) state.listeners.splice(index, 1);
    };
}

export function disposeReactive(value: any): void {
    const state = getState(value);
    if (!state) return;
    state.active = false;
    state.listeners.length = 0;
}

export function reactivateReactive(value: any): void {
    const state = getState(value);
    if (state) state.active = true;
}
