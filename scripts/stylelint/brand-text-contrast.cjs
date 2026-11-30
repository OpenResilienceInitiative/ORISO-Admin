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

/** Top-level `$name: value` (SCSS) and `@name: value` (LESS) declarations, so `color: $ink` resolves. */
const preprocessorVariables = (root) => {
    const map = new Map();
    root.walkDecls((decl) => {
        if (decl.prop.startsWith('$')) map.set(decl.prop, decl.value);
    });
    // postcss-less parses `@name: value;` as an at-rule with `variable: true`.
    root.walkAtRules((rule) => {
        if (rule.variable) map.set(`@${rule.name}`, rule.value);
    });
    return map;
};

const resolve = (value, vars) => value.replace(/[$@][\w-]+/g, (name) => (vars.has(name) ? vars.get(name) : name));

const rule =
    (enabled, options = {}) =>
    (root, result) => {
        if (!enabled) return;
        const file = (root.source && root.source.input.file) || '';
        if ((options.ignoreFiles || []).some((part) => file.includes(part))) return;
        const vars = preprocessorVariables(root);
        root.walkDecls((decl) => {
            if (!INK_PROPERTIES.test(decl.prop)) return;
            const token = usedVars(resolve(decl.value, vars)).find((name) => FILL_TOKEN.test(name));
            if (!token) return;
            stylelint.utils.report({ ruleName, result, node: decl, message: messages.rejected(token) });
        });
    };

rule.ruleName = ruleName;
rule.messages = messages;
module.exports = stylelint.createPlugin(ruleName, rule);
module.exports.usedVars = usedVars;
module.exports.preprocessorVariables = preprocessorVariables;
module.exports.resolve = resolve;
