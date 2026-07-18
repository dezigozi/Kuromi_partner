const { invoke } = window.__TAURI__?.core ?? {
  invoke: async () => { throw "Tauri外では動かへんで"; },
};

// ── くろみちゃん（デザインハンドオフ由来のSVGキャラ） ──────────
function kuromiMarkup() {
  return `
  <div class="k-float">
    <svg viewBox="0 0 440 460" style="overflow:visible;">
      <defs>
        <radialGradient id="k-hood" cx="42%" cy="34%" r="72%">
          <stop offset="0%" stop-color="#4a3a63"/><stop offset="60%" stop-color="#2c2140"/><stop offset="100%" stop-color="#1c1430"/>
        </radialGradient>
        <radialGradient id="k-face" cx="50%" cy="45%" r="60%">
          <stop offset="0%" stop-color="#fff7fb"/><stop offset="100%" stop-color="#f3e4ef"/>
        </radialGradient>
        <radialGradient id="k-cheek" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#ff9ecf"/><stop offset="100%" stop-color="#ff9ecf" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <path class="k-sparkle s1" fill="#ffd9f2" transform="translate(6,50) scale(1.0)" d="M12 0l2.5 9.5L24 12l-9.5 2.5L12 24l-2.5-9.5L0 12l9.5-2.5z"/>
      <path class="k-sparkle s2" fill="#c9a6ff" transform="translate(400,110) scale(0.7)" d="M12 0l2.5 9.5L24 12l-9.5 2.5L12 24l-2.5-9.5L0 12l9.5-2.5z"/>
      <path class="k-sparkle s3" fill="#ff9ed6" transform="translate(380,400) scale(0.85)" d="M12 0l2.5 9.5L24 12l-9.5 2.5L12 24l-2.5-9.5L0 12l9.5-2.5z"/>
      <g class="k-tail">
        <path d="M338 330 C 392 322, 424 348, 416 392 C 412 414, 392 420, 388 402 C 384 388, 400 386, 402 376 C 406 356, 372 350, 344 356 Z" fill="#2c2140"/>
        <path d="M416 392 l 20 -6 l -6 20 l -18 -2 Z" fill="#ff7ec4"/>
      </g>
      <path d="M112 350 C 96 440, 150 452, 220 452 C 290 452, 344 440, 328 350 Z" fill="url(#k-hood)"/>
      <ellipse cx="220" cy="352" rx="120" ry="40" fill="#ff7ec4"/>
      <ellipse cx="220" cy="348" rx="120" ry="34" fill="#231834"/>
      <g>
        <path d="M112 150 C 84 70, 96 34, 120 40 C 150 48, 170 108, 176 150 Z" fill="url(#k-hood)"/>
        <path d="M124 120 C 112 78, 118 58, 128 62 C 144 70, 152 104, 154 132 Z" fill="#ff8ecb"/>
      </g>
      <g>
        <path d="M328 150 C 356 70, 344 34, 320 40 C 290 48, 270 108, 264 150 Z" fill="url(#k-hood)"/>
        <path d="M316 120 C 328 78, 322 58, 312 62 C 296 70, 288 104, 286 132 Z" fill="#ff8ecb"/>
      </g>
      <path d="M70 232 C 70 118, 148 70, 220 70 C 292 70, 370 118, 370 232 C 370 320, 300 372, 220 372 C 140 372, 70 320, 70 232 Z" fill="url(#k-hood)"/>
      <ellipse cx="220" cy="236" rx="118" ry="112" fill="url(#k-face)"/>
      <ellipse cx="150" cy="262" rx="26" ry="16" fill="url(#k-cheek)"/>
      <ellipse cx="290" cy="262" rx="26" ry="16" fill="url(#k-cheek)"/>
      <g class="k-blink">
        <ellipse cx="178" cy="232" rx="17" ry="22" fill="#241a35"/>
        <circle cx="184" cy="224" r="5.5" fill="#fff"/>
        <circle cx="174" cy="238" r="3" fill="#ff9ed6"/>
      </g>
      <path d="M244 234 C 254 224, 274 224, 284 234" fill="none" stroke="#241a35" stroke-width="7" stroke-linecap="round"/>
      <path class="k-mouth-closed" d="M196 288 C 214 306, 250 306, 268 286" fill="none" stroke="#241a35" stroke-width="7" stroke-linecap="round"/>
      <ellipse class="k-mouth-open" cx="232" cy="295" rx="22" ry="16" fill="#241a35"/>
      <ellipse class="k-mouth-open" cx="232" cy="300" rx="12" ry="7" fill="#ff8ecb"/>
    </svg>
  </div>`;
}

function setKuromiMode(holder, mode) {
  holder.classList.remove("talking", "thinking");
  if (mode) holder.classList.add(mode);
}

// YouTubeロゴ風アイコン（赤い角丸＋白い再生三角）。カテゴリのアイコンとして絵文字の代わりに使う
const YT_GLYPH =
  '<svg class="yt-glyph" viewBox="0 0 28 20" width="17" height="13" aria-hidden="true">' +
  '<rect x="0.5" y="0.5" width="27" height="19" rx="5.5" fill="#FF0000"/>' +
  '<path d="M11 5.5 L20 10 L11 14.5 Z" fill="#fff"/></svg>';
// Netflixロゴ風アイコン（赤い「N」）。映画・ドラマカテゴリのアイコンに使う
const NF_GLYPH =
  '<svg class="nf-glyph" viewBox="0 0 100 104" width="13" height="14" aria-hidden="true">' +
  '<path d="M4 2 h20 v100 h-20 Z M76 2 h20 v100 h-20 Z M4 2 L24 2 L96 102 L76 102 Z" fill="#E50914"/></svg>';
// 麦わら帽子アイコン（漫画＝冒険少年漫画の象徴）。漫画カテゴリのアイコンに使う
const MANGA_GLYPH =
  '<svg class="mg-glyph" viewBox="0 0 32 24" width="18" height="14" aria-hidden="true">' +
  '<ellipse cx="16" cy="16.5" rx="14.5" ry="4.6" fill="#F2C14E" stroke="#7a4a1e" stroke-width="1"/>' +
  '<path d="M5.5 16 Q5 4.5 16 4.5 Q27 4.5 26.5 16 Z" fill="#F2C14E" stroke="#7a4a1e" stroke-width="1" stroke-linejoin="round"/>' +
  '<path d="M6 14.5 Q16 17.5 26 14.5 L26 12 Q16 15 6 12 Z" fill="#E23B33" stroke="#7a4a1e" stroke-width="0.8" stroke-linejoin="round"/>' +
  '</svg>';
function catIcon(cat) {
  if (cat === "YouTube") return YT_GLYPH;
  if (cat === "映画・ドラマ") return NF_GLYPH;
  if (cat === "漫画") return MANGA_GLYPH;
  return catEmoji(cat);
}

const CATEGORIES = [
  { key: "全部", emoji: "📮" },
  { key: "漫画", emoji: "📚" },
  { key: "映画・ドラマ", emoji: "🎬" },
  { key: "YouTube", emoji: "▶️" },
  { key: "本", emoji: "📖" },
  { key: "料理", emoji: "🍳" },
  { key: "おでかけ", emoji: "🚗" },
  { key: "アプリ・開発", emoji: "💻" },
  { key: "仕事", emoji: "💼" },
  { key: "その他", emoji: "🎁" },
];
const STATUSES = ["新着", "未着手", "やってみる", "大好き", "合わんかった"];
const DONE = ["大好き", "合わんかった"];
const FILTER_CHIPS = ["全部", "新着", "未着手", "やってみる", "✅ 済み"];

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
    if (activeStatus === null) {
      if (DONE.includes(p.status)) return false; // 済みはデフォルト非表示
    } else if (activeStatus === "✅ 済み") {
      if (!DONE.includes(p.status)) return false;
    } else if (p.status !== activeStatus) {
      return false;
    }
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
  const statusMatch = (p) =>
    activeStatus === null ? !DONE.includes(p.status)
    : activeStatus === "✅ 済み" ? DONE.includes(p.status)
    : p.status === activeStatus;
  for (const c of CATEGORIES) {
    const count = proposals.filter(
      (p) => (c.key === "全部" || p.category === c.key) && statusMatch(p)
    ).length;
    const div = document.createElement("div");
    div.className = "cat-item" + (activeCat === c.key ? " active" : "");
    div.innerHTML = `<span>${catIcon(c.key)}</span><span>${c.key}</span><span class="count">${count}</span>`;
    div.onclick = () => { activeCat = c.key; render(); };
    catList.appendChild(div);
  }

  // サイドバー：ステータスチップ
  const chips = $("#status-chips");
  chips.innerHTML = "";
  for (const s of FILTER_CHIPS) {
    const chip = document.createElement("span");
    const isActive = s === "全部" ? activeStatus === null : activeStatus === s;
    chip.className = "chip" + (isActive ? " active" : "");
    chip.textContent = s === "✅ 済み"
      ? `✅ 済み（${proposals.filter((p) => DONE.includes(p.status)).length}）`
      : s;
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
        <span class="cat-badge">${catIcon(p.category)} ${esc(p.category)}</span>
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
  $("#detail-cat").innerHTML = `${catIcon(p.category)} ${esc(p.category)}`;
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
      status: "新着",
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
$("#ask-kuromi").innerHTML = kuromiMarkup();

function openAsk() {
  $("#ask-modal").classList.remove("hidden");
  $("#ask-input").focus();
}
$("#ask-btn").onclick = openAsk;

// ── 画面上部をお散歩するくろみちゃん ──────────────────────────
const walker = document.createElement("div");
walker.id = "walk-kuromi";
walker.className = "kuromi-holder";
walker.title = "くろみに相談する";
walker.innerHTML = kuromiMarkup();
document.body.appendChild(walker);
walker.onclick = openAsk;

let wx = 120;
let wdir = 1;
let wpause = false;
setInterval(() => {
  // ときどき立ち止まってふわふわする
  wpause = Math.random() < 0.35;
  walker.classList.toggle("paused", wpause);
}, 3500);

let wlast = performance.now();
function walkStep(t) {
  const dt = Math.min((t - wlast) / 1000, 0.1);
  wlast = t;
  if (!wpause) {
    wx += wdir * 26 * dt;
    const max = window.innerWidth - 84;
    if (wx >= max) { wx = max; wdir = -1; }
    if (wx <= 6) { wx = 6; wdir = 1; }
    walker.style.transform = `translateX(${wx}px)`;
    walker.classList.toggle("flip", wdir < 0);
  }
  requestAnimationFrame(walkStep);
}
requestAnimationFrame(walkStep);

$("#ask-send").onclick = async () => {
  const input = $("#ask-input").value.trim();
  if (!input) { alert("なんか書いてな！"); return; }
  const btn = $("#ask-send");
  const status = $("#ask-status");
  const kuromi = $("#ask-kuromi");
  const bubble = $("#ask-bubble");
  btn.disabled = true;
  status.textContent = "";
  setKuromiMode(kuromi, "thinking");
  bubble.innerHTML = 'うーん、考え中や…<span class="dots"><span>.</span><span>.</span><span>.</span></span><br><small>（1〜2分かかることあるで）</small>';
  $("#ask-answer").classList.add("hidden");
  try {
    const res = await invoke("ask_kuromi", { input, today: todayStr() });
    setKuromiMode(kuromi, "talking");
    bubble.textContent = res.saved > 0
      ? `答え書いたで！ついでに提案${res.saved}件、ポストに投函しといたわ📮`
      : "答え書いたで！下見てな👇";
    $("#ask-answer").innerHTML = mdLite(res.answer);
    $("#ask-answer").classList.remove("hidden");
    status.textContent = res.saved > 0 ? `📮 提案${res.saved}件をポストに投函したで！` : "";
    if (res.saved > 0) await reload();
    setTimeout(() => setKuromiMode(kuromi, null), 4000);
  } catch (e) {
    setKuromiMode(kuromi, null);
    bubble.textContent = "ごめん、エラー出てもうた…もっかい試してな🙏";
    alert("エラー: " + e);
  } finally {
    btn.disabled = false;
  }
};

// ── 設定メニュー ──────────────────────────
$("#settings-btn").onclick = (e) => {
  e.stopPropagation();
  $("#settings-menu").classList.toggle("hidden");
};
document.addEventListener("click", (e) => {
  if (!e.target.closest("#settings-wrap")) $("#settings-menu").classList.add("hidden");
});
document.querySelectorAll("#settings-menu button").forEach((b) => {
  b.addEventListener("click", () => $("#settings-menu").classList.add("hidden"));
});

// ── エンジン（バックエンド）切り替え ──────────────────────────
function reflectBackend(b) {
  const isCodex = b === "codex";
  // Codexはモデル/エフォート指定が効かへんので薄く見せる
  $("#model-label").style.opacity = isCodex ? "0.4" : "1";
  $("#effort-label").style.opacity = isCodex ? "0.4" : "1";
  $("#model-select").disabled = isCodex;
  $("#effort-select").disabled = isCodex;
  $("#ask-model").disabled = isCodex;
}
async function loadBackend() {
  try {
    const b = await invoke("get_backend");
    $("#backend-select").value = b;
    reflectBackend(b);
  } catch {}
}
$("#backend-select").onchange = async (e) => {
  await invoke("set_backend", { backend: e.target.value });
  reflectBackend(e.target.value);
};
loadBackend();

// ── モデル切り替え ──────────────────────────
const askModelSel = $("#ask-model");
askModelSel.innerHTML = $("#model-select").innerHTML;

async function loadModel() {
  try {
    const m = await invoke("get_model");
    $("#model-select").value = m;
    askModelSel.value = m;
  } catch {}
}
async function changeModel(m) {
  await invoke("set_model", { model: m });
  $("#model-select").value = m;
  askModelSel.value = m;
}
$("#model-select").onchange = (e) => changeModel(e.target.value);
askModelSel.onchange = (e) => changeModel(e.target.value);
loadModel();

// ── エフォート（がんばり度）切り替え ──────────────────────────
async function loadEffort() {
  try {
    $("#effort-select").value = await invoke("get_effort");
  } catch {}
}
$("#effort-select").onchange = async (e) => {
  await invoke("set_effort", { effort: e.target.value });
};
loadEffort();

// ── 課金・使用量の最新情報 ──────────────────────────
async function runNewsCheck() {
  const body = $("#news-body");
  body.innerHTML = '<p class="hint">くろみがWebを調べとるで…🔍（30秒〜1分くらいかかるで）</p>';
  try {
    const res = await invoke("check_billing_news", { today: todayStr() });
    body.innerHTML = mdLite(res) +
      '<div style="margin-top:16px"><button class="ghost" data-news-recheck>🔄 もう一回調べる</button></div>';
  } catch (e) {
    body.innerHTML = '<p class="hint">ごめん、調べるの失敗してもうた…🙏<br>' + esc(String(e)) +
      '</p><button class="primary" data-news-recheck>🔍 もう一回試す</button>';
  }
}
$("#news-btn").onclick = () => $("#news-modal").classList.remove("hidden");
$("#news-body").addEventListener("click", (e) => {
  if (e.target.id === "news-check" || e.target.hasAttribute("data-news-recheck")) {
    runNewsCheck();
  }
});

// ── アプリ再起動 ──────────────────────────
$("#restart-btn").onclick = async () => {
  if (!confirm("くろみポストを再起動する？")) return;
  try {
    await invoke("restart_app");
  } catch (e) {
    alert("再起動に失敗してもうた…🙏\n" + e);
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
