import {} from 'jasmine';
import capivara from '../../src/index';
import { Scope } from '../../src/scope/scope';
import { createReactive, disposeReactive, isReactive, makeReactiveAccessors, subscribeReactive } from '../../src/reactive';

function tick(callback: () => void) {
    setTimeout(callback, 10);
}

function dispatchInput(element: any) {
    const event = document.createEvent('Event');
    event.initEvent('input', true, false);
    element.dispatchEvent(event);
}

describe('reactive core (Proxy)', () => {
    it('Should notify on property, nested and delete changes, but not on equal values', () => {
        let changes = 0;
        const state: any = createReactive({ pessoa: { nome: 'Ana' }, name: 'x' }, () => { changes++; });

        state.name = 'y';
        state.pessoa.nome = 'Bia';
        state.name = 'y';
        delete state.name;
        expect(changes).toEqual(3);
        expect(isReactive(state)).toBe(true);
        expect(isReactive(state.pessoa)).toBe(true);
    });

    it('Should notify once for array mutators and support direct index/length changes', () => {
        let changes = 0;
        const state: any = createReactive({ items: [1, 2] }, () => { changes++; });

        state.items.push(3);
        expect(changes).toEqual(1);
        expect(state.items.length).toEqual(3);

        state.items.pop();
        expect(changes).toEqual(2);

        state.items[0] = 99;
        expect(changes).toEqual(3);
        expect(state.items[0]).toEqual(99);
    });

    it('Should stop notifying after disposeReactive', () => {
        let changes = 0;
        const state: any = createReactive({ value: 1 }, () => { changes++; });
        const unsubscribe = subscribeReactive(state, () => { changes += 10; });

        state.value = 2;
        expect(changes).toEqual(11);

        unsubscribe();
        state.value = 3;
        expect(changes).toEqual(12);

        disposeReactive(state);
        state.value = 4;
        expect(changes).toEqual(12);
    });

    it('Should intercept existing properties of class-like instances via accessors', () => {
        function Person() { this.name = 'Ana'; }
        let changes = 0;
        const person: any = makeReactiveAccessors(new Person(), () => { changes++; });

        person.name = 'Bia';
        expect(changes).toEqual(1);
        expect(person.name).toEqual('Bia');
    });
});

describe('Scope reactivity', () => {
    it('Should reload interpolation on property, nested and array changes', (done) => {
        const element: any = document.createElement('div');
        element.innerHTML = '<p>[[name]]</p><p>[[pessoa.nome]]</p><p>[[items.length]]</p>';
        document.body.appendChild(element);
        const scope = new Scope(element);
        const proxy: any = scope.getScopeProxy();
        proxy.name = 'Ana';
        proxy.pessoa = { nome: 'Carlos' };
        proxy.items = ['a'];

        tick(() => {
            expect(element.children[0].textContent).toEqual('Ana');
            expect(element.children[1].textContent).toEqual('Carlos');
            expect(element.children[2].textContent).toEqual('1');

            proxy.pessoa.nome = 'Maria';
            proxy.items.push('b');
            tick(() => {
                expect(element.children[1].textContent).toEqual('Maria');
                expect(element.children[2].textContent).toEqual('2');

                scope.destroy();
                proxy.name = 'Should not render';
                tick(() => {
                    expect(element.children[0].textContent).toEqual('Ana');
                    document.body.removeChild(element);
                    done();
                });
            });
        });
    });

    it('Should coalesce multiple synchronous changes into a single reload', (done) => {
        const element: any = document.createElement('div');
        element.innerHTML = '<p>[[value]]</p>';
        document.body.appendChild(element);
        const scope = new Scope(element);
        const proxy: any = scope.getScopeProxy();
        let reloadCalls = 0;
        const originalReload = scope.mapDom.reload.bind(scope.mapDom);
        scope.mapDom.reload = () => { reloadCalls++; originalReload(); };

        proxy.value = 1;
        proxy.value = 2;
        proxy.value = 3;

        tick(() => {
            expect(reloadCalls).toEqual(1);
            expect(element.textContent).toEqual('3');
            document.body.removeChild(element);
            done();
        });
    });
});

describe('Component reactivity and bindings', () => {
    let counter = 0;

    function buildComponent(template: string, controller: any, bindings?: string[]) {
        counter++;
        const name = 'reactive-comp-' + counter;
        const hash = 'reactiveHash' + counter;
        capivara.component(name, {
            template: template,
            controller: controller,
            bindings: bindings || []
        } as any);
        const element: any = document.createElement(name);
        element.setAttribute('#' + hash, '');
        document.body.appendChild(element);
        const instance = capivara.componentBuilder(hash);
        return { element: element, instance: instance };
    }

    it('Should update nested interpolation, repeats and arrays after controller (click) changes', (done) => {
        const built = buildComponent(
            '<p id="nome">[[ $ctrl.pessoa.nome ]]</p>' +
            '<p id="len">[[ $ctrl.items.length ]]</p>' +
            '<ul><li cp-repeat="item in $ctrl.items">[[item]]</li></ul>' +
            '<button id="inc" cp-click="$ctrl.inc()">inc</button>',
            function () {
                const $ctrl: any = this;
                $ctrl.pessoa = { nome: 'Ana' };
                $ctrl.items = ['a', 'b'];
                $ctrl.inc = function () {
                    $ctrl.pessoa.nome = 'Bia';
                    $ctrl.items.push('c');
                };
            });

        built.instance.build();
        tick(() => {
            expect(built.element.querySelector('#nome').textContent).toEqual('Ana');
            expect(built.element.querySelectorAll('li').length).toEqual(2);

            built.element.querySelector('#inc').click();
            tick(() => {
                expect(built.element.querySelector('#nome').textContent).toEqual('Bia');
                expect(built.element.querySelector('#len').textContent).toEqual('3');
                expect(built.element.querySelectorAll('li').length).toEqual(3);

                built.instance.componentScope.$ctrl.items.pop();
                tick(() => {
                    expect(built.element.querySelector('#len').textContent).toEqual('2');
                    expect(built.element.querySelectorAll('li').length).toEqual(2);
                    built.instance.destroy();
                    document.body.removeChild(built.element);
                    done();
                });
            });
        });
    });

    it('Should sync bindings context -> component and component -> context, and stop after destroy', (done) => {
        const built = buildComponent(
            '<p id="bound">[[ $ctrl.$bindings.title ]]</p>',
            function () { },
            ['title']);
        const parentContext: any = { title: 'Hello' };
        built.instance.context(parentContext).bindings({ title: 'title' }).build();

        tick(() => {
            expect(built.element.querySelector('#bound').textContent).toEqual('Hello');

            parentContext.title = 'FromParent';
            tick(() => {
                expect(built.element.querySelector('#bound').textContent).toEqual('FromParent');

                built.instance.componentScope.$ctrl.$bindings.title = 'FromChild';
                tick(() => {
                    expect(parentContext.title).toEqual('FromChild');
                    expect(built.element.querySelector('#bound').textContent).toEqual('FromChild');

                    built.instance.destroy();
                    built.instance.componentScope.$ctrl.$bindings.title = 'Ignored';
                    tick(() => {
                        expect(parentContext.title).toEqual('FromChild');
                        expect(built.element.querySelector('#bound').textContent).toEqual('FromChild');
                        document.body.removeChild(built.element);
                        done();
                    });
                });
            });
        });
    });

    it('Should update the model and interpolation when an input changes a nested property', (done) => {
        const built = buildComponent(
            '<p id="modelText">[[ $ctrl.pessoa.nome ]]</p><input id="modelInput" cp-model="$ctrl.pessoa.nome"/>',
            function () {
                const $ctrl: any = this;
                $ctrl.pessoa = { nome: 'Ana' };
            });

        built.instance.build();
        tick(() => {
            const input: any = built.element.querySelector('#modelInput');
            expect(input.value).toEqual('Ana');
            input.value = 'Carlos';
            dispatchInput(input);
            tick(() => {
                expect(built.instance.componentScope.$ctrl.pessoa.nome).toEqual('Carlos');
                expect(built.element.querySelector('#modelText').textContent).toEqual('Carlos');
                built.instance.destroy();
                document.body.removeChild(built.element);
                done();
            });
        });
    });
});
