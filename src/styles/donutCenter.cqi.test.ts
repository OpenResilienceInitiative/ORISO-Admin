// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vite-plus/test';

/**
 * The donut centre sizes its text in container units (#1742). cqi is measured on the content box,
 * and antd's reset makes every box border-box, so 1cqi is 1 % of the width minus the side padding.
 * The values must give the same pixels as before the change: 27/31 px and 10/12 px.
 */
const less = fs.readFileSync(path.join(process.cwd(), 'src/styles/components/statistic.less'), 'utf8');
const block = less.slice(less.indexOf('.statisticDashboard__donutCenter {'));
const px = (name: string) => Number(new RegExp(`${name}:\\s*(\\d+)px`).exec(block)![1]);
const cqiValues = [...block.matchAll(/(font-size|line-height):\s*([\d.]+)cqi/g)]
    .slice(0, 4)
    .map((match) => Number(match[2]));

describe('donut centre container units (ORISO-Admin#1742)', () => {
    it('resolves to the previous pixel sizes on the 72px content box', () => {
        const sidePadding = Number(/padding:\s*\d+px\s+(\d+)px/.exec(block)![1]);
        const contentWidth = px('width') - 2 * sidePadding;
        expect(contentWidth).toBe(72);
        const resolved = cqiValues.map((cqi) => Math.round((cqi / 100) * contentWidth));
        expect(resolved).toEqual([27, 31, 10, 12]);
    });
});
