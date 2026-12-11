import * as _ from 'lodash';
import { Constants } from './constants';
import { evaluateExpression } from './expression';

export namespace Common {

    /**
     * @description Avalia uma expressão segura no contexto informado, sem
     * avaliação dinâmica de código. O nome é mantido por compatibilidade.
     * @param source Expressão (caminho, literal ou operação) a ser avaliada.
     * @param context Objeto/escopo a partir do qual os identificadores são resolvidos.
     */
    export function evalInContext(source, context) {
        return evaluateExpression(source, context);
    }

    export function evaluateExpressionInContext(source, context) {
        return evaluateExpression(source, context);
    }

    /**
     * @description Divide `source` pelo delimitador somente no nível mais
     * externo (respeitando parênteses, colchetes, chaves e strings).
     */
    export function splitTopLevel(source, delimiter = ',') {
        const parts = [];
        let current = '';
        let depthParen = 0, depthBracket = 0, depthBrace = 0;
        let quote = null;
        let escaped = false;
        const text = source || '';
        for (let i = 0; i < text.length; i++) {
            const ch = text.charAt(i);
            if (quote) {
                current += ch;
                if (escaped) escaped = false;
                else if (ch === '\\') escaped = true;
                else if (ch === quote) quote = null;
                continue;
            }
            if (ch === '\'' || ch === '"') {
                quote = ch;
                current += ch;
                continue;
            }
            if (ch === '(') depthParen++;
            else if (ch === ')') depthParen--;
            else if (ch === '[') depthBracket++;
            else if (ch === ']') depthBracket--;
            else if (ch === '{') depthBrace++;
            else if (ch === '}') depthBrace--;
            if (ch === delimiter && depthParen === 0 && depthBracket === 0 && depthBrace === 0) {
                parts.push(current);
                current = '';
                continue;
            }
            current += ch;
        }
        parts.push(current);
        return parts;
    }

    export function getFirstKey(str: string) {
        let firstKey = (str.indexOf('.') != -1 ? str.substring(0, str.indexOf('.')) : str).replace(/ /g, '');
        return firstKey.split('(').join('').split(')').join('').replace(/!/g, '');
    }

    export function getAttributeCpShow(element) {
        return element.getAttribute(Constants.SHOW_ATTRIBUTE_NAME);
    }

    export function getAttributeCpIf(element) {
        return element.getAttribute(Constants.IF_ATTRIBUTE_NAME);
    }

    export function getAttributeCpElseIf(element) {
        return element.getAttribute(Constants.ELSE_IF_ATTRIBUTE_NAME);
    }

    export function getAttributeCpElse(element) {
        return element.getAttribute(Constants.ELSE_ATTRIBUTE_NAME);
    }

    export function getAttributeCpInit(element) {
        return element.getAttribute(Constants.INIT_ATTRIBUTE_NAME);
    }

    export function getAttributeCpStyle(element) {
        return element.getAttribute(Constants.STYLE_ATTRIBUTE_NAME);
    }

    export function getAttributeCpClass(element) {
        return element.getAttribute(Constants.CLASS_ATTRIBUTE_NAME);
    }

    export function getScope(element) {
        return element[Constants.SCOPE_ATTRIBUTE_NAME];
    }

    export function getScopeParent(element) {
        if (getScope(element)) {
            return getScope(element).scope;
        }
        if (element.parentNode) {
            return getScopeParent(element.parentNode);
        }
    }

    export function executeFunctionCallback(element, attribute) {
        let callback = getCallbackClick(element, attribute);
        if (callback && !isNative(callback)) {
            const openIndex = attribute.indexOf('(');
            const closeIndex = attribute.lastIndexOf(')');
            let params = (openIndex !== -1 && closeIndex > openIndex) ? attribute.substring(openIndex + 1, closeIndex) : '';
            const args = [];
            if (params.trim()) {
                splitTopLevel(params).forEach(param => {
                    args.push(evalInContext(param.trim(), getScope(element).scope));
                });
            }
            return callback.call(getScope(element).scope[getScope(element).mapDom.element.$instance.config.controllerAs], ...args);
        }
    }

    export function getCallbackClick(element, attribute) {
        let callback = _.get(getScope(element).scope, attribute.substring(0, attribute.indexOf('(')));
        if (!callback && element.parentNode && getScope(element.parentNode)) {
            return getCallbackClick(element.parentNode, attribute);
        }
        return callback;
    }

    export function isNative(fn) {
        return (/\{\s*\[native code\]\s*\}/).test('' + fn);
    }

    export function destroyElement(element, elementComment) {
        element.replaceWith(elementComment);
        if (element.$instance) element.$instance.destroy();
    }

    export function createElement(element, elementComment) {
        elementComment.replaceWith(element);
        if (element.$instance) element.$instance.initController();
    }

    export function isValidCondition(element, condition) {
        let scope = getScope(element);
        if (!(element.parentNode && element.parentNode.classList.contains('binding-repeat')) && scope.$parent) {
            scope = scope.$parent;
        }
        return evalInContext(condition, scope.scope);
    }

    export function appendBefore(element, elementToInsert) {
        element.parentNode.insertBefore(elementToInsert, element);
    }

    export function appendAfter(element, elementToInsert) {
        element.parentNode.insertBefore(elementToInsert, element.nextSibling);
    }

}
