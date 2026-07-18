const { invoke } = window.__TAURI__.core;

const CATEGORIES = [
  { key: "全部", emoji: "📮" },
  { key: "漫画", emoji: "📚" },
  { key: "映画・ドラマ", emoji: "🎬" },
  { key: "本", emoji: "📖" },
  { key: "料理", emoji: "🍳" },
  { key: "おでかけ", emoji: "🚗" },
  { key: "アプリ・開発", emoji: "💻" },
  { key: "仕事", emoji: "💼" },
  { key: "その他", emoji: "🎁" },
];
const STATUSES = ["未着手", "やってみる", "大好き", "合わんかった"];

let proposals = [];
let activeCat = "全部";
let activeStatus = null; // null = 全部
let query = "";
let currentId = null;

const $ = (sel) => document.querySelector(sel);

// ── データ読み込み ──────────────────────────
async function reload() {
  proposals = await invoke("list_proposals");
  render();
}

// ── 描画 ──────────────────────────
function catEmoji(cat) {
  const c = CATEGORIES.find((c) => c.key === cat);
  return c ? c.emoji : "🎁";
}

function filtered() {
  return proposals.filter((p) => {
    if (activeCat !== "全部" && p.category !== activeCat) return false;
    if (activeStatus && p.status !== activeStatus) return false;
    if (query) {
      const q = query.toLowerCase();
      const hay = (p.title + " " + p.body + " " + p.tags.join(" ")).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function render() {
  // サイドバー：カテゴリ
  const catList = $("#cat-list");
  catList.innerHTML = "";
  for (const c of CATEGORIES) {
    const count =
      c.key === "全部"
        ? proposals.length
        : proposals.filter((p) => p.category === c.key).length;
    const div = document.createElement("div");
    div.className = "cat-item" + (activeCat === c.key ? " active" : "");
    div.innerHTML = `<span>${c.emoji}</span><span>${c.key}</span><span class="count">${count}</span>`;
    div.onclick = () => { activeCat = c.key; render(); };
    catList.appendChild(div);
  }

  // サイドバー：ステータスチップ
  const chips = $("#status-chips");
  chips.innerHTML = "";
  for (const s of ["全部", ...STATUSES]) {
    const chip = document.createElement("span");
    const isActive = s === "全部" ? activeStatus === null : activeStatus === s;
    chip.className = "chip" + (isActive ? " active" : "");
    chip.textContent = s;
    chip.onclick = () => { activeStatus = s === "全部" ? null : s; render(); };
    chips.appendChild(chip);
  }

  // カード
  const cards = $("#cards");
  cards.innerHTML = "";
  const list = filtered();
  $("#empty").classList.toggle("hidden", list.length > 0);
  for (const p of list) {
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <div class="card-top">
        <span class="cat-badge">${catEmoji(p.category)} ${esc(p.category)}</span>
        <span class="card-date">${esc(p.date)}</span>
      </div>
      <div class="card-title">${esc(p.title)}</div>
      <div class="card-excerpt">${esc(p.body.replace(/\*\*/g, "").slice(0, 140))}</div>
      <span class="status-badge st-${esc(p.status)}">${esc(p.status)}</span>`;
    card.onclick = () => openDetail(p.id);
    cards.appendChild(card);
  }
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}

// **太字** だけ効かせる簡易レンダラ（エスケープ後に適用）
function mdLite(s) {
  return esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}

// ── 詳細モーダル ──────────────────────────
function openDetail(id) {
  const p = proposals.find((x) => x.id === id);
  if (!p) return;
  currentId = id;
  $("#detail-cat").textContent = `${catEmoji(p.category)} ${p.category}`;
  $("#detail-title").textContent = p.title;
  $("#detail-meta").innerHTML = [
    p.date && `📅 ${esc(p.date)}`,
    p.source && `✉️ ${esc(p.source)}`,
    p.tags.length && `🏷 ${esc(p.tags.join(" / "))}`,
  ].filter(Boolean).join("<span></span>");
  $("#detail-body").innerHTML = mdLite(p.body);

  const row = $("#detail-status-row");
  row.innerHTML = "";
  for (const s of STATUSES) {
    const chip = document.createElement("span");
    chip.className = "chip" + (p.status === s ? " active" : "");
    chip.textContent = s;
    chip.onclick = async () => {
      await invoke("set_status", { id, status: s, today: todayStr() });
      await reload();
      openDetail(id);
    };
    row.appendChild(chip);
  }
  $("#detail-modal").classList.remove("hidden");
}

$("#delete-btn").onclick = async () => {
  if (!currentId) return;
  if (!confirm("この提案を削除する？")) return;
  await invoke("delete_proposal", { id: currentId });
  currentId = null;
  $("#detail-modal").classList.add("hidden");
  await reload();
};

// ── 追加モーダル ──────────────────────────
$("#add-btn").onclick = () => {
  const sel = $("#f-category");
  sel.innerHTML = CATEGORIES.slice(1)
    .map((c) => `<option value="${c.key}">${c.emoji} ${c.key}</option>`)
    .join("");
  $("#f-title").value = "";
  $("#f-tags").value = "";
  $("#f-body").value = "";
  $("#add-modal").classList.remove("hidden");
  $("#f-title").focus();
};

$("#save-btn").onclick = async () => {
  const title = $("#f-title").value.trim();
  if (!title) { alert("タイトル入れてな！"); return; }
  const today = new Date().toISOString().slice(0, 10);
  const slug = title
    .replace(/[^\p{Letter}\p{Number}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "proposal";
  const id = `${today}-${slug}-${Date.now().toString(36).slice(-4)}`;
  await invoke("save_proposal", {
    proposal: {
      id,
      title,
      category: $("#f-category").value,
      status: "未着手",
      date: today,
      source: $("#f-source").value.trim(),
      tags: $("#f-tags").value.split(",").map((t) => t.trim()).filter(Boolean),
      body: $("#f-body").value.trim(),
    },
  });
  $("#add-modal").classList.add("hidden");
  await reload();
};

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

// ── くろみに相談 ──────────────────────────
$("#ask-btn").onclick = () => {
  $("#ask-modal").classList.remove("hidden");
  $("#ask-input").focus();
};

$("#ask-send").onclick = async () => {
  const input = $("#ask-input").value.trim();
  if (!input) { alert("なんか書いてな！"); return; }
  const btn = $("#ask-send");
  const status = $("#ask-status");
  btn.disabled = true;
  status.textContent = "くろみが考え中…🤔（1〜2分かかることあるで）";
  $("#ask-answer").classList.add("hidden");
  try {
    const res = await invoke("ask_kuromi", { input, today: todayStr() });
    $("#ask-answer").innerHTML = mdLite(res.answer);
    $("#ask-answer").classList.remove("hidden");
    status.textContent = res.saved > 0 ? `📮 提案${res.saved}件をポストに投函したで！` : "";
    if (res.saved > 0) await reload();
  } catch (e) {
    status.textContent = "";
    alert("エラー: " + e);
  } finally {
    btn.disabled = false;
  }
};

// ── プロファイル ──────────────────────────
$("#profile-btn").onclick = async () => {
  try {
    const text = await invoke("get_profile");
    $("#profile-body").innerHTML = mdLite(text);
    $("#profile-modal").classList.remove("hidden");
  } catch (e) {
    alert("エラー: " + e);
  }
};

$("#profile-update-btn").onclick = async () => {
  if (!confirm("選別フィードバックをプロファイルに焼き込む？（claudeを1回呼ぶで）")) return;
  const btn = $("#profile-update-btn");
  const orig = btn.textContent;
  btn.disabled = true;
  btn.textContent = "🔄 更新中…";
  try {
    const msg = await invoke("update_profile", { today: todayStr() });
    alert(msg);
  } catch (e) {
    alert(e);
  } finally {
    btn.disabled = false;
    btn.textContent = orig;
  }
};

// ── メモリモーダル ──────────────────────────
$("#memory-btn").onclick = async () => {
  const list = await invoke("list_memories");
  const box = $("#memory-list");
  box.innerHTML = "";
  for (const m of list) {
    const item = document.createElement("div");
    item.className = "mem-item";
    item.innerHTML = `
      <div class="mem-head">
        ${m.mtype ? `<span class="mem-type">${esc(m.mtype)}</span>` : ""}
        <span class="mem-name">${esc(m.name)}</span>
      </div>
      <div class="mem-desc">${esc(m.description)}</div>
      <div class="mem-body hidden">${mdLite(m.body)}</div>`;
    item.onclick = () => item.querySelector(".mem-body").classList.toggle("hidden");
    box.appendChild(item);
  }
  $("#memory-modal").classList.remove("hidden");
};

// ── 共通 ──────────────────────────
document.querySelectorAll("[data-close]").forEach((b) => {
  b.onclick = () => b.closest(".modal").classList.add("hidden");
});
document.querySelectorAll(".modal").forEach((m) => {
  m.addEventListener("click", (e) => { if (e.target === m) m.classList.add("hidden"); });
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") document.querySelectorAll(".modal").forEach((m) => m.classList.add("hidden"));
});
$("#search").addEventListener("input", (e) => { query = e.target.value.trim(); render(); });

reload();
