import * as _ from 'lodash';
import { Constants } from './constants';
import { Common } from './common';
import { ComponentConfig } from './component.config';
import { CPIf } from "./map/directive/cp-if";
import { createReactive, disposeReactive, isReactive, makeReactiveAccessors, subscribeReactive } from './reactive';

export class ComponentInstance {

    config: ComponentConfig;
    element: any;
    contextObj;
    componentScope;
    destroyed: boolean;
    constantsValue = {};
    functionsValue = {};
    bindingsValue = {};

    private bindingDisposers: Array<() => void> = [];
    private bindingValues = {};
    private contextFirstSegmentSyncs = {};
    private disposed = false;
    private domListenerRegistered = false;
    private domNodeRemovedHandler = () => setTimeout(() => { if (!document.body.contains(this.element)) this.destroy(); }, 0);

    constructor(_element, _config: ComponentConfig) {
        _config.controllerAs = _config.controllerAs || '$ctrl';
        this.element = _element;
        this.element.$instance = this;
        this.config = _config;
        this.config.controller = this.config.controller || function () { };
        this.element.innerHTML = this.config.template;
        this.destroyed = true;
        this.registerController();
    }

    registerController() {
        window['capivara'].controller(this.element, (scope) => {
            this.componentScope = scope;
        });
    }

    private scheduleScopeReload() {
        const scope = Common.getScope(this.element);
        if (scope && scope.scheduleReload) scope.scheduleReload();
    }

    private isClassController(controller: any): boolean {
        return /^class[\s{]/.test(Function.prototype.toString.call(controller).replace(/^\s+/, ''));
    }

    private createControllerInstance() {
        const controller: any = this.config.controller;
        const notify = () => this.scheduleScopeReload();
        if (this.isClassController(controller)) {
            const instance = new controller(this.componentScope);
            return makeReactiveAccessors(instance, notify);
        }
        const target = Object.create(controller.prototype || Object.prototype);
        const reactiveInstance = createReactive(target, notify);
        const returned = controller.call(reactiveInstance, this.componentScope);
        if (returned !== null && (typeof returned === 'object' || typeof returned === 'function') && returned !== reactiveInstance) {
            if (returned && typeof returned === 'object' && !returned.nodeType && !(returned instanceof Date)) {
                const proto = Object.getPrototypeOf(returned);
                if (proto === Object.prototype || proto === null || Array.isArray(returned)) {
                    return createReactive(returned, notify);
                }
                return makeReactiveAccessors(returned, notify);
            }
            return returned;
        }
        return reactiveInstance;
    }

    initController() {
        if (this.destroyed) {
            this.disposed = false;
            const existingScope = Common.getScope(this.element);
            if (existingScope && existingScope.activate) existingScope.activate();
            this.registerDomRemovedListener();
            if (this.config.controller) {
                this.componentScope[this.config.controllerAs] = this.createControllerInstance();
            }
            this.applyContains();
            this.applyFunctions();
            this.applyBindings();
            if (this.componentScope[this.config.controllerAs] && this.componentScope[this.config.controllerAs].$onInit) {
                this.componentScope[this.config.controllerAs].$onInit();
            }
            this.destroyed = false;
            Common.getScope(this.element).$emit('$onInit');
        }
    }

    private registerDomRemovedListener() {
        if (this.domListenerRegistered) return;
        this.domListenerRegistered = true;
        window['capivara'].$on('DOMNodeRemoved', this.domNodeRemovedHandler);
    }

    private removeDomRemovedListener() {
        if (!this.domListenerRegistered) return;
        this.domListenerRegistered = false;
        if (window['capivara'].$off) window['capivara'].$off('DOMNodeRemoved', this.domNodeRemovedHandler);
    }

    /**
     * @description Renderiza o template no elemento.
     */
    build() {
        if (!this.element.hasAttribute(Constants.IF_ATTRIBUTE_NAME)) {
            this.initController();
        }
        this.registerDomRemovedListener();
    }

    /**
     * @description Função executada quando o elemento é destruído do documento.
     */
    destroy() {
        if (this.disposed) {
            this.destroyed = true;
            return;
        }
        this.disposed = true;
        this.destroyed = true;
        const controllerInstance = this.componentScope && this.config ? this.componentScope[this.config.controllerAs] : null;
        try {
            if (controllerInstance && controllerInstance.$destroy) {
                controllerInstance.$destroy();
            }
        } finally {
            const disposers = this.bindingDisposers.slice().reverse();
            this.bindingDisposers = [];
            this.contextFirstSegmentSyncs = {};
            disposers.forEach(dispose => {
                try { dispose(); } catch (e) { }
            });
            if (controllerInstance) disposeReactive(controllerInstance);
            const scope = Common.getScope(this.element);
            if (scope && scope.destroy) scope.destroy();
            this.removeDomRemovedListener();
        }
    }



    /**
     * @description
     * @param obj Contexto dos bindings, o contexto é o objeto que possui os valores dos bindings
     */
    context(obj) {
        this.contextObj = obj;
        return this;
    }

    /**
     * @description Cria os bindings que o componente espera.
     * @param _bindings Objeto com o nome dos bindings
     */
    bindings(_bindings = {}) {
        if (!this.contextObj) {
            console.error('Bindings ainda não aplicados. Primeiro, é necessário informar o contexto.');
            return this;
        }
        this.bindingsValue = _bindings;
        return this;
    }

    applyBindings() {
        (this.config.bindings || []).forEach(key => {
            if (this.bindingsValue[key]) {
                this.setAttributeValue(this.bindingsValue, key);
                this.createObserverContext(this.bindingsValue, key);
                this.createObserverScope(this.bindingsValue, key);
            }
        });
    }

    /**
    * @description Observa o componente quando houver alteração é modificado o contexto
    */
    createObserverScope(_bindings, key) {
        const syncFromScope = () => {
            if (this.disposed) return;
            const scope = Common.getScope(this.element);
            if (!scope || !scope.scope) return;
            const ctrlPath = this.config.controllerAs + '.$bindings.' + key;
            const compatPath = '$bindings.' + key;
            let value: any;
            if (_.has(scope.scope, ctrlPath)) {
                value = _.get(scope.scope, ctrlPath);
            } else if (_.has(scope.scope, compatPath)) {
                value = _.get(scope.scope, compatPath);
            } else {
                return;
            }
            if (_.isEqual(value, this.bindingValues[key])) {
                // O valor pode ter vindo apenas pelo caminho de compatibilidade.
                const compatValue = _.get(scope.scope, compatPath);
                if (!_.has(scope.scope, ctrlPath) || _.isEqual(compatValue, value)) return;
                value = compatValue;
                if (_.isEqual(value, this.bindingValues[key])) return;
            }
            this.bindingValues[key] = value;
            _.set(this.contextObj, _bindings[key], value);
        };

        const scope = Common.getScope(this.element);
        if (scope && scope.scope) {
            this.bindingDisposers.push(subscribeReactive(scope.scope, syncFromScope));
            const controllerInstance = scope.scope[this.config.controllerAs];
            if (controllerInstance && controllerInstance !== scope.scope) {
                this.bindingDisposers.push(subscribeReactive(controllerInstance, syncFromScope));
            }
        }
    }

    /**
     * @description Observa o contexto, quando houver alteração é modificado no escopo do componente
     */
    createObserverContext(_bindings, key) {
        const syncFromContext = () => {
            if (this.disposed) return;
            const value = _.get(this.contextObj, _bindings[key]);
            if (_.isEqual(value, this.bindingValues[key])) return;
            this.setAttributeValue(_bindings, key);
        };

        if (!this.contextObj || typeof this.contextObj !== 'object') return;

        if (isReactive(this.contextObj)) {
            this.bindingDisposers.push(subscribeReactive(this.contextObj, syncFromContext));
            return;
        }

        const first = this.getFirstAttribute(_bindings, key);
        const syncs = this.contextFirstSegmentSyncs[first] || (this.contextFirstSegmentSyncs[first] = []);
        syncs.push(syncFromContext);
        if (syncs.length > 1) return;

        const contextObject = this.contextObj;
        let stored = contextObject[first];
        try {
            Object.defineProperty(contextObject, first, {
                configurable: true,
                enumerable: true,
                get: () => stored,
                set: (newValue) => {
                    if (newValue === stored) return;
                    stored = newValue;
                    const callbacks = (this.contextFirstSegmentSyncs[first] || []).slice();
                    callbacks.forEach(callback => callback());
                }
            });
            this.bindingDisposers.push(() => {
                Object.defineProperty(contextObject, first, {
                    configurable: true,
                    enumerable: true,
                    writable: true,
                    value: stored
                });
            });
        } catch (e) {
            this.contextObj = createReactive(contextObject, () => syncFromContext());
            this.bindingDisposers.push(subscribeReactive(this.contextObj, syncFromContext));
        }
    }

    getFirstAttribute(_bindings, key) {
        return _bindings[key].indexOf('.') != -1 ? _bindings[key].substring(0, _bindings[key].indexOf('.')) : _bindings[key];
    }

    setAttributeValue(_bindings, key) {
        const value = _.get(this.contextObj, _bindings[key]);
        this.bindingValues[key] = value;
        _.set(Common.getScope(this.element).scope, this.config.controllerAs + '.$bindings.' + key, value);
        //Mantém compatibilidade
        _.set(Common.getScope(this.element).scope, '$bindings.' + key, value);
        Common.getScope(this.element).mapDom.reload();
    }

    /**
     * @description Crie valores sem referências
     * @param _constants Objeto com o nome das constants
     */
    constants(_constants) {
        this.constantsValue = _constants;
        return this;
    }

    applyContains() {
        (this.config.constants || []).forEach(key => {
            if (this.constantsValue[key]) {
                _.set(Common.getScope(this.element).scope, this.config.controllerAs + '.$constants.' + key, this.constantsValue[key]);
                //Mantém compatibilidade
                _.set(Common.getScope(this.element).scope, '$constants.' + key, this.constantsValue[key]);
            }
        });
    }

    functions(_functions) {
        this.functionsValue = _functions;
        return this;
    }

    applyFunctions() {
        (this.config.functions || []).forEach(key => {
            if (this.functionsValue[key]) {
                _.set(Common.getScope(this.element).scope, this.config.controllerAs + '.$functions.' + key, this.functionsValue[key]);
                //Mantém compatibilidade
                _.set(Common.getScope(this.element).scope, '$functions.' + key, this.functionsValue[key]);
            }
        });
    }

}
