interface Token {
    type: string;
    value: any;
    text: string;
}

const OPERATORS = [
    '===', '!==',
    '==', '!=', '<=', '>=', '&&', '||', '**',
    '+', '-', '*', '/', '%', '<', '>', '!', '~', '?', ':', '.', ',', '(', ')', '[', ']', '{', '}'
];

function tokenize(input: string): Token[] {
    const tokens: Token[] = [];
    let i = 0;
    while (i < input.length) {
        const ch = input.charAt(i);
        if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
            i++;
            continue;
        }
        if (ch === '\'' || ch === '"') {
            const quote = ch;
            let value = '';
            i++;
            let closed = false;
            while (i < input.length) {
                const c = input.charAt(i);
                if (c === '\\') {
                    const next = input.charAt(i + 1);
                    if (next === 'n') value += '\n';
                    else if (next === 't') value += '\t';
                    else if (next === 'r') value += '\r';
                    else if (next === '0') value += '\0';
                    else value += next;
                    i += 2;
                    continue;
                }
                if (c === quote) {
                    closed = true;
                    i++;
                    break;
                }
                value += c;
                i++;
            }
            if (!closed) throw new SyntaxError('Unterminated string in expression: ' + input);
            tokens.push({ type: 'string', value: value, text: value });
            continue;
        }
        if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(input.charAt(i + 1)))) {
            const match = input.substring(i).match(/^(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/);
            tokens.push({ type: 'number', value: parseFloat(match[0]), text: match[0] });
            i += match[0].length;
            continue;
        }
        if (/[A-Za-z_$]/.test(ch)) {
            const match = input.substring(i).match(/^[A-Za-z_$][A-Za-z0-9_$]*/);
            tokens.push({ type: 'identifier', value: match[0], text: match[0] });
            i += match[0].length;
            continue;
        }
        let matched = null;
        for (let o = 0; o < OPERATORS.length; o++) {
            const op = OPERATORS[o];
            if (input.substring(i, i + op.length) === op) {
                matched = op;
                break;
            }
        }
        if (!matched) throw new SyntaxError('Unexpected character "' + ch + '" in expression: ' + input);
        tokens.push({ type: 'punct', value: matched, text: matched });
        i += matched.length;
    }
    tokens.push({ type: 'eof', value: null, text: '' });
    return tokens;
}

class Parser {
    private tokens: Token[];
    private pos = 0;
    private source: string;

    constructor(source: string) {
        this.source = source;
        this.tokens = tokenize(source);
    }

    parse(): any {
        const node = this.parseConditional();
        if (this.peek().type !== 'eof') {
            throw new SyntaxError('Unexpected token "' + this.peek().text + '" in expression: ' + this.source);
        }
        return node;
    }

    private peek(): Token {
        return this.tokens[this.pos];
    }

    private next(): Token {
        return this.tokens[this.pos++];
    }

    private expect(value: string): Token {
        const token = this.next();
        if (token.type !== 'punct' || token.value !== value) {
            throw new SyntaxError('Expected "' + value + '" but found "' + token.text + '" in expression: ' + this.source);
        }
        return token;
    }

    private is(value: string): boolean {
        const token = this.peek();
        return token.type === 'punct' && token.value === value;
    }

    private parseConditional(): any {
        const test = this.parseOr();
        if (this.is('?')) {
            this.next();
            const consequent = this.parseConditional();
            this.expect(':');
            const alternate = this.parseConditional();
            return { type: 'conditional', test: test, consequent: consequent, alternate: alternate };
        }
        return test;
    }

    private parseBinaryLevel(parseNext: () => any, operators: string[]): any {
        let left = parseNext.call(this);
        while (this.peek().type === 'punct' && operators.indexOf(this.peek().value) !== -1) {
            const operator = this.next().value;
            const right = parseNext.call(this);
            left = { type: (operator === '&&' || operator === '||') ? 'logical' : 'binary', operator: operator, left: left, right: right };
        }
        return left;
    }

    private parseOr(): any {
        return this.parseBinaryLevel(this.parseAnd, ['||']);
    }

    private parseAnd(): any {
        return this.parseBinaryLevel(this.parseEquality, ['&&']);
    }

    private parseEquality(): any {
        return this.parseBinaryLevel(this.parseRelational, ['==', '!=', '===', '!==']);
    }

    private parseRelational(): any {
        return this.parseBinaryLevel(this.parseAdditive, ['<', '<=', '>', '>=']);
    }

    private parseAdditive(): any {
        return this.parseBinaryLevel(this.parseMultiplicative, ['+', '-']);
    }

    private parseMultiplicative(): any {
        return this.parseBinaryLevel(this.parseExponential, ['*', '/', '%']);
    }

    private parseExponential(): any {
        const left = this.parseUnary();
        if (this.is('**')) {
            this.next();
            const right = this.parseExponential();
            return { type: 'binary', operator: '**', left: left, right: right };
        }
        return left;
    }

    private parseUnary(): any {
        const token = this.peek();
        if (token.type === 'punct' && (token.value === '!' || token.value === '-' || token.value === '+' || token.value === '~')) {
            this.next();
            return { type: 'unary', operator: token.value, argument: this.parseUnary() };
        }
        return this.parsePostfix();
    }

    private parsePostfix(): any {
        let node = this.parsePrimary();
        while (true) {
            if (this.is('.')) {
                this.next();
                const prop = this.next();
                if (prop.type !== 'identifier' && prop.type !== 'number') {
                    throw new SyntaxError('Expected property name after "." in expression: ' + this.source);
                }
                node = { type: 'member', object: node, property: prop.value, computed: false };
            } else if (this.is('[')) {
                this.next();
                const index = this.parseConditional();
                this.expect(']');
                node = { type: 'member', object: node, property: index, computed: true };
            } else if (this.is('(')) {
                this.next();
                const args: any[] = [];
                if (!this.is(')')) {
                    args.push(this.parseConditional());
                    while (this.is(',')) {
                        this.next();
                        args.push(this.parseConditional());
                    }
                }
                this.expect(')');
                node = { type: 'call', callee: node, args: args };
            } else {
                break;
            }
        }
        return node;
    }

    private parsePrimary(): any {
        const token = this.next();
        if (token.type === 'number' || token.type === 'string') {
            return { type: 'literal', value: token.value };
        }
        if (token.type === 'identifier') {
            if (token.value === 'true') return { type: 'literal', value: true };
            if (token.value === 'false') return { type: 'literal', value: false };
            if (token.value === 'null') return { type: 'literal', value: null };
            if (token.value === 'undefined') return { type: 'literal', value: undefined };
            if (token.value === 'NaN') return { type: 'literal', value: NaN };
            if (token.value === 'Infinity') return { type: 'literal', value: Infinity };
            return { type: 'identifier', name: token.value };
        }
        if (token.value === '(') {
            const node = this.parseConditional();
            this.expect(')');
            return node;
        }
        if (token.value === '[') {
            const elements: any[] = [];
            if (!this.is(']')) {
                elements.push(this.parseConditional());
                while (this.is(',')) {
                    this.next();
                    elements.push(this.parseConditional());
                }
            }
            this.expect(']');
            return { type: 'array', elements: elements };
        }
        if (token.value === '{') {
            const properties: any[] = [];
            if (!this.is('}')) {
                while (true) {
                    const keyToken = this.next();
                    if (keyToken.type !== 'identifier' && keyToken.type !== 'string' && keyToken.type !== 'number') {
                        throw new SyntaxError('Invalid object key in expression: ' + this.source);
                    }
                    this.expect(':');
                    properties.push({ key: keyToken.value, value: this.parseConditional() });
                    if (!this.is(',')) break;
                    this.next();
                }
            }
            this.expect('}');
            return { type: 'object', properties: properties };
        }
        throw new SyntaxError('Unexpected token "' + token.text + '" in expression: ' + this.source);
    }
}

function evaluateNode(node: any, context: any): any {
    switch (node.type) {
        case 'literal':
            return node.value;
        case 'array':
            return node.elements.map(element => evaluateNode(element, context));
        case 'object': {
            const result = {};
            node.properties.forEach(prop => { result[prop.key] = evaluateNode(prop.value, context); });
            return result;
        }
        case 'identifier':
            if (node.name === 'this') return context;
            return context != null ? context[node.name] : undefined;
        case 'member': {
            const object = evaluateNode(node.object, context);
            if (object == null) return undefined;
            const key = node.computed ? evaluateNode(node.property, context) : node.property;
            return object[key];
        }
        case 'call': {
            const args = node.args.map(arg => evaluateNode(arg, context));
            let fn: any;
            let receiver: any;
            if (node.callee.type === 'member') {
                receiver = evaluateNode(node.callee.object, context);
                if (receiver == null) return undefined;
                const key = node.callee.computed ? evaluateNode(node.callee.property, context) : node.callee.property;
                fn = receiver[key];
            } else {
                receiver = context;
                fn = evaluateNode(node.callee, context);
            }
            if (typeof fn !== 'function') {
                throw new TypeError('Expression attempted to call a non-function value');
            }
            return fn.apply(receiver, args);
        }
        case 'unary': {
            const value = evaluateNode(node.argument, context);
            switch (node.operator) {
                case '!': return !value;
                case '-': return -value;
                case '+': return +value;
                case '~': return ~value;
            }
            return undefined;
        }
        case 'logical': {
            const left = evaluateNode(node.left, context);
            if (node.operator === '&&') return left ? evaluateNode(node.right, context) : left;
            return left ? left : evaluateNode(node.right, context);
        }
        case 'conditional':
            return evaluateNode(node.test, context) ? evaluateNode(node.consequent, context) : evaluateNode(node.alternate, context);
        case 'binary': {
            const left = evaluateNode(node.left, context);
            const right = evaluateNode(node.right, context);
            switch (node.operator) {
                case '+': return left + right;
                case '-': return left - right;
                case '*': return left * right;
                case '/': return left / right;
                case '%': return left % right;
                case '**': return Math.pow(left, right);
                case '==': return left == right;
                case '!=': return left != right;
                case '===': return left === right;
                case '!==': return left !== right;
                case '<': return left < right;
                case '<=': return left <= right;
                case '>': return left > right;
                case '>=': return left >= right;
            }
            return undefined;
        }
    }
    return undefined;
}

export function evaluateExpression(source: any, context: any): any {
    if (source === null || source === undefined) return undefined;
    let text = String(source).trim();
    if (text.charAt(text.length - 1) === ';') text = text.substring(0, text.length - 1).trim();
    if (!text) return undefined;
    const ast = new Parser(text).parse();
    return evaluateNode(ast, context);
}
