import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { estimateDataUrlBytes, fitWithin } from "../src/lib/image";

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

describe("estimateDataUrlBytes", () => {
  it("无逗号时返回 0", () => {
    assert.equal(estimateDataUrlBytes("not-a-data-url"), 0);
  });

  it("空负载返回 0", () => {
    assert.equal(estimateDataUrlBytes("data:image/jpeg;base64,"), 0);
  });

  it("无填充时按 3/4 换算", () => {
    assert.equal(estimateDataUrlBytes("data:image/png;base64,AAAA"), 3);
  });

  it("单等号填充扣 1 字节", () => {
    assert.equal(estimateDataUrlBytes("data:image/png;base64,AAA="), 2);
  });

  it("双等号填充扣 2 字节", () => {
    assert.equal(estimateDataUrlBytes("data:image/png;base64,AA=="), 1);
  });

  it("对 4MB 边界给出准确判断", () => {
    const max = 4 * 1024 * 1024;
    const base64Len = Math.ceil(((max + 1) * 4) / 3);
    assert.ok(estimateDataUrlBytes("data:image/jpeg;base64," + "A".repeat(base64Len)) > max);
  });
});
