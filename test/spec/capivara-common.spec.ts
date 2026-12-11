import { } from 'jasmine';
import { Common } from '../../src/common';


describe('test method evalInContext', () => {
    let person = { firstName: 'Mateus', lastName: 'Miranda de Almeida', idade: 22 };
    it('Should return object first name', () => {
        expect(Common.evalInContext('firstName', person)).toEqual(person.firstName);
    });
    it('Should return object last name', () => {
        expect(Common.evalInContext('lastName', person)).toEqual(person.lastName);
    });
    it('Should return object first name and last name', () => {
        expect(Common.evalInContext('firstName + \' \' + lastName', person)).toEqual(person.firstName + ' ' + person.lastName);
    });
    it('Should return the sum of the values', () => {
        expect(Common.evalInContext('numberOne + numberTwo', { numberOne: 10, numberTwo: 20 })).toEqual(30);
    });
    it('Should return the values subtraction', () => {
        expect(Common.evalInContext('numberOne - numberTwo', { numberOne: 50, numberTwo: 10 })).toEqual(40);
    });
    it('Should return the division of values', () => {
        expect(Common.evalInContext('numberOne / numberTwo', { numberOne: 100, numberTwo: 10 })).toEqual(10);
    });
    it('Should return the multiplication of values', () => {
        expect(Common.evalInContext('numberOne * numberTwo', { numberOne: 100, numberTwo: 50 })).toEqual(5000);
    });

    it('Should return the value of the math operation', () => {
        expect(Common.evalInContext('numberOne + ((10 * numberTwo) / 25)', { numberOne: 70, numberTwo: 80 })).toEqual(102);
    });

    it('Should resolve nested paths, indexes and missing values', () => {
        const context = { pessoa: { nome: 'Ana' }, items: [10, 20, 30] };
        expect(Common.evalInContext('pessoa.nome', context)).toEqual('Ana');
        expect(Common.evalInContext('items[1]', context)).toEqual(20);
        expect(Common.evalInContext('pessoa.missing.deep', context)).toEqual(undefined);
        expect(Common.evalInContext('missing', {})).toEqual(undefined);
    });

    it('Should evaluate comparisons, logical and ternary expressions', () => {
        expect(Common.evalInContext('contador == 2', { contador: 2 })).toEqual(true);
        expect(Common.evalInContext('contador == 2 ? \'two\' : \'other\'', { contador: 3 })).toEqual('other');
        expect(Common.evalInContext('a && b', { a: true, b: false })).toEqual(false);
        expect(Common.evalInContext('a || b', { a: false, b: 'fallback' })).toEqual('fallback');
        expect(Common.evalInContext('!visible', { visible: false })).toEqual(true);
        expect(Common.evalInContext('-number', { number: 5 })).toEqual(-5);
        expect(Common.evalInContext('total % 3', { total: 10 })).toEqual(1);
    });

    it('Should short-circuit logical expressions without calling missing functions', () => {
        expect(Common.evalInContext('false && missing()', {})).toEqual(false);
        expect(Common.evalInContext('true || missing()', {})).toEqual(true);
    });

    it('Should call context functions with the correct receiver', () => {
        const context = {
            prefix: 'hi',
            greet: function (name) { return this.prefix + ' ' + name; }
        };
        expect(Common.evalInContext('greet(\'Ana\')', context)).toEqual('hi Ana');
        expect(Common.evalInContext('nested.greet()', { nested: { value: 7, greet: function () { return this.value; } } })).toEqual(7);
    });

    it('Should evaluate literals and string concatenation', () => {
        expect(Common.evalInContext('\'red\'', {})).toEqual('red');
        expect(Common.evalInContext('true', {})).toEqual(true);
        expect(Common.evalInContext('null', {})).toEqual(null);
        expect(Common.evalInContext('name + \'!\'', { name: 'Ana' })).toEqual('Ana!');
        expect(Common.evalInContext('', {})).toEqual(undefined);
    });

    it('Should throw a syntax error for invalid expressions instead of dynamic code evaluation', () => {
        expect(() => Common.evalInContext('a +', { a: 1 })).toThrow();
        expect(() => Common.evalInContext('a b', { a: 1, b: 2 })).toThrow();
    });

    it('splitTopLevel should only split at the top level', () => {
        expect(Common.splitTopLevel('a, f(b, c), \'x,y\', {k: 1, j: 2}')).toEqual(['a', ' f(b, c)', ' \'x,y\'', ' {k: 1, j: 2}']);
    });

});

describe('test method will test all the getAttribute functions', () => {
    let element = document.createElement('div');
    element.setAttribute('cp-show', 'myVariable');
    it('Should contain the attribute cp-show', () => {
        expect(Common.getAttributeCpShow(element)).toEqual('myVariable');
    });
    element.setAttribute('cp-if', 'myVariable');
    it('Should contain the attribute cp-if', () => {
        expect(Common.getAttributeCpIf(element)).toEqual('myVariable');
    });
    element.setAttribute('cp-else-if', 'myVariable');
    it('Should contain the attribute cp-else-if', () => {
        expect(Common.getAttributeCpElseIf(element)).toEqual('myVariable');
    });
    element.setAttribute('cp-else', 'myVariable');
    it('Should contain the attribute cp-else', () => {
        expect(Common.getAttributeCpElse(element)).toEqual('myVariable');
    });
    element.setAttribute('cp-init', 'myVariable');
    it('Should contain the attribute cp-init', () => {
        expect(Common.getAttributeCpInit(element)).toEqual('myVariable');
    });
    element.setAttribute('cp-class', 'myVariable');
    it('Should contain the attribute cp-class', () => {
        expect(Common.getAttributeCpClass(element)).toEqual('myVariable');
    });
    element.setAttribute('cp-style', 'myVariable');
    it('Should contain the attribute cp-style', () => {
        expect(Common.getAttributeCpStyle(element)).toEqual('myVariable');
    });
});

describe('This will test the scope function', () => {
    let element = document.createElement('div');
    element.id = 'elementDiv';
    element.innerHTML = '<p>Sample example</p>'
    document.body.appendChild(element);
    let otherElement = document.createElement('div');
    otherElement.id = 'otherElementDiv';
    element.innerHTML = '<p>This is Other sample example</p>'
    document.body.appendChild(otherElement);
    
    let scope = Common.getScope(element);

    it('Should not contain the getScope element', () =>{
        expect(Common.getScope(element)).not.toEqual(otherElement);
    });
    it('Should contain the getScope element', () => {
        expect(Common.getScope(element)).toEqual(scope);
    });
});