<p align="center">
    <img  src="https://www.gumga.com.br/blog/wp-content/uploads/2018/01/Ativo-1@4x.png"  alt="CapivaraJS"  width="200px"/>
</p>

<p align="center">
    <a href="https://travis-ci.org/CapivaraJS/capivarajs"><img src="https://travis-ci.org/CapivaraJS/capivarajs.svg" alt="Travis"></a>
    <a href="https://www.npmjs.com/package/capivarajs"><img src="https://img.shields.io/npm/dm/capivarajs.svg" alt="Downloads"></a>
    <a href="https://www.npmjs.com/package/capivarajs"><img src="https://img.shields.io/npm/v/capivarajs.svg" alt="Version"></a> 
    <a href="https://www.npmjs.com/package/capivarajs"><img src="https://img.shields.io/npm/l/capivarajs.svg" alt="License"></a>
</p>
<p align="center">
    <a href="https://sonarcloud.io/dashboard?id=capivarajs"><img src="https://sonarcloud.io/api/project_badges/measure?project=capivarajs&metric=sqale_rating"></a>
    <a href="https://sonarcloud.io/dashboard?id=capivarajs"><img src="https://sonarcloud.io/api/project_badges/measure?project=capivarajs&metric=coverage"></a>
    <a href="https://sonarcloud.io/dashboard?id=capivarajs"><img src="https://sonarcloud.io/api/project_badges/measure?project=capivarajs&metric=code_smells"></a>
    <a href="https://sonarcloud.io/dashboard?id=capivarajs"><img src="https://sonarcloud.io/api/project_badges/measure?project=capivarajs&metric=bugs"></a>
</p>


Atualmente existem vários frameworks que possibilitam a criação de componentes, entretanto tais componentes acabam ficando isolados em determinada tecnologia, fazendo com que uma possível migração seja mais complexa. 

Criamos um framework híbrido e suas diretivas são totalmente personalizáveis, tornando assim os componentes independentes da tecnologia utilizada.

CapivaraJS é compatível com todos frameworks. Experimente!

## Reatividade

A reatividade usa **`Proxy`** (recurso nativo dos navegadores atuais),
substituindo o antigo `Object.observe`/polyfill e o `melanke-watchjs`,
que foram removidos das dependências. Escopos, a instância do controlador
(`$ctrl`), objetos aninhados planos e arrays são envolvidos por proxies
profundos (lazy, via `WeakMap`): alterar uma propriedade, um objeto
aninhado ou um array (`push`, `pop`, `splice`, atribuição por índice ou
por `length`, etc.) agenda um reload das diretivas/interpolações do
escopo. Alterações síncronas repetidas são agrupadas em uma única
atualização (agendada em microtarefa, como era a entrega assíncrona do
`Object.observe`), e atribuições com o mesmo valor não disparam reload.

Os observadores são encerrados na destruição do componente
(`destroy()`/`$destroy()`): depois disso, mutações no controlador, no
escopo ou nos bindings não atualizam mais a interface nem o contexto.

Controladores no estilo função (`function (scope) { const $ctrl = this; ... }`)
são instanciados já com o proxy como `this`, portanto mutações feitas
pelo `$ctrl` capturado são reativas. Para controladores escritos como
classes ES6, apenas as propriedades já existentes na instância ao final
da construção são convertidas em acessores reativos; propriedades
criadas depois não são detectadas (limitação documentada). Objetos
aninhados que não são planos/arrays (ex.: instâncias de classes, `Date`)
não são envolvidos recursivamente.

> **Compatibilidade:** `Proxy` exige navegadores modernos (Chrome,
> Firefox, Safari e Edge atuais). Internet Explorer e PhantomJS **não**
> são suportados — por isso os testes Karma agora rodam em
> Chrome headless (`npm run test-once`; se o Chrome não estiver no
> `PATH`, aponte `CHROME_BIN` para o executável dele). Mutações precisam ocorrer através das referências
> reativas expostas pelo CapivaraJS (escopo, `$ctrl` ou objetos obtidos
> a partir deles), pois um `Proxy` não intercepta escritas feitas por
> uma referência crua ("raw") a um objeto. Para bindings, um objeto de
> contexto simples continua sendo observado pelo framework apenas no
> primeiro segmento do caminho ligado (comportamento histórico); prefira
> passar como contexto o escopo/`$ctrl` de um componente pai.

## Expressões

As expressões de template (`[[ ... ]]`, `cp-if`, `cp-else-if`, `cp-show`,
`cp-model`, `cp-style`, `cp-class` e argumentos de `cp-click`/`cp-init`)
são avaliadas por um parser próprio (`src/expression.ts`), sem avaliação
dinâmica de código (`eval`/`Function` foram removidos; o método
`Common.evalInContext` mantém o nome apenas por compatibilidade).

Sintaxe suportada:

- caminhos e interpolação: `nome`, `$ctrl.pessoa.nome`, `item.nome`
- índices: `items[0]`, `items[i]`
- literais: números, strings (`'x'`/`"x"`), `true`, `false`, `null`, `undefined`
- operadores unários: `!`, `-`, `+`, `~`
- operadores binários (com precedência usual): `* / %`, `+ -`, `< <= > >=`,
  `== != === !==`, `&&`, `||` (com curto-circuito) e `**`
- ternário: `cond ? 'a' : 'b'`, parênteses e chamadas de método
  (`$ctrl.metodo(arg)` preserva o receptor `this`)
- literais de array/object simples quando aparecem como valor de expressão

Não são suportados: atribuições dentro da expressão, `new`, incrementos
(`++`/`--`), vírgula como operador, template literals e acesso a
variáveis globais que não existam no escopo (identificadores ausentes ou
caminhos através de `null`/`undefined` avaliam para `undefined`).

[Ir para documentação](https://capivarajs.github.io/)

[Seja um contribuidor][contributing]

[contributing]: https://github.com/CapivaraJS/capivarajs/blob/master/CONTRIBUTING.md
