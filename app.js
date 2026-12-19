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
  return `<div class="team">${esc(t ? names(t) : "Chờ xác định")}${t ? `<small>${esc(t.name)}</small>` : ""}</div>`;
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
    [s.teams.length || s.entries.length, "Đội"],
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
    ["players", "Cặp vận động viên"],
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
        <h3>${groupLabel(g)}</h3><span class="tag ${q.complete ? "done" : ""}">${q.complete ? "Hoàn thành" : q.rows.length ? "Chưa hoàn thành" : "Chưa bốc thăm"}</span>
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
function groupLabel(g) {
  return `Bảng ${g} · Sân ${E.G.indexOf(g) + 1}`;
}
function matchLabel(m) {
  if (m.stage !== "group") return stage(m.stage) + " · " + m.id;
  const number = E.playingOrder(s).filter((x) => x.stage === "group" && x.group === m.group)
    .findIndex((x) => x.id === m.id) + 1;
  return `${groupLabel(m.group)} · Trận ${number} · Lượt ${m.round}`;
}
function matches() {
  let ms = E.playingOrder(s).filter(
    (m) =>
      (filter === "all" ||
        (filter === "ko" ? m.stage !== "group" : m.group === filter)) &&
      (matchFilter === "all" ||
        (matchFilter === "done" ? r(m).winner : !r(m).winner)),
  );
  return `<h2>Lịch & kết quả</h2>
    <div class="toolbar">
    <select id="filter">${[["all", "Tất cả các vòng"], ...E.G.map((g) => [g, groupLabel(g)]), ["ko", "Loại trực tiếp"]].map(([v, l]) => `<option value="${v}" ${v === filter ? "selected" : ""}>${l}</option>`).join("")}</select>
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
                return `<div class="matchfoot"><span>${matchLabel(m)}</span><span class="tag ${q.winner ? "done" : ""}">${m.void ? "Hủy kết quả" : m.forfeit ? "Xử thua" : q.winner ? "Kết thúc" : m.sets.length ? "Đang nhập" : "Chưa đấu"}</span>${admin && m.a && m.b && !m.void ? `<button class="outline" data-score="${m.id}">Nhập điểm</button>` : ""}</div>
              <div class="match">${m.pending ? `<strong>${m.pending}</strong>` : teamHTML(m.a)}<div class="score">${m.void ? "HỦY" : m.forfeit ? "WO" : m.sets.length ? (m.stage === "group" ? m.sets[0].join(" – ") : q.a + " – " + q.b) : "VS"}<small>${m.stage !== "group" ? m.sets.map((x) => x.join("–")).join(" / ") : q.winner ? "FT" : ""}</small>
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
  const roster = s.teams.length ? s.teams : s.entries;
  const editable = admin && !s.teams.length && !s.rosterLockedAt;
  const paired = new Set(roster.flatMap((entry) => entry.players));
  return `<h2>Danh sách cặp vận động viên</h2>
    <div class="panel scroll"><table><thead><tr><th>Đội</th><th>Vận động viên</th>${editable ? "<th>Thao tác</th>" : ""}</tr></thead>
    <tbody>${roster.map((entry, i) => `<tr>
      <td>${esc(entry.name || ("Đội " + String(i + 1).padStart(2, "0")))}</td>
      <td>${esc(names(entry))}</td>
      ${editable ? `<td><button class="outline" data-edit-entry="${esc(entry.id)}">Sửa</button>
        <button class="danger" data-remove-entry="${esc(entry.id)}">Xóa</button></td>` : ""}
    </tr>`).join("") || '<tr><td colspan="3" class="empty">Chưa có cặp đăng ký</td></tr>'}</tbody>
    </table></div>
    ${s.players.some((p) => !paired.has(p.id)) ? `<div class="panel">
      <h3>VĐV chưa có cặp</h3>
      <ul>${s.players.filter((p) => !paired.has(p.id)).map((p) => `<li>${esc(p.name)}
        ${editable ? `<button class="outline" data-remove-unpaired="${esc(p.id)}">Xóa</button>` : ""}</li>`).join("")}</ul>
    </div>` : ""}`;
}
function drawAudit() {
  const additions = ["B", "D"].filter(g => s["late" + g]);
  if (!s.rosterLockedAt) return "";
  return `<div class="panel">
    <h3>Biên bản bốc thăm</h3>
    <p>Chốt ${s.entries.length - additions.length} cặp lúc ${esc(new Date(s.rosterLockedAt).toLocaleString("vi-VN"))}. Đội được đánh số theo thứ tự trong danh sách cặp.</p>
    ${additions.map(g => `<p>BTC bổ sung Đội ${s.entries.findIndex(t => t.id === s["late" + g].id) + 1} vào bảng ${g} lúc ${esc(new Date(s["late" + g].at).toLocaleString("vi-VN"))}. Đội này gặp đội nghỉ ở mỗi lượt.</p>`).join("")}
    ${s.drawAt ? `<p>Mã bốc thăm: <b>${esc(s.seed)}</b>. Nguồn mã: ${esc(s.seedSource)}.</p>
      <p>Thuật toán: <code>${esc(s.drawMethod)}</code>. Danh sách chốt ban đầu và mã bốc thăm dùng để tạo lại lịch gốc.</p>
      <button class="outline" data-act="verify-draw">Kiểm chứng kết quả</button>`
      : '<p>Danh sách đã chốt. BTC sẽ nhập mã được chọn công khai trong buổi bốc thăm.</p>'}
    <button class="outline" data-act="export-audit">Tải biên bản JSON</button>
  </div>`;
}
function teams() {
  return `<h2>Danh sách đội</h2>
    <p class="sub">${s.drawAt ? "Bốc thăm: " + esc(new Date(s.drawAt).toLocaleString("vi-VN")) : "Chưa bốc thăm"}</p>
    ${drawAudit()}
    <div class="grid">${E.G.map(
      (g) =>
        `<div class="panel flush">
        <div class="panelhead">
        <h3>${groupLabel(g)}</h3>
        </div>
        <table>
        <tbody>${
          s.teams
            .filter((t) => t.group === g)
            .map(
              (t) =>
                `<tr>
                <td>${teamHTML(t.id)}</td>
                <td>${(s.withdrawn || []).includes(t.id) ? '<span class="tag">Bỏ giải</span>' : ""}${admin && !s.matches.some((m) => m.stage !== "group") ? ` <button class="outline" data-withdraw="${t.id}">${(s.withdrawn || []).includes(t.id) ? "Khôi phục" : "Bỏ giải"}</button>` : ""}</td>
                </tr>`,
            )
            .join("") || '<tr><td class="empty">Chưa có đội</td></tr>'
        }</tbody>
        </table>
        </div>`,
    ).join("")}</div>`;
}
function setEntry(next, names, entry) {
  if (names.length !== 2 || names.some((name) => !name || name.length > 100))
    throw Error("Nhập đúng hai tên, mỗi tên tối đa 100 ký tự.");
  const nameKey = (name) => name.normalize("NFC").toLocaleLowerCase("vi");
  if (nameKey(names[0]) === nameKey(names[1]))
    throw Error("Hai VĐV phải có tên khác nhau. Thêm biệt danh nếu trùng tên.");
  const assigned = new Set(next.entries.filter((x) => x.id !== entry?.id).flatMap((x) => x.players));
  const ids = names.map((name) => {
    const existing = next.players.find((p) => nameKey(p.name) === nameKey(name));
    if (existing && assigned.has(existing.id)) throw Error("VĐV đã có cặp: " + name);
    if (existing) {
      existing.name = name;
      return existing.id;
    }
    const id = E.id();
    next.players.push({ id, name });
    return id;
  });
  if (entry) {
    next.players = next.players.filter((p) => !entry.players.includes(p.id) || ids.includes(p.id));
    entry.players = ids;
  } else {
    next.entries.push({ id: E.id(), players: ids });
  }
}
function manage() {
  let locked = !!s.teams.length;
  return `<h2>Quản lý giải</h2>
    <p class="sub">${cloud ? "Các thay đổi được lưu trên Supabase và tự cập nhật tới người xem." : "Chế độ demo độc lập: dữ liệu chỉ lưu trên thiết bị này."}</p>
    <div class="grid">
    <div class="panel">
    <h3>Đăng ký cặp vận động viên</h3>
    ${E.canAdd(s, "D") ? `<h4>Bổ sung cặp thứ 4 vào bảng D</h4>
    <p>Thêm 3 trận, giữ nguyên các trận đã có.</p>
    <button data-act="add-d">Thêm Minh Chiến / Trà My vào bảng D</button>` : ""}
    ${E.canAdd(s, "B") ? `
    <label for="lateB">Bổ sung cặp thứ 4 vào bảng B</label>
    <input id="lateB" placeholder="Tên VĐV 1 / Tên VĐV 2">
    <p>Thêm 3 trận vào các lượt có đội nghỉ. Giữ nguyên các cặp đấu và tỷ số đã có.</p>
    <button data-act="add-b">Thêm vào bảng B</button>` : `
    <p>Mỗi dòng một cặp, phân cách hai tên bằng dấu /. Tên hiển thị được công khai.</p>
    <label for="bulk">Danh sách cặp</label>
    <textarea id="bulk" placeholder="Nguyễn Văn A / Trần Văn B&#10;Lê Văn C / Phạm Văn D" ${locked || s.rosterLockedAt ? "disabled" : ""}></textarea>
    <button data-act="add" ${locked || s.rosterLockedAt ? "disabled" : ""}>Thêm cặp</button>
    `}
    </div>
    <div class="panel">
    <h3>Bốc thăm bảng và lịch vòng bảng</h3>
    <p>Đã đăng ký <b>${s.entries.length || s.teams.length}</b> cặp. Cần ít nhất 14 cặp. Bốn bảng chênh nhau tối đa một đội.</p>
    ${s.rosterLockedAt ? `<p>Công bố danh sách đã chốt rồi nhờ người chứng kiến chọn mã ngẫu nhiên trực tiếp. Ghi nguồn mã vào biên bản.</p>
        <label for="seed">Mã bốc thăm (0–4.294.967.295)</label>
        <input id="seed" inputmode="numeric" maxlength="10">
        <button class="outline" data-act="random-seed">Tạo mã ngẫu nhiên</button>
        ${locked ? `<p>Mã lần trước: <b>${esc(s.seed)}</b>. Bốc thăm lại giữ nguyên danh sách cặp và xóa lịch, tỷ số, vòng loại trực tiếp cùng trạng thái bỏ giải sau khi xác nhận.</p>` : ""}
        <label for="seedSource">Nguồn mã bốc thăm</label>
        <input id="seedSource" maxlength="200" placeholder="Ví dụ: số do đại diện VĐV quay trực tiếp">
        <label for="cap">Điểm tối đa set 15 (BTC xác nhận trước giải)</label>
        <select id="cap">${[17, 21, 30].map((x) => `<option ${s.cap15 === x ? "selected" : ""}>${x}</option>`).join("")}</select>
        <p><button data-act="draw">${locked ? "Bốc thăm lại" : "Bốc thăm & tạo lịch"}</button></p>
        ${locked ? "" : '<button class="outline" data-act="unlock-roster">Mở lại danh sách</button>'}`
      : locked ? "" : '<button data-act="lock-roster">Chốt danh sách công khai</button>'}
    ${locked ? '<button class="danger" data-act="undraw">Hủy bốc thăm và toàn bộ tỷ số</button>' : ""}
    </div>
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
  let m = E.playingOrder(s).find((x) => x.id === id);
  if (m.pending) throw Error("Cần nhập kết quả trận đầu bảng D trước.");
  if (m.void) throw Error("Trận đã bị hủy do đội bỏ giải.");
  if (m.stage === "group" && s.matches.some((x) => x.stage !== "group"))
    throw Error(
      "Vòng bảng đã chốt. Hủy vòng loại trực tiếp trước khi sửa điểm vòng bảng.",
    );
  let v = version;
  modal(
    "Nhập tỷ số · " + matchLabel(m),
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
      if (n.group === "D") {
        const games = E.playingOrder(s).filter(x => x.group === "D");
        if (games.length === 3 && games[0].id === id && !games.some(x => x.void) &&
            games.slice(1).some(x => x.sets.length || x.forfeit) &&
            r(m).winner !== r(n).winner)
          throw Error("Hãy xóa kết quả các trận sau của bảng D trước khi đổi đội thắng trận đầu.");
      }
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
  if (a === "add-b" || a === "add-d") {
    const group = a === "add-d" ? "D" : "B";
    if (!E.canAdd(s, group)) return;
    if (!next.entries.length)
      next.entries = next.teams.map(({ id, players }) => ({ id, players }));
    const names = group === "D" ? ["Minh Chiến", "Trà My"] : $("lateB").value.split("/").map(name => name.trim());
    setEntry(next, names);
    E.addLate(next, group, new Date().toISOString());
    if (confirm("Thêm " + names.join(" / ") + " vào bảng " + group + " và công bố 3 trận mới?"))
      await save(next);
  } else if (a === "add") {
    if (s.teams.length || s.rosterLockedAt) return;
    const rows = $("bulk").value.split("\n").map((row) => row.trim()).filter(Boolean);
    if (!rows.length) throw Error("Chưa nhập cặp vận động viên.");
    rows.forEach((row, index) => {
      try {
        setEntry(next, row.split("/").map((name) => name.trim()));
      } catch (error) {
        throw Error("Dòng " + (index + 1) + ": " + error.message);
      }
    });
    await save(next);
  } else if (a === "lock-roster") {
    if (s.teams.length || s.rosterLockedAt) return;
    E.validateRoster(s.players, s.entries);
    if (s.entries.length > 16 && !confirm("Vượt 16 đội. BTC đã phê duyệt điều chỉnh quy mô?"))
      return;
    next.rosterLockedAt = new Date().toISOString();
    await save(next);
  } else if (a === "unlock-roster") {
    if (s.teams.length || !confirm("Mở lại danh sách? Cần chốt và công bố lại trước khi chọn mã.")) return;
    delete next.rosterLockedAt;
    await save(next);
  } else if (a === "random-seed") {
    const code = new Uint32Array(1);
    do {
      crypto.getRandomValues(code);
    } while (code[0] === s.seed);
    $("seed").value = String(code[0]);
    $("seedSource").value = "Trình duyệt tạo ngẫu nhiên bằng Web Crypto";
    $("seed").oninput = () => {
      $("seedSource").value = "";
      $("seed").oninput = null;
    };
  } else if (a === "draw") {
    if (!s.rosterLockedAt) return;
    const code = $("seed").value.trim();
    const seedSource = $("seedSource").value.trim();
    if (!/^\d{1,10}$/.test(code)) throw Error("Nhập mã bốc thăm bằng chữ số.");
    if (!seedSource) throw Error("Nhập nguồn mã bốc thăm.");
    const result = E.draw(s.players, s.entries, Number(code), Number($("cap").value));
    if (s.teams.length && Number(code) === s.seed)
      throw Error("Hãy nhập mã khác để bốc thăm lại.");
    const warning = s.teams.length
      ? "Bốc thăm lại sẽ thay bảng, lịch và xóa toàn bộ tỷ số, vòng loại trực tiếp và trạng thái bỏ giải. Giữ nguyên danh sách đã chốt.\n"
      : "";
    if (!confirm(warning + "Công bố kết quả bốc thăm với mã " + code + "?")) return;
    await save({ ...result, seedSource, rosterLockedAt: s.rosterLockedAt, drawAt: new Date().toISOString() });
    filter = matchFilter = "all";
    tab = "teams";
    render();
  } else if (a === "undraw") {
    if (confirm("Hủy bảng, lịch và toàn bộ tỷ số? Danh sách cặp được giữ lại để chốt lại.")) {
      const entries = s.entries.length ? s.entries : s.teams.map(({ id, players }) => ({ id, players }));
      await save({ ...E.fresh(), players: s.players, entries, cap15: s.cap15 });
    }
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
    const demo = E.fresh();
    for (let i = 1; i <= 16; i++) setEntry(demo, [`VĐV ${i}A`, `VĐV ${i}B`]);
    const d = E.draw(demo.players, demo.entries, 20261217);
    d.rosterLockedAt = d.drawAt = new Date().toISOString();
    d.seedSource = "Mã cố định của dữ liệu mẫu";
    for (let [i, m] of d.matches.entries())
      if (i % 4 !== 0)
        m.sets = [i % 2 ? [21, 12 + (i % 7)] : [14 + (i % 6), 21]];
    await save(d);
    tab = "standings";
    render();
  } else if (a === "verify-draw") {
    notify(E.verifyDraw(s) ? "Khớp kết quả chia bảng và toàn bộ lịch vòng bảng." : "Kết quả hiện tại không khớp với biên bản bốc thăm.");
  } else if (a === "export" || a === "export-audit") {
    const audit = a === "export-audit";
    const { players, entries, teams, matches, rosterLockedAt, drawAt, seed, seedSource, drawMethod } = s;
    const data = audit ? {
      players: players.map(({ id, name }) => ({ id, name })),
      entries, rosterLockedAt, drawAt, seed, seedSource, drawMethod, lateB: s.lateB, lateD: s.lateD,
      teams: teams.map(({ id, players, group }) => ({ id, players, group })),
      matches: matches.filter((m) => m.stage === "group")
        .map(({ id, stage, group, round, a, b }) => ({ id, stage, group, round, a, b })),
    } : s;
    let url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    let el = document.createElement("a");
    el.href = url;
    el.download = audit ? "mamnon-bien-ban-boc-tham.json" : "mamnon-tournament.json";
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
    if (["verify-draw", "export-audit"].includes(b.dataset.act) && ready) {
      await act(b.dataset.act);
      return;
    }
    if (!admin || !ready) return;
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
    if (s.teams.length || s.rosterLockedAt) return;
    if (b.dataset.removeEntry && confirm("Xóa cặp vận động viên này?")) {
      const next = copy(s);
      const entry = next.entries.find((x) => x.id === b.dataset.removeEntry);
      next.entries = next.entries.filter((x) => x.id !== entry.id);
      next.players = next.players.filter((p) => !entry.players.includes(p.id));
      await save(next);
    }
    if (b.dataset.removeUnpaired && confirm("Xóa VĐV chưa có cặp này?")) {
      const next = copy(s);
      next.players = next.players.filter((p) => p.id !== b.dataset.removeUnpaired);
      await save(next);
    }
    if (b.dataset.editEntry) {
      const entry = s.entries.find((x) => x.id === b.dataset.editEntry);
      modal("Sửa cặp vận động viên", entry.players.map((id, i) => `
        <label for="member-${i}">VĐV ${i + 1}</label>
        <input id="member-${i}" required maxlength="100" value="${esc(person(id).name)}">
      `).join(""), async () => {
        const next = copy(s);
        setEntry(next, entry.players.map((_, i) => $(`member-${i}`).value.trim()),
          next.entries.find((x) => x.id === entry.id));
        await save(next);
      });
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
