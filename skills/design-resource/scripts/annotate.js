/* Design review annotation overlay — drop-in, framework-free, default OFF.
 * Usage: copy next to the prototype and add <script src="annotate.js" defer></script>.
 * Toggle: the "批注" pill (bottom-left) or Alt+Shift+A. Hidden when window.__DESIGN_CAPTURE__ or ?capture.
 * Notes persist in localStorage per location.pathname; "复制 Markdown" exports them for the agent. */
(function () {
  "use strict";
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.__DESIGN_CAPTURE__ || /[?&]capture(=|&|$)/.test(location.search)) return;
  if (window.__designAnnotate) return;

  var KEY = "design-annotate:" + location.pathname;
  var LEVELS = [["A", "硬伤"], ["B", "提纯"], ["Q", "疑问"]];
  var CATS = ["逻辑", "布局", "视觉", "文案", "动效", "其他"];
  var on = false;
  var notes = load();
  var hoverEl = null;
  var form = null; // { el, editing }
  var host, root, ui = {};

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || "[]") || []; } catch (e) { return []; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(notes)); } catch (e) {}
  }

  function cssPath(el) {
    if (!el || el.nodeType !== 1) return "";
    var parts = [];
    var cur = el;
    while (cur && cur.nodeType === 1 && parts.length < 5) {
      if (cur.id && /^[A-Za-z][\w-]*$/.test(cur.id)) { parts.unshift("#" + cur.id); break; }
      var tag = cur.tagName.toLowerCase();
      if (tag === "html" || tag === "body") { if (!parts.length) parts.unshift(tag); break; }
      var s = tag;
      var cls = Array.prototype.filter.call(cur.classList, function (c) { return /^[A-Za-z_][\w-]*$/.test(c) && c.length < 32; }).slice(0, 2);
      if (cls.length) s += "." + cls.join(".");
      var p = cur.parentElement;
      if (p) {
        var same = Array.prototype.filter.call(p.children, function (c) { return c.tagName === cur.tagName; });
        var clash = same.filter(function (c) { return cls.every(function (k) { return c.classList.contains(k); }); });
        if (clash.length > 1) s += ":nth-of-type(" + (same.indexOf(cur) + 1) + ")";
      }
      parts.unshift(s);
      cur = p;
    }
    return parts.join(" > ");
  }
  function sceneName() {
    return ((document.body && document.body.dataset.scene) || document.title || location.pathname) + location.search + location.hash;
  }
  function snippet(el) {
    var t = (el.innerText || el.textContent || el.getAttribute("aria-label") || el.getAttribute("alt") || "").replace(/\s+/g, " ").trim();
    return t.slice(0, 40);
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }
  function isOurs(e) {
    return e.target === host || (e.composedPath && e.composedPath().indexOf(host) >= 0);
  }

  var CSS = [
    ":host{all:initial}",
    "*{box-sizing:border-box;font-family:system-ui,-apple-system,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif}",
    ".pill{position:fixed;left:8px;bottom:8px;height:28px;padding:0 11px;border:0;border-radius:14px;background:rgba(28,28,30,.78);color:#fff;font-size:12px;line-height:28px;cursor:pointer;opacity:.4;transition:opacity .15s;pointer-events:auto}",
    ".pill:hover,.pill.on{opacity:1}.pill.on{background:#d70015}",
    ".box{position:fixed;pointer-events:none;border:2px solid #d70015;background:rgba(215,0,21,.06);border-radius:2px;display:none}",
    ".tag{position:absolute;left:-2px;top:-20px;background:#d70015;color:#fff;font-size:11px;padding:2px 5px;white-space:nowrap;border-radius:2px;max-width:320px;overflow:hidden;text-overflow:ellipsis}",
    ".pin{position:fixed;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:10px;background:#d70015;color:#fff;font-size:11px;font-weight:600;line-height:20px;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,.4);cursor:pointer;pointer-events:auto}",
    ".pin.B{background:#c27c00}.pin.Q{background:#0062cc}",
    ".card{position:fixed;width:280px;background:#fff;color:#1d1d1f;border-radius:10px;box-shadow:0 8px 28px rgba(0,0,0,.28);padding:12px;font-size:13px;pointer-events:auto}",
    ".row{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px}",
    ".chip{border:1px solid #c7c7cc;background:#fff;color:#1d1d1f;border-radius:12px;padding:3px 9px;font-size:12px;cursor:pointer}",
    ".chip.sel{background:#1d1d1f;border-color:#1d1d1f;color:#fff}",
    "textarea{width:100%;height:64px;resize:vertical;border:1px solid #c7c7cc;border-radius:6px;padding:6px;font-size:13px;color:#1d1d1f;background:#fff}",
    ".acts{display:flex;justify-content:flex-end;gap:6px;margin-top:8px}",
    ".btn{border:0;border-radius:6px;padding:5px 12px;font-size:12px;cursor:pointer;background:#e5e5ea;color:#1d1d1f}.btn.pri{background:#d70015;color:#fff}",
    ".meta{font-size:11px;color:#6e6e73;margin-bottom:8px;word-break:break-all}",
    ".panel{position:fixed;left:8px;bottom:44px;width:300px;max-height:50vh;display:flex;flex-direction:column;background:rgba(255,255,255,.97);color:#1d1d1f;border-radius:10px;box-shadow:0 8px 28px rgba(0,0,0,.25);font-size:12px;pointer-events:auto}",
    ".list{overflow:auto;padding:4px 10px;flex:1}",
    ".item{padding:6px 0;border-bottom:1px solid #e5e5ea;display:flex;gap:6px}.item:last-child{border-bottom:0}",
    ".item .t{flex:1;word-break:break-all}.item .x{border:0;background:none;color:#8e8e93;cursor:pointer;font-size:14px}",
    ".ph{padding:8px 10px;display:flex;gap:6px;align-items:center;border-bottom:1px solid #e5e5ea}.ph b{flex:1}",
    ".empty{color:#8e8e93;padding:8px 0}.hidden{display:none!important}",
  ].join("\n");

  function build() {
    host = document.createElement("div");
    host.id = "design-annotate-host";
    host.setAttribute("data-capture-ignore", "");
    host.style.cssText = "all:initial;position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none;";
    root = host.attachShadow({ mode: "open" });
    root.innerHTML =
      "<style>" + CSS + "</style>" +
      '<div class="box"><span class="tag"></span></div><div class="pins"></div>' +
      '<div class="panel hidden"><div class="ph"><b>批注 <span class="cnt"></span></b><button class="btn pri" data-a="copy">复制 Markdown</button><button class="btn" data-a="clear">清空</button></div><div class="list"></div></div>' +
      '<button class="pill" title="设计批注 (Alt+Shift+A)">批注</button>';
    ui.box = root.querySelector(".box");
    ui.tag = root.querySelector(".tag");
    ui.pins = root.querySelector(".pins");
    ui.panel = root.querySelector(".panel");
    ui.list = root.querySelector(".list");
    ui.cnt = root.querySelector(".cnt");
    ui.pill = root.querySelector(".pill");
    ui.pill.addEventListener("click", function () { toggle(); });
    root.querySelector('[data-a="copy"]').addEventListener("click", function (e) { copy(markdown(), e.currentTarget); });
    root.querySelector('[data-a="clear"]').addEventListener("click", function () {
      if (notes.length && confirm("清空本页全部 " + notes.length + " 条批注？")) { notes = []; save(); render(); }
    });
    document.documentElement.appendChild(host);
    updatePill();
  }

  function updatePill() {
    ui.pill.textContent = on ? "批注 ON · " + notes.length : notes.length ? "批注 " + notes.length : "批注";
    ui.pill.classList.toggle("on", on);
  }

  // ---- interaction while ON ----
  function onMove(e) {
    if (form || isOurs(e)) { if (!form) hideBox(); return; }
    var el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el || el === host) return hideBox();
    hoverEl = el;
    var r = el.getBoundingClientRect();
    ui.box.style.cssText = "display:block;left:" + r.left + "px;top:" + r.top + "px;width:" + r.width + "px;height:" + r.height + "px";
    ui.tag.textContent = cssPath(el) + "  " + Math.round(r.width) + "×" + Math.round(r.height);
  }
  function hideBox() { ui.box.style.display = "none"; }
  function block(e) {
    if (isOurs(e)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
  }
  function onClick(e) {
    if (isOurs(e)) return;
    block(e);
    if (form) return closeForm();
    var el = document.elementFromPoint(e.clientX, e.clientY) || e.target;
    if (el && el !== host) openForm(el, e.clientX, e.clientY);
  }
  function onKey(e) {
    if (e.altKey && e.shiftKey && (e.code === "KeyA" || e.key === "A" || e.key === "a")) {
      e.preventDefault();
      e.stopPropagation();
      toggle();
      return;
    }
    if (on && e.key === "Escape" && form) { e.preventDefault(); e.stopPropagation(); closeForm(); }
  }
  var BLOCKED = ["pointerdown", "pointerup", "mousedown", "mouseup", "dblclick", "contextmenu", "touchstart", "touchend", "submit", "auxclick"];

  function toggle(force) {
    var next = typeof force === "boolean" ? force : !on;
    if (next === on) return;
    on = next;
    if (on) {
      window.addEventListener("pointermove", onMove, true);
      window.addEventListener("click", onClick, true);
      BLOCKED.forEach(function (t) { window.addEventListener(t, block, { capture: true, passive: false }); });
    } else {
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("click", onClick, true);
      BLOCKED.forEach(function (t) { window.removeEventListener(t, block, { capture: true, passive: false }); });
      closeForm();
      hideBox();
    }
    ui.panel.classList.toggle("hidden", !on);
    render();
  }

  // ---- note form ----
  function openForm(el, x, y, editing) {
    closeForm();
    hideBox();
    var n = editing || { level: "A", cat: "布局", text: "" };
    var card = document.createElement("div");
    card.className = "card";
    card.innerHTML =
      '<div class="meta">' + esc(cssPath(el)) + "</div>" +
      '<div class="row lv">' + LEVELS.map(function (l) { return '<button class="chip" data-v="' + l[0] + '">' + l[0] + " " + l[1] + "</button>"; }).join("") + "</div>" +
      '<div class="row ct">' + CATS.map(function (c) { return '<button class="chip" data-v="' + c + '">' + c + "</button>"; }).join("") + "</div>" +
      '<textarea placeholder="写下问题或建议（Ctrl+Enter 保存，Esc 取消）"></textarea>' +
      '<div class="acts"><button class="btn" data-a="cancel">取消</button><button class="btn pri" data-a="save">保存</button></div>';
    var state = { level: n.level, cat: n.cat };
    function sync() {
      card.querySelectorAll(".lv .chip").forEach(function (b) { b.classList.toggle("sel", b.dataset.v === state.level); });
      card.querySelectorAll(".ct .chip").forEach(function (b) { b.classList.toggle("sel", b.dataset.v === state.cat); });
    }
    card.querySelectorAll(".lv .chip").forEach(function (b) { b.addEventListener("click", function () { state.level = b.dataset.v; sync(); }); });
    card.querySelectorAll(".ct .chip").forEach(function (b) { b.addEventListener("click", function () { state.cat = b.dataset.v; sync(); }); });
    var ta = card.querySelector("textarea");
    ta.value = n.text || "";
    function commit() {
      var text = ta.value.trim();
      if (!text) { ta.focus(); return; }
      if (editing) { editing.level = state.level; editing.cat = state.cat; editing.text = text; }
      else {
        var r = el.getBoundingClientRect();
        notes.push({
          id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          n: notes.reduce(function (m, o) { return Math.max(m, o.n); }, 0) + 1,
          level: state.level, cat: state.cat, text: text,
          path: cssPath(el), snippet: snippet(el), scene: sceneName(),
          viewport: innerWidth + "×" + innerHeight, url: location.href, ts: new Date().toISOString(),
          fx: r.width ? Math.min(1, Math.max(0, (x - r.left) / r.width)) : 0.5,
          fy: r.height ? Math.min(1, Math.max(0, (y - r.top) / r.height)) : 0.5,
          ax: x + scrollX, ay: y + scrollY,
        });
      }
      save();
      closeForm();
      render();
    }
    card.querySelector('[data-a="save"]').addEventListener("click", commit);
    card.querySelector('[data-a="cancel"]').addEventListener("click", closeForm);
    ta.addEventListener("keydown", function (e) {
      e.stopPropagation();
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) commit();
      if (e.key === "Escape") closeForm();
    });
    sync();
    root.appendChild(card);
    var w = 280, h = card.offsetHeight || 220;
    card.style.left = Math.max(8, Math.min(x + 12, innerWidth - w - 8)) + "px";
    card.style.top = Math.max(8, Math.min(y + 12, innerHeight - h - 8)) + "px";
    form = { card: card, el: el };
    setTimeout(function () { ta.focus(); }, 0);
  }
  function closeForm() {
    if (form) { form.card.remove(); form = null; }
  }

  // ---- render pins + panel ----
  function anchorOf(n) {
    var el = null;
    try { el = n.path ? document.querySelector(n.path) : null; } catch (e) {}
    if (el) {
      var r = el.getBoundingClientRect();
      if (r.width || r.height) return { x: r.left + r.width * n.fx, y: r.top + r.height * n.fy };
    }
    return { x: n.ax - scrollX, y: n.ay - scrollY };
  }
  function placePins() {
    if (!on) return;
    var pins = ui.pins.children;
    for (var i = 0; i < pins.length; i++) {
      var n = notes[i];
      var p = anchorOf(n);
      pins[i].style.left = p.x + "px";
      pins[i].style.top = p.y + "px";
      pins[i].style.display = p.x < -20 || p.y < -20 || p.x > innerWidth + 20 || p.y > innerHeight + 20 ? "none" : "block";
    }
  }
  function render() {
    updatePill();
    ui.pins.innerHTML = "";
    ui.list.innerHTML = "";
    ui.cnt.textContent = notes.length ? "(" + notes.length + ")" : "";
    if (!on) return;
    notes.forEach(function (n) {
      var pin = document.createElement("div");
      pin.className = "pin " + n.level;
      pin.textContent = n.n;
      pin.title = "[" + n.level + "][" + n.cat + "] " + n.text;
      pin.addEventListener("click", function (e) {
        var p = anchorOf(n);
        openForm(document.querySelector(n.path) || document.body, p.x, p.y, n);
        e.stopPropagation();
      });
      ui.pins.appendChild(pin);
      var it = document.createElement("div");
      it.className = "item";
      it.innerHTML = '<span class="t"><b>#' + n.n + " [" + n.level + "][" + esc(n.cat) + "]</b> " + esc(n.text) + "</span>";
      var x = document.createElement("button");
      x.className = "x";
      x.textContent = "×";
      x.title = "删除";
      x.addEventListener("click", function () { notes = notes.filter(function (o) { return o !== n; }); save(); render(); });
      it.appendChild(x);
      ui.list.appendChild(it);
    });
    if (!notes.length) ui.list.innerHTML = '<div class="empty">点击页面任意元素添加批注；Alt+Shift+A 退出。</div>';
    placePins();
  }

  function markdown() {
    var head = "## 设计批注 · " + location.href + " · " + new Date().toISOString() + "\n\n";
    return head + notes.map(function (n) {
      return "- [" + n.level + "][" + n.cat + "] #" + n.n + " " + n.scene + " · `" + n.path + "` · \"" + n.snippet + "\" · viewport " + n.viewport + " — " + n.text.replace(/\s*\n\s*/g, " / ");
    }).join("\n") + "\n";
  }
  function copy(text, btn) {
    function done(ok) {
      if (!btn) return;
      var t = btn.textContent;
      btn.textContent = ok ? "已复制" : "复制失败";
      setTimeout(function () { btn.textContent = t; }, 1200);
    }
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
      root.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) {}
      ta.remove();
      done(ok);
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
    else fallback();
  }

  var raf = 0;
  function schedule() { if (on && !raf) raf = requestAnimationFrame(function () { raf = 0; placePins(); }); }

  function init() {
    build();
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    render();
  }
  window.__designAnnotate = {
    toggle: toggle,
    isOn: function () { return on; },
    notes: function () { return notes.slice(); },
    markdown: markdown,
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
