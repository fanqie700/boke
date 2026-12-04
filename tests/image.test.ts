import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fitWithin } from "../src/lib/image";

describe("fitWithin", () => {
  it("小于上限时原样返回", () => {
    assert.deepEqual(fitWithin(800, 600, 1568), { width: 800, height: 600 });
  });

  it("恰好等于上限时原样返回", () => {
    assert.deepEqual(fitWithin(1568, 1568, 1568), { width: 1568, height: 1568 });
  });

  it("横图按宽度等比缩放", () => {
    assert.deepEqual(fitWithin(3136, 1568, 1568), { width: 1568, height: 784 });
  });

  it("竖图按高度等比缩放", () => {
    assert.deepEqual(fitWithin(1568, 3136, 1568), { width: 784, height: 1568 });
  });

  it("正方形超限按边缩放", () => {
    assert.deepEqual(fitWithin(2000, 2000, 1000), { width: 1000, height: 1000 });
  });

  it("缩放结果取整不会超过上限", () => {
    const out = fitWithin(1001, 3000, 1000);
    assert.equal(out.height, 1000);
    assert.equal(out.width, Math.round(1001 * (1000 / 3000)));
  });

  it("极小图不放大", () => {
    assert.deepEqual(fitWithin(10, 20, 1568), { width: 10, height: 20 });
  });
});
