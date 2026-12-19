(function (root) {
  const G = ["A", "B", "C", "D"];
  const DRAW_METHOD = "mulberry32-fisher-yates-round-robin-v1";
  const id = () =>
    globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2);
  const fresh = () => ({
    players: [],
    entries: [],
    teams: [],
    matches: [],
    cap15: 17,
    drawAt: null,
    withdrawn: [],
  });
  function shuffle(a, pick = (size) => Math.floor(Math.random() * size)) {
    a = [...a];
    for (let i = a.length - 1; i > 0; i--) {
      let j = pick(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function validateRoster(players, entries) {
    if (entries.length < 14 || entries.length > 32) throw Error("Cần 14–32 đội.");
    const members = entries.flatMap((entry) => entry.players);
    const ids = new Set(members);
    if (entries.some((entry) => entry.players.length !== 2) ||
        new Set(entries.map((entry) => entry.id)).size !== entries.length ||
        ids.size !== members.length || players.length !== members.length ||
        new Set(players.map((player) => player.id)).size !== players.length ||
        players.some((player) => !ids.has(player.id)))
      throw Error("Mỗi cặp cần hai VĐV và mỗi VĐV chỉ được đăng ký một lần.");
  }
  function draw(players, entries, seed, cap15 = 17) {
    validateRoster(players, entries);
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
      throw Error("Mã bốc thăm phải là số nguyên từ 0 đến 4.294.967.295.");
    let state = seed;
    const pick = (size) => {
      const limit = 2 ** 32 - (2 ** 32 % size);
      let value;
      do {
        state = (state + 0x6d2b79f5) >>> 0;
        let mixed = Math.imul(state ^ (state >>> 15), state | 1);
        mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
        value = (mixed ^ (mixed >>> 14)) >>> 0;
      } while (value >= limit);
      return value % size;
    };
    const teams = entries.map((entry, index) => ({
      id: entry.id,
      players: [...entry.players],
      name: "Đội " + String(index + 1).padStart(2, "0"),
    }));
    const arranged = shuffle(teams, pick);
    const order = shuffle(G, pick);
    arranged.forEach((t, i) => (t.group = order[i % 4]));
    let matches = [];
    // Giữ đội đầu cố định và xoay các đội còn lại để mỗi cặp gặp nhau một lần.
    for (const g of G) {
      let list = shuffle(teams.filter((t) => t.group === g), pick);
      if (list.length % 2) list.push(null);
      for (let r = 0; r < list.length - 1; r++) {
        for (let i = 0; i < list.length / 2; i++) {
          let a = list[i],
            b = list[list.length - 1 - i];
          if (a && b)
            matches.push({
              id: `G${g}-${r + 1}-${i + 1}`,
              stage: "group",
              group: g,
              round: r + 1,
              a: a.id,
              b: b.id,
              sets: [],
            });
        }
        list.splice(1, 0, list.pop());
      }
    }
    return { ...fresh(), players, entries, teams, matches, cap15, seed, drawMethod: DRAW_METHOD };
  }
  // Chỉ đổi thứ tự thi đấu, giữ mã trận và lịch bốc thăm để đối chiếu.
  function playingOrder(s) {
    const games = s.matches.filter(m => m.stage === "group" && m.group === "D");
    if (games.length !== 3 || games.some(m => m.void) ||
        s.teams.filter(t => t.group === "D").length !== 3) return s.matches;
    const [first, second, third] = games;
    const winner = result(first, s.cap15).winner;
    if (!winner && games.slice(1).some(m => m.sets.length || m.forfeit)) return s.matches;
    const resting = [second.a, second.b].find(id => id !== first.a && id !== first.b);
    if (!resting) return s.matches;
    const swap = winner && (third.a === winner || third.b === winner);
    return s.matches.map(m => {
      if (m !== second && m !== third) return m;
      const round = m === second ? 2 : 3;
      if (!winner) return { ...m, round, pending: round === 2 ? "Thắng trận 1" : "Thua trận 1",
        a: null, b: resting };
      const game = swap ? (m === second ? third : second) : m;
      return { ...game, round };
    });
  }
  function canAdd(s, group) {
    return ["B", "D"].includes(group) && !s["late" + group] && s.teams.filter(t => t.group === group).length === 3 &&
      s.matches.every(m => m.stage === "group");
  }
  // Cặp mới gặp đội được nghỉ ở từng lượt.
  function addLate(s, group, at) {
    if (!canAdd(s, group) || s.entries.length !== s.teams.length + 1)
      throw Error("Chỉ bổ sung một cặp khi bảng có 3 đội và chưa chốt vòng bảng.");
    validateRoster(s.players, s.entries);
    const entry = s.entries.at(-1);
    const teams = s.teams.filter(t => t.group === group);
    const matches = s.matches.filter(m => m.group === group);
    const extra = matches.map(m => {
      const opponent = teams.find(t => t.id !== m.a && t.id !== m.b);
      return { id: "G" + group + "-" + m.round + "-late", stage: "group", group,
        round: m.round, a: opponent.id, b: entry.id, sets: [],
        void: (s.withdrawn || []).includes(opponent.id) };
    });
    if (extra.length !== 3 || new Set(extra.map(m => m.a)).size !== 3 ||
        new Set(extra.map(m => m.round)).size !== 3)
      throw Error("Lịch bảng " + group + " không đủ 3 lượt hợp lệ.");
    s.teams.push({ ...entry, name: "Đội " + s.entries.length, group });
    s.matches = s.matches.flatMap(m => m.group === group
      ? [m, extra.find(x => x.round === m.round)] : [m]);
    s["late" + group] = { id: entry.id, at };
  }
  function verifyDraw(s) {
    if (s.drawMethod !== DRAW_METHOD) return false;
    try {
      const additions = ["B", "D"].filter(g => s["late" + g]);
      const count = s.entries.length - additions.length;
      const entries = s.entries.slice(0, count);
      const members = new Set(entries.flatMap(t => t.players));
      const replay = draw(s.players.filter(p => members.has(p.id)), entries, s.seed, s.cap15);
      validateRoster(s.players, s.entries);
      for (const entry of s.entries.slice(count)) {
        const group = additions.find(g => s["late" + g].id === entry.id);
        if (!group) return false;
        replay.entries.push(entry);
        replay.players.push(...s.players.filter(p => entry.players.includes(p.id)));
        addLate(replay, group, s["late" + group].at);
      }
      const groups = (teams) => teams.map((t) => [t.id, t.group, t.players]);
      const schedule = (matches) => matches.filter((m) => m.stage === "group")
        .map((m) => [m.id, m.group, m.round, m.a, m.b]);
      return JSON.stringify(groups(replay.teams)) === JSON.stringify(groups(s.teams)) &&
        JSON.stringify(schedule(replay.matches)) === JSON.stringify(schedule(s.matches));
    } catch {
      return false;
    }
  }
  // Kiểm tra luật từng set và xác định đội thắng. Xử thua không cộng điểm cầu.
  function result(m, cap15 = 17) {
    let a = 0,
      b = 0,
      pa = 0,
      pb = 0;
    const target = m.stage === "group" ? 21 : 15,
      cap = m.stage === "group" ? 30 : cap15,
      need = m.stage === "group" ? 1 : 2;
    if (m.void) return { a, b, pa, pb, winner: null };
    if (m.forfeit) {
      if (!m.a || !m.b || ![m.a, m.b].includes(m.forfeit))
        throw Error("Đội xử thua không hợp lệ.");
      return { a, b, pa, pb, winner: m.forfeit === m.a ? m.b : m.a };
    }
    for (let [x, y] of m.sets || []) {
      if (a === need || b === need)
        throw Error("Trận đã kết thúc trước set này.");
      if (
        !Number.isInteger(x) ||
        !Number.isInteger(y) ||
        Math.min(x, y) < 0 ||
        Math.max(x, y) > cap ||
        x === y
      )
        throw Error("Điểm không hợp lệ.");
      let hi = Math.max(x, y),
        lo = Math.min(x, y);
      if (
        hi < target ||
        !(
          hi === cap ||
          (hi === target && lo <= target - 2) ||
          (hi > target && hi - lo === 2)
        )
      )
        throw Error("Set chưa kết thúc đúng luật.");
      if (hi === cap && lo < cap - 2) throw Error("Điểm tối đa không hợp lệ.");
      if (x > y) a++;
      else b++;
      pa += x;
      pb += y;
    }
    return { a, b, pa, pb, winner: a === need ? m.a : b === need ? m.b : null };
  }
  // Đánh dấu trận bị hủy để có thể khôi phục tỷ số nếu đội quay lại.
  function withdraw(s, id, undo = false) {
    if (s.matches.some((m) => m.stage !== "group"))
      throw Error("Hủy vòng loại trực tiếp trước khi thay đổi đội bỏ giải.");
    if (!s.teams.some((t) => t.id === id)) throw Error("Không tìm thấy đội.");
    let ids = new Set(s.withdrawn || []);
    if (undo) ids.delete(id);
    else ids.add(id);
    s.withdrawn = [...ids];
    for (let m of s.matches)
      if (m.stage === "group") m.void = ids.has(m.a) || ids.has(m.b);
    return s;
  }
  // Tính xếp hạng từ kết quả vòng bảng và đánh dấu các đội còn đồng hạng.
  function rank(s, g) {
    let teams = s.teams.filter(
        (t) => t.group === g && !(s.withdrawn || []).includes(t.id),
      ),
      ms = s.matches.filter(
        (m) => m.stage === "group" && m.group === g && !m.void,
      );
    let rows = teams.map((t) => ({
      id: t.id,
      w: 0,
      l: 0,
      p: 0,
      f: 0,
      c: 0,
      d: 0,
    }));
    let by = Object.fromEntries(rows.map((r) => [r.id, r]));
    let done = ms.filter((m) => result(m, s.cap15).winner);
    for (const m of done) {
      let q = result(m, s.cap15),
        a = by[m.a],
        b = by[m.b];
      a.p++;
      b.p++;
      a.f += q.pa;
      a.c += q.pb;
      b.f += q.pb;
      b.c += q.pa;
      by[q.winner].w++;
      by[q.winner === m.a ? m.b : m.a].l++;
    }
    rows.forEach((r) => (r.d = r.f - r.c));
    let out = [];
    for (const w of [...new Set(rows.map((r) => r.w))].sort((a, b) => b - a)) {
      let tied = rows.filter((r) => r.w === w);
      let sub = done.filter(
        (m) => tied.some((t) => t.id === m.a) && tied.some((t) => t.id === m.b),
      );
      let mini = Object.fromEntries(tied.map((t) => [t.id, 0]));
      for (const m of sub) {
        let q = result(m, s.cap15);
        mini[m.a] += q.pa - q.pb;
        mini[m.b] += q.pb - q.pa;
      }
      if (tied.length === 2 && sub.length === 1) {
        let win = result(sub[0], s.cap15).winner;
        tied.sort((a, b) => Number(b.id === win) - Number(a.id === win));
      } else {
        tied.sort(
          (a, b) =>
            (tied.length >= 3 ? mini[b.id] - mini[a.id] : 0) ||
            b.d - a.d ||
            b.f - a.f ||
            a.id.localeCompare(b.id),
        );
        for (let i = 1; i < tied.length; i++) {
          let a = tied[i - 1],
            b = tied[i];
          if (
            (tied.length < 3 || mini[a.id] === mini[b.id]) &&
            a.d === b.d &&
            a.f === b.f
          ) {
            a.tie = true;
            b.tie = true;
            a.tieKey = b.tieKey = [
              w,
              tied.length >= 3 ? mini[a.id] : 0,
              a.d,
              a.f,
            ].join(":");
          }
        }
      }
      out.push(...tied);
    }
    return {
      rows: out,
      complete: teams.length >= 2 && done.length === ms.length,
    };
  }
  // Chốt hai suất đi tiếp mỗi bảng, chỉ cho phép bốc thăm trong nhóm đồng hạng.
  function bracket(s, manual = {}) {
    let ranks = Object.fromEntries(G.map((g) => [g, rank(s, g)]));
    if (G.some((g) => !ranks[g].complete))
      throw Error("Chưa hoàn thành vòng bảng.");
    for (const g of G) {
      let r = ranks[g].rows;
      let tie = r.some((x, i) => x.tie && i < 2);
      if (tie) {
        let choices = manual[g];
        if (
          !choices ||
          choices.length !== r.length ||
          new Set(choices).size !== r.length ||
          choices.some((x) => !r.some((t) => t.id === x))
        )
          throw Error("Bảng " + g + " còn đồng hạng; cần BTC bốc thăm thứ tự.");
        for (let i = 0; i < r.length; i++) {
          let c = r.find((x) => x.id === choices[i]);
          if (choices[i] !== r[i].id && (!r[i].tie || c.tieKey !== r[i].tieKey))
            throw Error("Không được đổi hạng đã xác định.");
        } // only reorder contiguous equal blocks via UI
        ranks[g].rows = choices.map((x) => r.find((t) => t.id === x));
      }
    }
    let pairs = [
      ["A", "B"],
      ["C", "D"],
      ["B", "A"],
      ["D", "C"],
    ];
    let ms = pairs.map(([a, b], i) => ({
      id: "Q" + (i + 1),
      stage: "quarter",
      a: ranks[a].rows[0].id,
      b: ranks[b].rows[1].id,
      sets: [],
    }));
    return [
      ...s.matches.filter((m) => m.stage === "group"),
      ...ms,
      { id: "S1", stage: "semi", a: null, b: null, sets: [] },
      { id: "S2", stage: "semi", a: null, b: null, sets: [] },
      { id: "F1", stage: "final", a: null, b: null, sets: [] },
      { id: "B1", stage: "bronze", a: null, b: null, sets: [] },
    ];
  }
  // Chuyển đội thắng hoặc thua sang trận kế tiếp. Xóa tỷ số nếu cặp đấu thay đổi.
  function propagate(s) {
    let by = Object.fromEntries(s.matches.map((m) => [m.id, m]));
    function win(i) {
      return by[i] ? result(by[i], s.cap15).winner : null;
    }
    function lose(i) {
      let m = by[i],
        w = win(i);
      return w ? (w === m.a ? m.b : m.a) : null;
    }
    for (const [i, x, y] of [
      ["S1", "Q1", "Q2"],
      ["S2", "Q3", "Q4"],
      ["F1", "S1", "S2"],
      ["B1", "S1", "S2"],
    ])
      if (by[i] && by[x] && by[y]) {
        let m = by[i],
          a = i === "B1" ? lose(x) : win(x),
          b = i === "B1" ? lose(y) : win(y);
        if (m.a !== a || m.b !== b) {
          m.a = a;
          m.b = b;
          m.sets = [];
          delete m.forfeit;
        }
      }
    return s;
  }
  // Bổ sung trường và trận mới cho dữ liệu đã lưu từ phiên bản trước.
  function upgrade(s) {
    if (!Array.isArray(s.entries)) s.entries = [];
    for (const player of s.players)
      if (player.level === "D") player.level = "C";
    for (const team of s.teams)
      if (team.type === "A–D") team.type = "A–C";
    if (!Array.isArray(s.withdrawn)) s.withdrawn = [];
    if (
      s.matches.some((m) => m.id === "F1") &&
      !s.matches.some((m) => m.id === "B1")
    ) {
      s.matches.push({ id: "B1", stage: "bronze", a: null, b: null, sets: [] });
      propagate(s);
    }
    return s;
  }
  root.Engine = {
    G,
    id,
    fresh,
    shuffle,
    draw,
    validateRoster,
    verifyDraw,
    playingOrder,
    canAdd,
    addLate,
    result,
    rank,
    bracket,
    propagate,
    withdraw,
    upgrade,
  };
  if (typeof module !== "undefined") module.exports = root.Engine;
})(globalThis);
