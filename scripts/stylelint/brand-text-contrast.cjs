const stylelint = require('stylelint');

/**
 * A brand (platform/Träger) colour is a fill colour. Drawn as text, an icon or a stroke it can be
 * unreadable: yellow #f9a825 on paper is 1.9:1, and the light-scheme brand red on the dark card is
 * 1.8:1. The theme engine (src/utils/theme/orisoScheme.ts) derives a legible ink for that,
 * --oriso-primary-text (and -hover), >= 4.5:1 on the surfaces of every scheme and contrast level.
 * It equals the brand colour wherever that already reads (#a5000a in light), so using it changes
 * nothing there. Ported from ORISO-Frontend#2618 (scripts/stylelint/brand-text-contrast.cjs).
 */
const ruleName = 'oriso/brand-text-contrast';
const messages = stylelint.utils.ruleMessages(ruleName, {
    rejected: (token) =>
        `"${token}" is a brand fill colour and may be unreadable as text, icon or stroke. ` +
        'Use var(--oriso-primary-text); keep the fill token for backgrounds.',
});

const INK_PROPERTIES =
    /^(?:color|fill|stroke|caret-color|-webkit-text-fill-color|text-decoration-color|outline-color)$/i;
// The brand fill tokens; their -fixed/-text/-hover siblings are not matched. --admin-control-selected
// is the fill of a selected checkbox/switch; --oriso-app-accent(-dark) is the raw brand seed.
const FILL_TOKEN =
    /^--(?:m3-primary|m3-primary-container|primary|oriso-app-accent|oriso-app-accent-dark|oriso-app-action|admin-control-selected)$/;

/** Custom properties a value actually uses: var() not nested as another var()'s fallback. */
const usedVars = (value) => {
    const names = [];
    let depth = 0;
    for (let i = 0; i < value.length; i += 1) {
        if (value.startsWith('var(', i)) {
            if (depth === 0) {
                const name = /^var\(\s*(--[\w-]+)/.exec(value.slice(i));
                if (name) names.push(name[1]);
            }
            depth += 1;
            i += 3;
        } else if (value[i] === '(' && depth > 0) {
            depth += 1;
        } else if (value[i] === ')' && depth > 0) {
            depth -= 1;
        }
    }
    return names;
};

const isVariable = (node) =>
    (node.type === 'decl' && node.prop.startsWith('$')) || (node.type === 'atrule' && node.variable);
const variableName = (node) => (node.type === 'decl' ? node.prop : `@${node.name}`);

/**
 * The `$name` (SCSS) or `@name` (LESS, an at-rule with `variable: true` in postcss-less) definition that
 * `node` sees: the nearest enclosing scope wins, so a local assignment shadows the outer one only inside
 * its block. SCSS reads the latest definition BEFORE the use; LESS is lazy and reads the last one in scope.
 */
const lookup = (name, node) => {
    let child = node;
    let scope = node.parent;
    while (scope) {
        const nodes = scope.nodes || [];
        const at = nodes.indexOf(child);
        let found;
        nodes.forEach((candidate, index) => {
            if (!isVariable(candidate) || variableName(candidate) !== name) return;
            if (name.startsWith('$') && index > at) return;
            found = candidate;
        });
        if (found) return found;
        child = scope;
        scope = scope.parent;
    }
    return undefined;
};

/**
 * `value` with every preprocessor variable replaced by what it resolves to at `node`'s scope and position,
 * following alias chains (`$alias: $brand`); unknown and cyclic variables stay as written. SCSS evaluates an
 * alias where it is defined; LESS is lazy, so the names inside a LESS alias resolve at the use site, where a
 * local `@brand` shadows the outer one.
 */
const resolveAt = (value, node, seen = new Set()) =>
    value.replace(/[$@][\w-]+/g, (name) => {
        if (seen.has(name)) return name;
        const definition = lookup(name, node);
        if (!definition) return name;
        const scope = name.startsWith('@') ? node : definition;
        return resolveAt(definition.value, scope, new Set([...seen, name]));
    });

const rule =
    (enabled, options = {}) =>
    (root, result) => {
        if (!enabled) return;
        const file = (root.source && root.source.input.file) || '';
        if ((options.ignoreFiles || []).some((part) => file.includes(part))) return;
        root.walkDecls((decl) => {
            if (!INK_PROPERTIES.test(decl.prop)) return;
            const token = usedVars(resolveAt(decl.value, decl)).find((name) => FILL_TOKEN.test(name));
            if (!token) return;
            stylelint.utils.report({ ruleName, result, node: decl, message: messages.rejected(token) });
        });
    };

rule.ruleName = ruleName;
rule.messages = messages;
module.exports = stylelint.createPlugin(ruleName, rule);
module.exports.usedVars = usedVars;
module.exports.resolveAt = resolveAt;
