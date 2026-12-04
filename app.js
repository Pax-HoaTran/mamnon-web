"use strict";
const E = Engine,
  $ = (id) => document.getElementById(id),
  esc = (x) =>
    String(x ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
// Có cấu hình thì dùng Supabase, nếu thiếu cấu hình thì lưu demo trên thiết bị.
const cfg = window.MAMNON_CONFIG,
  cloud = !!(cfg?.url && cfg?.key),
  db =
    cloud && window.supabase
      ? window.supabase.createClient(cfg.url, cfg.key)
      : null;
let s = E.fresh(),
  version = 0,
  admin = !cloud,
  tab = location.hash === "#rules" ? "rules" : "standings",
  filter = "all",
  matchFilter = "all",
  busy = false,
  ready = false,
  modalAction = null,
  updated = null;
const notify = (t) => ($("notice").textContent = t || "");
const copy = (x) => JSON.parse(JSON.stringify(x));
const team = (id) => s.teams.find((t) => t.id === id);
const person = (id) => s.players.find((p) => p.id === id);
const names = (t) =>
  t
    ? t.players.map((id) => person(id)?.name || "?").join(" / ")
    : "Chờ xác định";
function teamHTML(id) {
  let t = team(id);
  return `<div class="team">${esc(t ? names(t) : "Chờ xác định")}${t ? `<small>${esc(t.name)} · ${esc(t.type)}</small>` : ""}</div>`;
}
function r(m) {
  return E.result(m, s.cap15);
}
// Dựng giao diện theo dữ liệu hiện tại, tab đang mở và quyền BTC.
function render() {
  let active = s.matches.filter((m) => !m.void),
    done = active.filter((m) => r(m).winner).length;
  let finals = s.matches.find((m) => m.id === "F1");
  $("heroStats").innerHTML = [
    [s.players.length, "VĐV"],
    [s.teams.length, "Đội"],
    [`${done}/${active.length}`, "Trận đã đấu"],
    [
      finals && r(finals).winner
        ? names(team(r(finals).winner))
        : s.teams.length
          ? "Đang thi đấu"
          : "Đăng ký",
      "Trạng thái",
    ],
  ]
    .map(
      ([v, l]) => `<div class="stat"><b>${esc(v)}</b><small>${l}</small>
        </div>`,
    )
    .join("");
  $("status").textContent = cloud
    ? ready
      ? "● Cloud · " + (admin ? "BTC" : "Công khai")
      : "Đang kết nối…"
    : "DEMO · dữ liệu máy này";
  $("loginBtn").textContent = cloud
    ? admin
      ? "Đăng xuất"
      : "BTC đăng nhập"
    : "Chế độ thử";
  $("loginBtn").disabled = !cloud;
  let tabs = [
    ["standings", "Bảng xếp hạng"],
    ["matches", "Lịch & kết quả"],
    ["bracket", "Vòng loại trực tiếp"],
    ["players", "Vận động viên"],
    ["teams", "Danh sách đội"],
    ["rules", "Điều lệ giải"],
    ...(admin ? [["admin", "Quản lý giải"]] : []),
  ];
  if (!tabs.some((t) => t[0] === tab)) tab = "standings";
  $("tabs").innerHTML = tabs
    .map(
      ([v, l]) =>
        `<button data-tab="${v}" class="${tab === v ? "active" : ""}">${l}</button>`,
    )
    .join("");
  $("content").innerHTML = {
    standings,
    matches,
    bracket,
    players,
    teams,
    rules: () => window.MAMNON_RULES,
    admin: manage,
  }[tab]();
}
function standings() {
  return `<h2>Bảng xếp hạng</h2>
    <p class="sub">Tiêu chí phụ hệ thống (BTC cần xác nhận): Thắng trận → đối đầu (2 đội) hoặc hiệu số đối đầu (3+ đội) → hiệu số toàn bảng → tổng điểm ghi được → bốc thăm. Hai đội đầu mỗi bảng vào tứ kết. Vị trí trong bảng đang đấu chỉ là tạm thời.</p>
    <div class="grid">${E.G.map((g) => {
      let q = E.rank(s, g);
      if (
        q.complete &&
        s.tieDraws?.[g] &&
        s.matches.some((m) => m.stage !== "group")
      )
        q.rows = s.tieDraws[g].map((id) => ({
          ...q.rows.find((t) => t.id === id),
          tie: false,
        }));
      return `<div class="panel flush">
        <div class="panelhead">
        <h3>BẢNG ${g}</h3><span class="tag ${q.complete ? "done" : ""}">${q.complete ? "Hoàn thành" : q.rows.length ? "Chưa hoàn thành" : "Chưa bốc thăm"}</span>
        </div>${
          q.rows.length
            ? `<div class="scroll">
        <table>
        <thead>
        <tr>
        <th>#</th>
        <th>Cặp VĐV</th>${["Trận", "T", "B", "Điểm +", "Điểm −", "HS"].map((x) => `<th class="num">${x}</th>`).join("")}</tr>
        </thead>
        <tbody>${q.rows
          .map(
            (
              t,
              i,
            ) => `<tr class="${q.complete && i < 2 && !t.tie ? "qual" : ""}">
        <td>${t.tie ? "=" : i + 1}</td>
        <td>${teamHTML(t.id)}</td>${[t.p, t.w, t.l, t.f, t.c, (t.d > 0 ? "+" : "") + t.d].map((x) => `<td class="num">${x}</td>`).join("")}</tr>`,
          )
          .join("")}</tbody>
        </table>
        </div>`
            : '<div class="empty">Chưa có đội</div>'
        }</div>`;
    }).join("")}</div>`;
}
function matches() {
  let ms = s.matches.filter(
    (m) =>
      (filter === "all" ||
        (filter === "ko" ? m.stage !== "group" : m.group === filter)) &&
      (matchFilter === "all" ||
        (matchFilter === "done" ? r(m).winner : !r(m).winner)),
  );
  return `<h2>Lịch & kết quả</h2>
    <div class="toolbar">
    <select id="filter">${[["all", "Tất cả các vòng"], ...E.G.map((g) => [g, "Bảng " + g]), ["ko", "Loại trực tiếp"]].map(([v, l]) => `<option value="${v}" ${v === filter ? "selected" : ""}>${l}</option>`).join("")}</select>
    <select id="matchFilter">${[
      ["all", "Tất cả trạng thái"],
      ["pending", "Chưa kết thúc"],
      ["done", "Đã kết thúc"],
    ]
      .map(
        ([v, l]) =>
          `<option value="${v}" ${v === matchFilter ? "selected" : ""}>${l}</option>`,
      )
      .join(
        "",
      )}</select><span class="sub" style="margin:0">${ms.length} trận</span>
      </div>
      <div class="panel flush">${
        ms.length
          ? ms
              .map((m) => {
                let q = r(m);
                return `<div class="matchfoot"><span>${m.stage === "group" ? `Bảng ${m.group} · Lượt ${m.round}` : stage(m.stage) + " · " + m.id}</span><span class="tag ${q.winner ? "done" : ""}">${m.void ? "Hủy kết quả" : m.forfeit ? "Xử thua" : q.winner ? "Kết thúc" : m.sets.length ? "Đang nhập" : "Chưa đấu"}</span>${admin && m.a && m.b && !m.void ? `<button class="outline" data-score="${m.id}">Nhập điểm</button>` : ""}</div>
              <div class="match">${teamHTML(m.a)}<div class="score">${m.void ? "HỦY" : m.forfeit ? "WO" : m.sets.length ? (m.stage === "group" ? m.sets[0].join(" – ") : q.a + " – " + q.b) : "VS"}<small>${m.stage !== "group" ? m.sets.map((x) => x.join("–")).join(" / ") : q.winner ? "FT" : ""}</small>
              </div>
              <div class="right">${teamHTML(m.b)}</div>
              </div>`;
              })
              .join("")
          : '<div class="empty">Không có trận đấu phù hợp.</div>'
      }</div>`;
}
const stage = (x) =>
  ({
    quarter: "Tứ kết",
    semi: "Bán kết",
    final: "Chung kết",
    bronze: "Tranh hạng Ba – Tư",
  })[x] || "Vòng bảng";
function bracket() {
  let ms = s.matches.filter((m) => m.stage !== "group"),
    final = ms.find((m) => m.id === "F1"),
    bronze = ms.find((m) => m.id === "B1");
  return `<h2>Vòng loại trực tiếp</h2>
    <p class="sub">BO3 · 15 điểm/set · tối đa ${s.cap15} điểm · Hai đội thua bán kết tranh hạng Ba – Tư.</p>${admin && !ms.length ? '<div class="toolbar"><button data-act="bracket">Chốt bảng & tạo tứ kết</button></div>' : ""}${
      final && r(final).winner
        ? `<div class="panel">
    <h3>🏆 VÔ ĐỊCH</h3>${teamHTML(r(final).winner)}<p>Á quân: ${esc(names(team(r(final).winner === final.a ? final.b : final.a)))}</p>${bronze && r(bronze).winner ? `<p>Hạng Ba: ${esc(names(team(r(bronze).winner)))}</p>` : ""}</div>`
        : ""
    }${
      ms.length
        ? `<div class="scroll">
        <div class="bracket">${["quarter", "semi", "final", "bronze"]
          .map(
            (st) =>
              `<div class="bracketcol">
                <h3>${stage(st)}</h3>${ms
                  .filter((m) => m.stage === st)
                  .map((m) => {
                    let q = r(m);
                    return `<div class="bk">
                    <div class="bkhead"><b>${m.id}</b>${admin && m.a && m.b && !m.void ? `<button data-score="${m.id}">Điểm</button>` : ""}</div>${[
                      m.a,
                      m.b,
                    ]
                      .map(
                        (
                          id,
                          i,
                        ) => `<div class="bkline ${id && q.winner === id ? "win" : ""}">${teamHTML(id)}<b>${m.sets.length ? (i ? q.b : q.a) : "–"}</b>
                    </div>`,
                      )
                      .join(
                        "",
                      )}<div class="matchfoot">${m.forfeit ? "Xử thua: " + esc(names(team(m.forfeit))) : m.sets.map((x) => x.join("–")).join(" / ") || "Chờ thi đấu"}</div>
                    </div>`;
                  })
                  .join("")}</div>`,
          )
          .join("")}</div>
            </div>`
        : '<div class="panel empty">Sơ đồ tứ kết sẽ được công bố khi vòng bảng hoàn tất.</div>'
    }`;
}
function players() {
  return `<h2>Danh sách vận động viên</h2>
    <p class="sub">Công bố xếp trình 16/12/2026 · Khiếu nại trong 24 giờ kể từ lúc công bố · Bốc thăm 17/12/2026.</p>
    <div class="grid">${E.LEVELS.map(
      (g) =>
        `<div class="panel flush">
        <div class="panelhead">
        <h3>TRÌNH ${g}</h3><span class="tag">${s.players.filter((p) => p.level === g).length} VĐV</span>
        </div>
        <div class="scroll">
        <table>
        <tbody>${
          s.players
            .filter((p) => p.level === g)
            .map(
              (p, i) =>
                `<tr>
                <td>${i + 1}</td>
                <td>${esc(p.name)}</td>${
                  admin && !s.teams.length
                    ? `<td>
                <button class="outline" data-edit="${p.id}">Sửa</button> <button class="danger" data-remove="${p.id}">Xóa</button>
                </td>`
                    : ""
                }</tr>`,
            )
            .join("") || '<tr><td class="empty">Chưa có VĐV</td></tr>'
        }</tbody>
        </table>
        </div>
        </div>`,
    ).join("")}</div>`;
}
function teams() {
  return `<h2>Danh sách đội</h2>
    <p class="sub">${s.drawAt ? "Bốc thăm: " + esc(new Date(s.drawAt).toLocaleString("vi-VN")) : "Chưa bốc thăm"}</p>
    <div class="grid">${E.G.map(
      (g) =>
        `<div class="panel flush">
        <div class="panelhead">
        <h3>BẢNG ${g}</h3>
        </div>
        <table>
        <tbody>${
          s.teams
            .filter((t) => t.group === g)
            .map(
              (t) =>
                `<tr>
                <td>${teamHTML(t.id)}</td>
                <td><span class="tag">${t.type}</span>${(s.withdrawn || []).includes(t.id) ? '<span class="tag">Bỏ giải</span>' : ""}${admin ? ` <button class="outline" data-edit-team="${esc(t.id)}">Sửa thành viên</button>` : ""}${admin && !s.matches.some((m) => m.stage !== "group") ? ` <button class="outline" data-withdraw="${t.id}">${(s.withdrawn || []).includes(t.id) ? "Khôi phục" : "Bỏ giải"}</button>` : ""}</td>
                </tr>`,
            )
            .join("") || '<tr><td class="empty">Chưa có đội</td></tr>'
        }</tbody>
        </table>
        </div>`,
    ).join("")}</div>`;
}
function editTeam(id) {
  const target = team(id);
  const fields = target.players.map((currentId, index) => {
    const level = person(currentId).level;
    const options = s.teams.flatMap((source) =>
      source.players
        .map(person)
        .filter((p) => p?.level === level)
        .map((p) =>
          `<option value="${esc(p.id)}" ${p.id === currentId ? "selected" : ""}>${esc(p.name)} · ${esc(source.name)} · Bảng ${esc(source.group)}</option>`,
        ),
    );
    return `<label for="team-member-${index}">VĐV trình ${esc(level)}</label>
      <select id="team-member-${index}">${options.join("")}</select>`;
  });
  modal(
    `Sửa thành viên ${target.name}`,
    `<p>Chọn VĐV cùng trình để đổi chỗ giữa hai đội. Các đội giữ nguyên lịch và tỷ số đã lưu.</p>${fields.join("")}`,
    async () => {
      const selected = target.players.map((_, index) => $(`team-member-${index}`).value);
      if (new Set(selected).size !== target.players.length)
        throw Error("Chọn hai VĐV khác nhau.");
      const next = copy(s);
      const roster = next.teams.find((t) => t.id === id).players;
      for (const [index, selectedId] of selected.entries()) {
        const currentId = roster[index];
        if (selectedId === currentId) continue;
        const source = next.teams.find((t) => t.players.includes(selectedId));
        if (!source || person(selectedId)?.level !== person(currentId).level)
          throw Error("VĐV được chọn phải cùng trình.");
        source.players[source.players.indexOf(selectedId)] = currentId;
        roster[index] = selectedId;
      }
      if (roster.some((playerId, index) => playerId !== target.players[index]))
        await save(next);
    },
  );
}
function manage() {
  let locked = !!s.teams.length;
  return `<h2>Quản lý giải</h2>
    <p class="sub">${cloud ? "Các thay đổi được lưu trên Supabase và tự cập nhật tới người xem." : "Chế độ demo độc lập: dữ liệu chỉ lưu trên thiết bị này."}</p>
    <div class="grid">
    <div class="panel">
    <h3>01 / Vận động viên</h3>
    <p>Nhập nhiều VĐV cùng trình, mỗi dòng một tên. Tên hiển thị sẽ được công khai.</p>
    <label>Trình độ</label>
    <select id="level" ${locked ? "disabled" : ""}>${E.LEVELS.map((g) => `<option>${g}</option>`).join("")}</select>
    <label>Danh sách tên</label>
    <textarea id="bulk" placeholder="Nguyễn Văn A&#10;Trần Văn B" ${locked ? "disabled" : ""}>
    </textarea>
    <button data-act="add" ${locked ? "disabled" : ""}>Thêm VĐV</button>
    </div>
    <div class="panel">
    <h3>02 / Ghép cặp & chia bảng</h3>
    <p>Ghép A–C và B–B. Số VĐV trình A phải bằng trình C, số VĐV trình B phải là số chẵn. Quy mô chốt 32 VĐV (16 đội). Chỉ vượt 32 khi BTC quyết định điều chỉnh quy mô. Mỗi bảng tối thiểu 4 đội.</p>
    <p>${E.LEVELS.map((g) => `${g}: <b>${s.players.filter((p) => p.level === g).length}</b>`).join(" · ")}</p>
    <label>Điểm tối đa set 15 (BTC xác nhận trước giải)</label>
    <select id="cap" ${locked ? "disabled" : ""}>${[17, 21, 30].map((x) => `<option ${s.cap15 === x ? "selected" : ""}>${x}</option>`).join("")}</select>
    <p>
    <button data-act="draw" ${locked ? "disabled" : ""}>Bốc thăm & tạo lịch</button>
    </p>${locked ? '<button class="danger" data-act="undraw">Hủy kết quả bốc thăm & toàn bộ điểm</button>' : ""}</div>
    <div class="panel">
    <h3>03 / Vòng loại trực tiếp</h3>
    <p>Chốt bảng sau khi nhập đủ điểm. Nếu còn đồng hạng, hệ thống yêu cầu xác nhận bốc thăm.</p>
    <button data-act="bracket" ${s.matches.some((m) => m.stage !== "group") ? "disabled" : ""}>Tạo sơ đồ tứ kết</button>${s.matches.some((m) => m.stage !== "group") ? '<p><button data-act="unbracket" class="danger">Hủy vòng loại trực tiếp để sửa vòng bảng</button></p>' : ""}</div>
    <div class="panel">
    <h3>04 / Sao lưu</h3>
    <p>Tải bản sao dữ liệu JSON để lưu trữ. Không chứa mật khẩu.</p>
    <button class="outline" data-act="export">Tải JSON</button>${!cloud ? '<p><button class="outline" data-act="demo">Tạo dữ liệu mẫu 16 đội</button></p>' : ""}<p>
    <button class="danger" data-act="reset">Xóa toàn bộ giải</button>
    </p>
    </div>
    </div>`;
}
// Tạm dừng đồng bộ trong lúc BTC đang lưu hoặc nhập liệu trong hộp thoại.
async function load(force = false) {
  if (!db) return;
  if (busy || (!force && $("modal").open)) return;
  let { data, error } = await db
    .from("mamnon_tournament")
    .select("state,version,updated_at")
    .eq("id", "main")
    .single();
  if (error) {
    notify("Không tải được database: " + error.message);
    return;
  }
  if (busy || (!force && $("modal").open) || data.version < version) return;
  if (force || !ready || data.version !== version) {
    s = E.upgrade(data.state);
    version = data.version;
    updated = data.updated_at;
    ready = true;
    if (!$("modal").open) render();
  }
}
// Xác định quyền BTC từ danh sách UUID trên Supabase.
async function checkAdmin() {
  if (!db) return;
  let {
    data: { session },
  } = await db.auth.getSession();
  admin = false;
  if (session) {
    let { data, error } = await db
      .from("mamnon_admins")
      .select("user_id")
      .eq("user_id", session.user.id)
      .maybeSingle();
    admin = !!data && !error;
    if (!admin) notify("Tài khoản chưa được cấp quyền BTC.");
  }
  render();
}
// Chỉ cập nhật nếu phiên bản trên Supabase vẫn khớp với bản đang sửa.
async function save(next) {
  if (!admin || !ready || busy)
    throw Error("Chưa có quyền hoặc dữ liệu chưa sẵn sàng.");
  busy = true;
  try {
    if (db) {
      let { data, error } = await db
        .from("mamnon_tournament")
        .update({ state: next, version: version + 1 })
        .eq("id", "main")
        .eq("version", version)
        .select("version")
        .maybeSingle();
      if (error) throw error;
      if (!data)
        throw Error(
          "Dữ liệu vừa được BTC khác cập nhật. Đóng cửa sổ và tải lại trước khi sửa.",
        );
      version = data.version;
    } else {
      localStorage.setItem("mamnon-demo-v1", JSON.stringify(next));
    }
    s = next;
    notify("");
    render();
  } finally {
    busy = false;
  }
}
function modal(title, html, action, button = "Lưu") {
  $("modalBody").innerHTML = `<h2>${esc(title)}</h2>${html}`;
  $("modalSubmit").textContent = button;
  modalAction = action;
  $("modal").showModal();
}
$("closeModal").onclick = () => $("modal").close();
$("modalForm").onsubmit = async (ev) => {
  ev.preventDefault();
  if (busy) return;
  $("modalSubmit").disabled = true;
  try {
    await modalAction();
    $("modal").close();
    render();
  } catch (e) {
    alert(e.message || String(e));
  } finally {
    $("modalSubmit").disabled = false;
  }
};
$("loginBtn").onclick = async () => {
  if (!db) return;
  let {
    data: { session },
  } = await db.auth.getSession();
  if (session) {
    await db.auth.signOut();
    await checkAdmin();
    return;
  }
  modal(
    "Đăng nhập BTC",
    '<label>Email</label><input class="logininput" id="email" type="email" required autocomplete="username"><label>Mật khẩu</label><input class="logininput" id="pw" type="password" required autocomplete="current-password">',
    async () => {
      let { error } = await db.auth.signInWithPassword({
        email: $("email").value,
        password: $("pw").value,
      });
      if (error) throw error;
      await checkAdmin();
    },
    "Đăng nhập",
  );
};
// Kiểm tra tỷ số rồi cập nhật các cặp đấu phụ thuộc trước khi lưu.
function editScore(id) {
  let m = s.matches.find((x) => x.id === id);
  if (m.void) throw Error("Trận đã bị hủy do đội bỏ giải.");
  if (m.stage === "group" && s.matches.some((x) => x.stage !== "group"))
    throw Error(
      "Vòng bảng đã chốt. Hủy vòng loại trực tiếp trước khi sửa điểm vòng bảng.",
    );
  let v = version;
  modal(
    "Nhập tỷ số",
    `<p><b>${esc(names(team(m.a)))}</b> vs <b>${esc(names(team(m.b)))}</b>
      </p>
      <p class="sub">${m.stage === "group" ? "21 điểm, tối đa 30" : "BO3 15 điểm, tối đa " + s.cap15}. Bỏ trống các set chưa đấu. Xóa hết điểm để đặt lại trận. Xử thua hành chính không tính điểm cầu.</p>
      <label>Xử thua (nếu có)</label>
      <select id="forfeit">
      <option value="">Không xử thua</option>${[m.a, m.b].map((id) => `<option value="${esc(id)}" ${m.forfeit === id ? "selected" : ""}>${esc(names(team(id)))}</option>`).join("")}</select>${Array.from(
        { length: m.stage === "group" ? 1 : 3 },
        (_, i) => `<div class="setrow"><b>Set ${i + 1}</b>
      <input id="a${i}" aria-label="Đội 1 set ${i + 1}" type="number" min="0" max="30" value="${m.sets[i]?.[0] ?? ""}">
      <input id="b${i}" aria-label="Đội 2 set ${i + 1}" type="number" min="0" max="30" value="${m.sets[i]?.[1] ?? ""}">
      </div>`,
      ).join("")}`,
    async () => {
      if (v !== version) throw Error("Dữ liệu đã thay đổi.");
      let sets = [],
        blank = false,
        forfeit = $("forfeit").value;
      for (let i = 0; i < (m.stage === "group" ? 1 : 3); i++) {
        let a = $("a" + i).value,
          b = $("b" + i).value;
        if (forfeit) break;
        if (a === "" && b === "") {
          blank = true;
          continue;
        }
        if (blank || a === "" || b === "")
          throw Error("Nhập đủ hai điểm, theo thứ tự set.");
        sets.push([Number(a), Number(b)]);
      }
      let next = copy(s),
        n = next.matches.find((x) => x.id === id);
      n.sets = sets;
      if (forfeit) n.forfeit = forfeit;
      else delete n.forfeit;
      E.result(n, next.cap15);
      let before = next.matches.filter(
        (x) => x.stage !== "group" && (x.sets.length || x.forfeit),
      ).length;
      E.propagate(next);
      let after = next.matches.filter(
        (x) => x.stage !== "group" && (x.sets.length || x.forfeit),
      ).length;
      if (
        after < before &&
        !confirm("Thay đổi làm mất tỷ số ở vòng sau. Tiếp tục?")
      )
        throw Error("Đã hủy thay đổi.");
      await save(next);
    },
  );
}
// Xử lý các thao tác quản lý giải từ nút bấm trên giao diện.
async function act(a) {
  let next = copy(s);
  if (a === "add") {
    let ns = $("bulk")
      .value.split("\n")
      .map((x) => x.trim())
      .filter(Boolean);
    if (!ns.length) throw Error("Chưa nhập tên.");
    for (let name of ns) {
      if (name.length > 100) throw Error("Tên quá dài.");
      if (
        next.players.some(
          (p) =>
            p.name.toLocaleLowerCase("vi") === name.toLocaleLowerCase("vi"),
        )
      )
        throw Error("Trùng tên: " + name + " (thêm biệt danh để phân biệt).");
      next.players.push({ id: E.id(), name, level: $("level").value });
    }
    await save(next);
  } else if (a === "draw") {
    if (
      s.players.length > 32 &&
      !confirm(
        "Vượt quy mô 32 VĐV trong điều lệ. BTC đã phê duyệt điều chỉnh quy mô?",
      )
    )
      return;
    if (
      !confirm(
        "Chốt trình và bốc thăm công khai? Xác nhận đã hết 24 giờ kể từ lúc công bố xếp trình, xử lý khiếu nại và đến lịch bốc thăm 17/12/2026.",
      )
    )
      return;
    await save(E.draw(s.players, Number($("cap").value)));
    tab = "teams";
    render();
  } else if (a === "undraw") {
    if (confirm("Xóa toàn bộ đội, lịch và tỷ số?"))
      await save({ ...E.fresh(), players: s.players, cap15: s.cap15 });
  } else if (a === "unbracket") {
    if (confirm("Xóa toàn bộ tỷ số loại trực tiếp?")) {
      next.matches = next.matches.filter((x) => x.stage === "group");
      delete next.tieDraws;
      await save(next);
    }
  } else if (a === "bracket") {
    if (s.matches.some((x) => x.stage !== "group")) return;
    let manual = {};
    for (let g of E.G) {
      let q = E.rank(s, g);
      if (!q.complete) throw Error("Chưa hoàn thành bảng " + g);
      if (q.rows.some((x, i) => x.tie && i < 2)) {
        if (
          !confirm(
            "Bảng " +
              g +
              " có đội bằng mọi tiêu chí. Bốc thăm ngẫu nhiên các đội đồng hạng ngay?",
          )
        )
          return;
        let rr = q.rows;
        let ids = rr.map((x) => x.id);
        for (let i = 0; i < rr.length; ) {
          if (!rr[i].tie) {
            i++;
            continue;
          }
          let j = i + 1;
          while (j < rr.length && rr[j].tieKey === rr[i].tieKey) j++;
          ids.splice(i, j - i, ...E.shuffle(ids.slice(i, j)));
          i = j;
        }
        manual[g] = ids;
      }
    }
    next.matches = E.bracket(s, manual);
    next.tieDraws = manual;
    await save(next);
    tab = "bracket";
    render();
  } else if (a === "reset") {
    if (confirm("Xóa toàn bộ dữ liệu giải, không thể hoàn tác?"))
      await save(E.fresh());
  } else if (a === "demo") {
    if (!confirm("Thay dữ liệu hiện tại bằng mẫu 32 VĐV?")) return;
    let ps = E.LEVELS.flatMap((g) =>
      Array.from({ length: g === "B" ? 16 : 8 }, (_, i) => ({
        id: E.id(),
        name: `VĐV ${g}${String(i + 1).padStart(2, "0")}`,
        level: g,
      })),
    );
    let d = E.draw(ps);
    for (let [i, m] of d.matches.entries())
      if (i % 4 !== 0)
        m.sets = [i % 2 ? [21, 12 + (i % 7)] : [14 + (i % 6), 21]];
    await save(d);
    tab = "standings";
    render();
  } else if (a === "export") {
    let url = URL.createObjectURL(
      new Blob([JSON.stringify(s, null, 2)], { type: "application/json" }),
    );
    let el = document.createElement("a");
    el.href = url;
    el.download = "mamnon-tournament.json";
    el.click();
    URL.revokeObjectURL(url);
  }
}
document.addEventListener("click", async (e) => {
  let b = e.target.closest("button");
  if (!b || b.disabled || busy) return;
  try {
    if (b.dataset.tab) {
      tab = b.dataset.tab;
      if (tab === "rules") history.replaceState(null, "", "#rules");
      else if (location.hash === "#rules")
        history.replaceState(null, "", location.pathname + location.search);
      render();
      return;
    }
    if (!admin || !ready) return;
    if (b.dataset.editTeam) {
      editTeam(b.dataset.editTeam);
      return;
    }
    if (b.dataset.withdraw) {
      let undo = (s.withdrawn || []).includes(b.dataset.withdraw);
      if (
        confirm(
          undo
            ? "Khôi phục đội và các tỷ số đã lưu?"
            : "Xác nhận đội bỏ giải? Toàn bộ kết quả vòng bảng của đội bị loại khỏi xếp hạng.",
        )
      )
        await save(E.withdraw(copy(s), b.dataset.withdraw, undo));
      return;
    }
    if (b.dataset.act) await act(b.dataset.act);
    if (b.dataset.score) editScore(b.dataset.score);
    if (b.dataset.remove && confirm("Xóa VĐV này?")) {
      let next = copy(s);
      next.players = next.players.filter((p) => p.id !== b.dataset.remove);
      await save(next);
    }
    if (b.dataset.edit) {
      let p = person(b.dataset.edit);
      modal(
        "Sửa VĐV",
        `<label>Tên</label>
          <input id="editName" required maxlength="100" value="${esc(p.name)}">
          <label>Trình</label>
          <select id="editLevel">${E.LEVELS.map((g) => `<option ${g === p.level ? "selected" : ""}>${g}</option>`).join("")}</select>`,
        async () => {
          let next = copy(s),
            n = next.players.find((x) => x.id === p.id),
            name = $("editName").value.trim();
          if (
            !name ||
            next.players.some(
              (x) =>
                x.id !== p.id && x.name.toLowerCase() === name.toLowerCase(),
            )
          )
            throw Error("Tên trống hoặc bị trùng.");
          n.name = name;
          n.level = $("editLevel").value;
          await save(next);
        },
      );
    }
  } catch (e) {
    notify(e.message || String(e));
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "filter") {
    filter = e.target.value;
    render();
  }
  if (e.target.id === "matchFilter") {
    matchFilter = e.target.value;
    render();
  }
});
render();
(async () => {
  if (cloud) {
    if (!db) {
      notify("Không tải được Supabase SDK. Kiểm tra mạng.");
      return;
    }
    await load(true);
    await checkAdmin();
    setInterval(() => load().catch((e) => notify(e.message)), 5000);
  } else {
    try {
      let saved = localStorage.getItem("mamnon-demo-v1");
      if (saved) s = E.upgrade(JSON.parse(saved));
    } catch (e) {
      notify("Dữ liệu demo cũ không đọc được.");
    }
    ready = true;
    render();
    notify(
      "Đây là bản chạy thử local. Để chia sẻ công khai, kết nối Supabase theo README và deploy lên Vercel.",
    );
  }
})().catch((e) => notify(e.message));
