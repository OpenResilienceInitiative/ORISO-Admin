const stylelint = require('stylelint');
const { usedVars, resolveAt } = require('./brand-text-contrast.cjs');

/**
 * Text, icon and stroke colours follow the scheme (ORISO-Admin#1685). A literal ink (#2c3a4b, white,
 * rgb(0 0 0 / 60%)) or a retired fixed-ink token (--black-87, --black-60, the navy --info-color) is
 * drawn the same in light, dark and high contrast, and vanished on the dark card (1.05–1.67:1).
 * Neutral ink is --m3-on-surface / --m3-on-surface-variant, brand ink --oriso-primary-text, ink on a
 * fill is that fill's own on-role (--m3-on-primary, ...). A literal inside a var() fallback is fine:
 * the token wins at runtime.
 *
 * Exceptions (a surface that is fixed on purpose, e.g. the always-black tooltip of #1299) take a
 * `stylelint-disable-next-line oriso/scheme-ink -- <reason>` comment; the reason is required.
 */
const ruleName = 'oriso/scheme-ink';
const messages = stylelint.utils.ruleMessages(ruleName, {
    literal: (value) =>
        `"${value}" is a fixed colour and ignores the scheme. Use a role: --m3-on-surface(-variant), ` +
        '--oriso-primary-text, or the on-role of the fill underneath.',
    retired: (token) =>
        `"${token}" is a retired fixed ink (black or navy in every scheme). Use --m3-on-surface / ` +
        '--m3-on-surface-variant (neutral) or --oriso-primary-text (brand).',
});

const INK_PROPERTIES = /^(?:color|fill|stroke|caret-color|-webkit-text-fill-color|text-decoration-color)$/i;
const RETIRED_TOKEN = /^--(?:black-87|black-90|black-60|text-color|info-color)$/;
// Every fixed CSS named colour (CSS Color 4). The non-fixed keywords (currentColor, transparent, inherit,
// none, ...) are not in the list and stay accepted.
const NAMED_COLOURS = new Set([
    'aliceblue',
    'antiquewhite',
    'aqua',
    'aquamarine',
    'azure',
    'beige',
    'bisque',
    'black',
    'blanchedalmond',
    'blue',
    'blueviolet',
    'brown',
    'burlywood',
    'cadetblue',
    'chartreuse',
    'chocolate',
    'coral',
    'cornflowerblue',
    'cornsilk',
    'crimson',
    'cyan',
    'darkblue',
    'darkcyan',
    'darkgoldenrod',
    'darkgray',
    'darkgreen',
    'darkgrey',
    'darkkhaki',
    'darkmagenta',
    'darkolivegreen',
    'darkorange',
    'darkorchid',
    'darkred',
    'darksalmon',
    'darkseagreen',
    'darkslateblue',
    'darkslategray',
    'darkslategrey',
    'darkturquoise',
    'darkviolet',
    'deeppink',
    'deepskyblue',
    'dimgray',
    'dimgrey',
    'dodgerblue',
    'firebrick',
    'floralwhite',
    'forestgreen',
    'fuchsia',
    'gainsboro',
    'ghostwhite',
    'gold',
    'goldenrod',
    'gray',
    'green',
    'greenyellow',
    'grey',
    'honeydew',
    'hotpink',
    'indianred',
    'indigo',
    'ivory',
    'khaki',
    'lavender',
    'lavenderblush',
    'lawngreen',
    'lemonchiffon',
    'lightblue',
    'lightcoral',
    'lightcyan',
    'lightgoldenrodyellow',
    'lightgray',
    'lightgreen',
    'lightgrey',
    'lightpink',
    'lightsalmon',
    'lightseagreen',
    'lightskyblue',
    'lightslategray',
    'lightslategrey',
    'lightsteelblue',
    'lightyellow',
    'lime',
    'limegreen',
    'linen',
    'magenta',
    'maroon',
    'mediumaquamarine',
    'mediumblue',
    'mediumorchid',
    'mediumpurple',
    'mediumseagreen',
    'mediumslateblue',
    'mediumspringgreen',
    'mediumturquoise',
    'mediumvioletred',
    'midnightblue',
    'mintcream',
    'mistyrose',
    'moccasin',
    'navajowhite',
    'navy',
    'oldlace',
    'olive',
    'olivedrab',
    'orange',
    'orangered',
    'orchid',
    'palegoldenrod',
    'palegreen',
    'paleturquoise',
    'palevioletred',
    'papayawhip',
    'peachpuff',
    'peru',
    'pink',
    'plum',
    'powderblue',
    'purple',
    'rebeccapurple',
    'red',
    'rosybrown',
    'royalblue',
    'saddlebrown',
    'salmon',
    'sandybrown',
    'seagreen',
    'seashell',
    'sienna',
    'silver',
    'skyblue',
    'slateblue',
    'slategray',
    'slategrey',
    'snow',
    'springgreen',
    'steelblue',
    'tan',
    'teal',
    'thistle',
    'tomato',
    'turquoise',
    'violet',
    'wheat',
    'white',
    'whitesmoke',
    'yellow',
    'yellowgreen',
]);
const NAMED = new RegExp(`(?:^|[\\s,(])(${[...NAMED_COLOURS].join('|')})(?=$|[\\s,)])`, 'i');
const LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(/i;

/** The value with every var(...) removed, so a literal fallback inside a var() is not counted. */
const withoutVars = (value) => {
    let out = '';
    let depth = 0;
    for (let i = 0; i < value.length; i += 1) {
        if (value.startsWith('var(', i)) {
            depth += 1;
            i += 3;
        } else if (depth > 0 && value[i] === '(') {
            depth += 1;
        } else if (depth > 0 && value[i] === ')') {
            depth -= 1;
        } else if (depth === 0) {
            out += value[i];
        }
    }
    return out;
};

const rule =
    (enabled, options = {}) =>
    (root, result) => {
        if (!enabled) return;
        const file = (root.source && root.source.input.file) || '';
        const only = options.files ? new RegExp(options.files) : null;
        if (only && !only.test(file)) return;
        if ((options.ignoreFiles || []).some((part) => file.includes(part))) return;
        root.walkDecls((decl) => {
            if (!INK_PROPERTIES.test(decl.prop)) return;
            const value = resolveAt(decl.value, decl);
            const retired = usedVars(value).find((name) => RETIRED_TOKEN.test(name));
            if (retired) {
                stylelint.utils.report({ ruleName, result, node: decl, message: messages.retired(retired) });
                return;
            }
            const bare = withoutVars(value);
            const literal = LITERAL.exec(bare) || NAMED.exec(bare);
            if (literal) {
                stylelint.utils.report({ ruleName, result, node: decl, message: messages.literal(decl.value) });
            }
        });
    };

rule.ruleName = ruleName;
rule.messages = messages;
module.exports = stylelint.createPlugin(ruleName, rule);
module.exports.withoutVars = withoutVars;
