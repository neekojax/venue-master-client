import assert from "node:assert/strict";
import test from "node:test";
import { dailyTransferPage, transferPage, venueCell } from "../src/pages/mining/components/transfer-rows.ts";

const account = (id, name, transfers = []) => ({
  pool_type: "ND1",
  pool_category: "主矿池",
  venue_id: 1,
  operation_mode: 2,
  pool_id: id,
  pool_name: name,
  transfers,
});
const transfer = (source_pool_id, target_pool_id) => ({ source_pool_id, target_pool_id });
const a = transfer(32, 8);
const b = transfer(34, 15);
const source = account(32, "KJDND032", [a]);
const target = account(8, "AMND08", [a]);
const ordinary = account(12, "AMND12");
const layout = (rows, ...args) =>
  transferPage(rows, ...args).rows.map((row) => [row.pool_name, venueCell(row).rowSpan]);

test("同场地多组转入按来源在上、接收在下排列，普通账户逐行显示", () => {
  const rows = [
    target,
    ordinary,
    account(13, "AMND13"),
    account(15, "AMND15", [b]),
    source,
    account(34, "KJDND034", [b]),
  ];
  assert.deepEqual(layout(rows, 1, 10), [
    ["KJDND032", 2],
    ["AMND08", 0],
    ["AMND12", 1],
    ["AMND13", 1],
    ["KJDND034", 2],
    ["AMND15", 0],
  ]);
  assert.deepEqual(
    layout(rows, 1, 10, true).map(([name]) => name),
    ["AMND12", "AMND13", "KJDND032", "AMND08", "KJDND034", "AMND15"],
  );
  assert.equal(rows[0], target);
  assert.equal("venueRowSpan" in source, false);
});

test("前页只剩一行时整组后移，调整每页条数及筛选后页码不越界", () => {
  const rows = [...Array.from({ length: 9 }, (_, i) => account(100 + i, "A" + i)), target, source, ordinary];
  const first = transferPage(rows, 1, 10);
  assert.equal(first.rows.length, 9);
  assert.equal(Math.ceil(first.paginationTotal / 10), 2);
  assert.deepEqual(layout(rows, 2, 10), [
    ["KJDND032", 2],
    ["AMND08", 0],
    ["AMND12", 1],
  ]);
  assert.equal(transferPage(rows, 2, 20).current, 1);
  assert.deepEqual(layout([target], 2, 10), [["AMND08", 1]]);
  assert.deepEqual(layout([source], 2, 10), [["KJDND032", 1]]);
  assert.deepEqual(layout([], 2, 10), []);
});

test("主备按主账户 ID 配对，组织、场地、属性和矿池类别分别隔离", () => {
  const backup = (row) => ({
    ...row,
    pool_category: "备用矿池",
    transfer_master_id: row.pool_id,
    pool_id: row.pool_id + 100,
  });
  for (const pool_type of ["LN", "ND1", "ND2", "CANG"]) {
    const rows = [backup(target), backup(source)].map((row) => ({ ...row, pool_type }));
    assert.deepEqual(layout(rows, 1, 10), [
      ["KJDND032", 2],
      ["AMND08", 0],
    ]);
  }
  for (const change of [
    { venue_id: 2 },
    { pool_type: "NS" },
    { pool_category: "备用矿池" },
    { operation_mode: 1 },
    { transfers: [] },
  ]) {
    assert.deepEqual(layout([target, { ...source, ...change }], 1, 10), [
      ["AMND08", 1],
      ["KJDND032", 1],
    ]);
  }
});

test("一个来源对应多个接收账户，来源只出现一次，筛掉来源后不合并", () => {
  const c = transfer(32, 16);
  const second = account(16, "AMND16", [c]);
  const rows = [target, second, { ...source, transfers: [a, c] }];
  assert.deepEqual(layout(rows, 1, 10), [
    ["KJDND032", 3],
    ["AMND08", 0],
    ["AMND16", 0],
  ]);
  assert.deepEqual(layout(rows.slice(0, 2), 1, 10), [
    ["AMND08", 1],
    ["AMND16", 1],
  ]);
  assert.deepEqual(layout(rows, 2, 2), [["AMND16", 1]]);
});

const daily = (accountName, ownerType, ...related_accounts) => ({
  venue_id: 21,
  accountName,
  ownerType,
  transfer: related_accounts.length ? { related_accounts } : undefined,
});
const dailyLayout = (rows, ...args) =>
  dailyTransferPage(rows, ...args).rows.map((row) => [row.accountName, venueCell(row).rowSpan]);

test("账户日报按当日关系成组，接收方缺少结算也紧跟来源，其他账户不合并", () => {
  const receiver = daily("AMND08", 3, "KJDND032");
  receiver.transfer.missingSettlement = true;
  const rows = [
    receiver,
    daily("AMND13", 0),
    daily("AMND15", 3, "KJDND034"),
    daily("AMND16", 3, "KJDND036"),
    daily("AMND22", 2),
    daily("AMND23", 2),
    daily("KJDND032", 1, "AMND08"),
    daily("KJDND034", 1, "AMND15"),
    daily("KJDND036", 1, "AMND16"),
  ];
  assert.deepEqual(dailyLayout(rows, 1, 20), [
    ["KJDND032", 2],
    ["AMND08", 0],
    ["AMND13", 1],
    ["KJDND034", 2],
    ["AMND15", 0],
    ["KJDND036", 2],
    ["AMND16", 0],
    ["AMND22", 1],
    ["AMND23", 1],
  ]);
  assert.equal(dailyTransferPage(rows, 1, 20).rows[1].transfer.missingSettlement, true);
  assert.deepEqual(
    dailyLayout(rows, 1, 4).map(([name]) => name),
    ["KJDND032", "AMND08", "AMND13"],
  );
  assert.deepEqual(
    dailyLayout(rows, 2, 4).map(([name]) => name),
    ["KJDND034", "AMND15", "KJDND036", "AMND16"],
  );
  assert.deepEqual(
    dailyLayout(rows, 3, 4).map(([name]) => name),
    ["AMND22", "AMND23"],
  );
});

test("账户日报按来源排序，筛选后不补入隐藏账户，不匹配其他场地或失效关系", () => {
  const first = daily("B", 3, "A");
  const second = daily("C", 3, "A");
  const sender = daily("A", 0, "B", "C");
  const other = daily("D", 1);
  assert.deepEqual(dailyLayout([first, other, second, sender], 1, 20, true), [
    ["D", 1],
    ["A", 3],
    ["B", 0],
    ["C", 0],
  ]);
  assert.deepEqual(dailyLayout([first, second], 2, 20), [
    ["B", 1],
    ["C", 1],
  ]);
  for (const row of [{ ...sender, venue_id: 22 }, daily("A", 0), daily("A", 0, "X")]) {
    assert.deepEqual(dailyLayout([first, row], 1, 20), [
      ["B", 1],
      ["A", 1],
    ]);
  }
});
