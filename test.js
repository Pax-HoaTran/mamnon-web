const assert = require("node:assert/strict"),
  E = require("./engine");
for (const n of [14, 15]) {
  const { players, entries } = roster(n + 1);
  let checked = 0;
  for (let seed = 0; seed < 100; seed++) {
    const s = E.draw(players.slice(0, -2), entries.slice(0, -1), seed);
    if (!E.canAdd(s, "B")) continue;
    checked++;
    s.matches.find(m => m.group === "B").sets = [[21, 10]];
    const before = structuredClone(s);
    s.entries = entries;
    s.players = players;
    E.addLate(s, "B", "2026-12-19");
    assert.deepEqual(s.teams.slice(0, -1), before.teams);
    assert.deepEqual(s.matches.filter(m => m.b !== entries.at(-1).id), before.matches);
    assert.equal(s.matches.length, before.matches.length + 3);
    for (const round of [1, 2, 3]) {
      const games = s.matches.filter(m => m.group === "B" && m.round === round);
      assert.equal(new Set(games.flatMap(m => [m.a, m.b])).size, 4);
    }
    assert(E.verifyDraw(s));
    assert(!E.canAdd(s, "B"));
    s.matches.find(m => m.b === entries.at(-1).id).round = 4;
    assert(!E.verifyDraw(s));
  }
  assert(checked > 0);
}
{
  const teams = ["D1", "D2", "D3"].map(id => ({ id, group: "D" }));
  const matches = teams.map(({ id }, i) => ({
    id: "m" + i, stage: "group", group: "D", round: i + 1,
    a: id, b: teams[(i + 1) % 3].id, sets: [],
  }));
  const s = { teams, matches };
  assert.deepEqual(E.playingOrder(s).slice(1).map(m => [m.pending, m.b]),
    [["Thắng trận 1", "D3"], ["Thua trận 1", "D3"]]);
  for (const [score, order] of [[[15, 21], ["m0", "m1", "m2"]], [[21, 15], ["m0", "m2", "m1"]]]) {
    matches[0].sets = [score];
    assert.deepEqual(E.playingOrder(s).map(m => m.id), order);
    assert.deepEqual(E.playingOrder(s).map(m => m.round), [1, 2, 3]);
  }
  matches[1].sets = [[21, 18]];
  matches[2].sets = [[21, 19]];
  assert.deepEqual(E.rank(s, "D").rows.map(t => [t.id, t.w, t.d]),
    [["D1", 1, 4], ["D3", 1, -1], ["D2", 1, -3]]);
  matches[2].sets = [[19, 21]];
  assert.deepEqual(E.rank(s, "D").rows.map(t => t.id), ["D1", "D2", "D3"]);
  matches[1].sets = [[18, 21]];
  assert.deepEqual(E.rank(s, "D").rows.map(t => t.id), ["D1", "D3", "D2"]);
}
{
  const { players, entries } = roster(16);
  let s;
  for (let seed = 0; seed < 100; seed++) {
    s = E.draw(players.slice(0, 28), entries.slice(0, 14), seed);
    if (E.canAdd(s, "B") && E.canAdd(s, "D")) break;
  }
  for (const group of ["B", "D"]) {
    const i = s.entries.length;
    const old = structuredClone(s.matches);
    s.entries.push(entries[i]);
    s.players.push(...players.slice(i * 2, i * 2 + 2));
    E.addLate(s, group, new Date().toISOString());
    assert.deepEqual(s.matches.filter(m => m.b !== entries[i].id), old);
    assert(E.verifyDraw(s));
  }
  assert.equal(s.matches.length, 24);
  assert.deepEqual(E.playingOrder(s), s.matches);
  for (const round of [1, 2, 3]) {
    const games = s.matches.filter(m => m.group === "D" && m.round === round);
    assert.equal(new Set(games.flatMap(m => [m.a, m.b])).size, 4);
  }
}
function roster(n) {
  const players = Array.from({ length: 2 * n }, (_, i) => ({
    id: "p" + i, name: "VĐV " + i,
  }));
  const entries = Array.from({ length: n }, (_, i) => ({
    id: "t" + i, players: [players[2 * i].id, players[2 * i + 1].id],
  }));
  return { players, entries };
}
// Kiểm tra lịch và nhánh đấu với mọi quy mô mà engine hỗ trợ.
for (let n = 14; n <= 32; n++) {
  const { players, entries } = roster(n);
  let s = E.draw(players, entries, 1234);
  assert.equal(s.teams.length, n);
  assert.deepEqual(s.teams.map(({ id, players }) => ({ id, players })), entries);
  assert.deepEqual(s, E.draw(players, entries, 1234));
  assert.equal(E.verifyDraw(s), true);
  assert.equal(new Set(s.teams.flatMap((t) => t.players)).size, 2 * n);
  let size = E.G.map((g) => s.teams.filter((t) => t.group === g).length);
  assert.ok(Math.max(...size) - Math.min(...size) <= 1);
  if (n === 14) {
    assert.deepEqual([...size].sort(), [3, 3, 4, 4]);
    assert.equal(s.matches.length, 18);
    const redraw = E.draw(s.players, s.entries, 4321);
    assert.deepEqual(redraw.entries, entries);
    assert.notDeepEqual(redraw.matches, s.matches);
    assert.equal(E.verifyDraw(redraw), true);
  }
  assert.equal(
    s.matches.length,
    size.reduce((a, b) => a + (b * (b - 1)) / 2, 0),
  );
  assert.equal(
    new Set(s.matches.map((m) => [m.a, m.b].sort().join(":"))).size,
    s.matches.length,
  );
  let t = s.teams.map((x) => x.id);
  for (let m of s.matches)
    m.sets = [t.indexOf(m.a) < t.indexOf(m.b) ? [21, 10] : [10, 21]];
  for (let g of E.G) assert.equal(E.rank(s, g).complete, true);
  s.matches = E.bracket(s);
  for (let id of ["Q1", "Q2", "Q3", "Q4", "S1", "S2", "F1", "B1"]) {
    let m = s.matches.find((m) => m.id === id);
    assert.ok(m.a && m.b);
    m.sets = [
      [15, 10],
      [10, 15],
      [17, 16],
    ];
    assert.equal(E.result(m).winner, m.a);
    E.propagate(s);
  }
  assert.ok(E.result(s.matches.find((m) => m.id === "F1")).winner);
}
// Kiểm tra các tỷ số hợp lệ và không hợp lệ ở vòng bảng.
let m = { stage: "group", a: "x", b: "y", sets: [[30, 29]] };
assert.equal(E.result(m).winner, "x");
for (let x of [
  [21, 20],
  [22, 18],
  [30, 20],
  [20, 19],
])
  assert.throws(() => E.result({ ...m, sets: [x] }));
console.log(
  "PASS: 14–32 đội, lịch vòng tròn, tỷ số, tứ kết → chung kết và hạng ba.",
);
// Kiểm tra bỏ giải, khôi phục, xử thua và dữ liệu từ phiên bản cũ.
const { players, entries } = roster(16);
assert.throws(() => E.draw(players, entries.slice(3), 0), /14–32/);
assert.throws(() => E.draw(players.slice(1), entries, 0), /chỉ được đăng ký một lần/);
assert.throws(() => E.draw(players, entries, -1), /Mã bốc thăm/);
let s = E.draw(players, entries, 0);
assert.notDeepEqual(s.teams, E.draw(players, entries, 1).teams);
const changed = JSON.parse(JSON.stringify(s));
changed.matches[0].round++;
assert.equal(E.verifyDraw(changed), false);
changed.matches[0].round--;
changed.teams[0].group = "Z";
assert.equal(E.verifyDraw(changed), false);
let t = s.teams[0];
for (let m of s.matches) m.sets = [[21, 10]];
E.withdraw(s, t.id);
assert.equal(E.verifyDraw(s), true);
assert.equal(E.rank(s, t.group).rows.length, 3);
assert.equal(
  E.rank(s, t.group).rows.every((r) => r.p === 2),
  true,
);
assert.equal(s.matches.filter((m) => m.void).length, 3);
assert.equal(E.rank(s, t.group).complete, true);
E.withdraw(s, t.id, true);
assert.equal(E.rank(s, t.group).rows.length, 4);
assert.equal(s.matches.filter((m) => m.void).length, 0);
let m1 = s.matches[0];
m1.sets = [];
m1.forfeit = m1.a;
assert.equal(E.result(m1).winner, m1.b);
assert.equal(E.rank(s, m1.group).complete, true);
let legacy = {
  players: [{ id: "old-d", level: "D" }],
  teams: [{ type: "A–D", players: ["old-a", "old-d"] }],
  matches: [
    {
      id: "S1",
      stage: "semi",
      a: "a",
      b: "b",
      sets: [
        [15, 9],
        [15, 9],
      ],
    },
    {
      id: "S2",
      stage: "semi",
      a: "c",
      b: "d",
      sets: [
        [15, 8],
        [15, 8],
      ],
    },
    {
      id: "F1",
      stage: "final",
      a: "a",
      b: "c",
      sets: [
        [15, 8],
        [15, 8],
      ],
    },
  ],
  cap15: 17,
};
E.upgrade(legacy);
assert.equal(legacy.players[0].level, "C");
assert.equal(legacy.teams[0].type, "A–C");
assert.deepEqual(legacy.teams[0].players, ["old-a", "old-d"]);
assert.equal(legacy.matches.find((m) => m.id === "B1").a, "b");
assert.equal(legacy.matches.find((m) => m.id === "B1").b, "d");
assert.equal(legacy.matches.find((m) => m.id === "F1").sets.length, 2);
console.log("PASS: hủy kết quả, khôi phục, xử thua, nâng cấp dữ liệu cũ.");
