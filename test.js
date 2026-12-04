const assert = require("node:assert/strict"),
  E = require("./engine");
// Kiểm tra lịch và nhánh đấu với mọi quy mô mà engine hỗ trợ.
for (let n = 16; n <= 32; n++) {
  let a = Math.floor(n / 2),
    b = n - a;
  let p = E.LEVELS.flatMap((g) =>
    Array.from({ length: g === "B" ? 2 * b : a }, (_, j) => ({
      id: g + j,
      name: g + j,
      level: g,
    })),
  );
  let s = E.draw(p);
  assert.equal(s.teams.length, n);
  assert.equal(s.teams.filter((t) => t.type === "A–C").length, a);
  assert.equal(s.teams.filter((t) => t.type === "B–B").length, b);
  assert.equal(new Set(s.teams.flatMap((t) => t.players)).size, 2 * n);
  let size = E.G.map((g) => s.teams.filter((t) => t.group === g).length);
  assert.ok(Math.max(...size) - Math.min(...size) <= 1);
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
  "PASS: 16–32 đội, lịch vòng tròn, tỷ số, tứ kết → chung kết và hạng ba.",
);
// Kiểm tra bỏ giải, khôi phục, xử thua và dữ liệu từ phiên bản cũ.
let ps = E.LEVELS.flatMap((g) =>
  Array.from({ length: g === "B" ? 16 : 8 }, (_, i) => ({
    id: g + i, name: g + i, level: g,
  })),
);
assert.throws(() => E.draw(ps.filter((p) => p.id !== "A0")), /trình A/);
assert.throws(() => E.draw(ps.filter((p) => p.id !== "B0")), /số chẵn/);
let s = E.draw(ps);
let t = s.teams[0];
for (let m of s.matches) m.sets = [[21, 10]];
E.withdraw(s, t.id);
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
