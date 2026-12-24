(() => {
  const config = window.TIERLIST_CONFIG;
  const people = new Map(config.people.map(p => [p.id, p]));
  const KEY = "cg-tierlist";
  const $ = id => document.getElementById(id);
  const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };

  // ---------- State ----------
  // { title, tiers: [{ name, color, items: [personId] }], pool: [personId] }
  // Accepts saved or shared data, and guarantees everyone appears exactly once.
  function normalise(data) {
    const seen = new Set();
    const take = list => (Array.isArray(list) ? list : []).filter(id =>
      people.has(id) && !seen.has(id) && seen.add(id));
    const tiers = (Array.isArray(data?.tiers) ? data.tiers : config.tiers).slice(0, 30).map(t => ({
      name: String(t?.name ?? "").slice(0, 40),
      color: /^#[0-9a-f]{6}$/i.test(t?.color) ? t.color : "#cccccc",
      items: take(t?.items)
    }));
    const pool = take(data?.pool);
    pool.push(...take([...people.keys()]));
    return { title: String(data?.title ?? config.title).slice(0, 80), tiers, pool };
  }

  function encode(data) {
    const bytes = new TextEncoder().encode(JSON.stringify(data));
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function decode(text) {
    const raw = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, c => c.charCodeAt(0))));
  }

  function load() {
    if (location.hash.startsWith("#list=")) {
      try {
        const shared = normalise(decode(location.hash.slice(6)));
        toast("Viewing a shared list. Editing it replaces your saved one.");
        return shared;
      } catch { toast("That shared link is broken, so your own list is shown."); }
    }
    try { return normalise(JSON.parse(localStorage.getItem(KEY))); }
    catch { return normalise(null); }
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage blocked */ }
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  }

  const listFor = zone => zone === "pool" ? state.pool : state.tiers[zone].items;
  const zoneOf = id => {
    const i = state.tiers.findIndex(t => t.items.includes(id));
    return i < 0 ? "pool" : i;
  };
  function place(id, zone, before = null) {
    const from = listFor(zoneOf(id));
    from.splice(from.indexOf(id), 1);
    const to = listFor(zone);
    to.splice(before ? to.indexOf(before) : to.length, 0, id);
    commit();
  }
  function commit() { save(); render(); }

  // ---------- Rendering ----------
  let selected = null;

  function textOn(hex) {
    const [r, g, b] = [1, 3, 5].map(i => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
    });
    return .2126 * r + .7152 * g + .0722 * b > .18 ? "#14181c" : "#ffffff";
  }

  function makeEditable(node, max, onChange) {
    node.contentEditable = "plaintext-only";
    if (node.contentEditable !== "plaintext-only") node.contentEditable = "true";
    node.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); node.blur(); }
    });
    node.addEventListener("input", () => {
      onChange(node.textContent.replace(/\s+/g, " ").trim().slice(0, max));
      save();
    });
    node.addEventListener("blur", () => {
      node.textContent = node.textContent.replace(/\s+/g, " ").trim().slice(0, max);
    });
  }

  function tile(id) {
    const p = people.get(id);
    const node = el("button", { className: "tile", type: "button" },
      el("span", { className: "initial", textContent: p.name[0], ariaHidden: "true" }));
    node.dataset.id = id;
    node.style.background = p.color;
    node.setAttribute("aria-pressed", id === selected);
    node.classList.toggle("selected", id === selected);
    if (p.image) {
      const img = el("img", { alt: "", draggable: false, src: p.image });
      img.onerror = () => img.remove();
      node.append(img);
    }
    node.append(el("span", { className: "name", textContent: p.name }));
    return node;
  }

  function tierRow(tier, i) {
    const name = el("span", { className: "editable", textContent: tier.name, spellcheck: false });
    name.setAttribute("role", "textbox");
    name.setAttribute("aria-label", `Name of tier ${i + 1}`);
    const label = el("div", { className: "label" }, name);
    const paint = () => {
      label.style.background = tier.color;
      label.style.color = textOn(tier.color);
      label.classList.toggle("long", tier.name.length > 4);
    };
    paint();
    makeEditable(name, 40, value => { tier.name = value; paint(); });

    const zone = el("div", { className: "zone" }, ...tier.items.map(tile));
    zone.dataset.zone = i;

    const control = (text, title, disabled, onclick) => {
      const b = el("button", { type: "button", textContent: text, title, disabled, onclick });
      b.setAttribute("aria-label", `${title}: ${tier.name || `tier ${i + 1}`}`);
      return b;
    };
    const move = by => () => {
      state.tiers.splice(i + by, 0, ...state.tiers.splice(i, 1));
      commit();
    };
    const color = el("input", { type: "color", value: tier.color, title: "Change colour" });
    color.setAttribute("aria-label", `Change colour: ${tier.name || `tier ${i + 1}`}`);
    color.oninput = () => { tier.color = color.value; paint(); save(); };

    return el("div", { className: "tier" }, label, zone, el("div", { className: "controls" },
      control("↑", "Move up", i === 0, move(-1)),
      color,
      control("↓", "Move down", i === state.tiers.length - 1, move(1)),
      control("✕", "Delete tier", false, () => {
        state.pool.push(...tier.items);
        state.tiers.splice(i, 1);
        commit();
      })));
  }

  function render() {
    $("title").textContent = state.title;
    $("tiers").replaceChildren(...state.tiers.map(tierRow));
    $("pool").replaceChildren(...state.pool.map(tile));
    $("add").disabled = state.tiers.length >= 30;
    document.body.classList.toggle("picking", selected !== null);
  }

  // ---------- Dragging, tapping and keyboard ----------
  let drag = null;
  let suppressClick = false;

  function dropTarget(x, y) {
    const zone = document.elementFromPoint(x, y)?.closest(".tier, .zone");
    const box = zone?.matches(".tier") ? zone.querySelector(".zone") : zone;
    if (!box) return null;
    const before = [...box.querySelectorAll(".tile")].find(t => {
      if (t.dataset.id === drag.id) return false;
      const r = t.getBoundingClientRect();
      return y < r.top || (y <= r.bottom + 6 && x < r.left + r.width / 2);
    });
    return { box, before };
  }

  function updateDrag() {
    const { x, y } = drag;
    drag.ghost.style.transform = `translate(${x - drag.dx}px, ${y - drag.dy}px)`;
    drag.target = dropTarget(x, y);
    document.querySelectorAll(".over").forEach(z => z.classList.remove("over"));
    if (drag.target) {
      drag.target.box.classList.add("over");
      drag.target.box.insertBefore(drag.marker, drag.target.before ?? null);
    } else drag.marker.remove();
  }

  // Scroll the page while dragging near its top or bottom edge.
  function autoScroll() {
    if (!drag?.ghost) return;
    const edge = 60;
    const by = drag.y < edge ? -8 : drag.y > innerHeight - edge && drag.target?.box.id !== "pool" ? 8 : 0;
    if (by) { scrollBy(0, by); updateDrag(); }
    requestAnimationFrame(autoScroll);
  }

  function endDrag() {
    drag?.ghost?.remove();
    drag?.marker?.remove();
    drag?.node.classList.remove("dragging");
    document.querySelectorAll(".over").forEach(z => z.classList.remove("over"));
    document.body.classList.remove("is-dragging");
    drag = null;
  }

  addEventListener("pointerdown", e => {
    suppressClick = false;
    const node = e.target.closest?.(".tile");
    if (!node || e.button !== 0 || drag) return;
    const r = node.getBoundingClientRect();
    drag = { id: node.dataset.id, node, pointer: e.pointerId, x0: e.clientX, y0: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top };
  });
  addEventListener("pointermove", e => {
    if (e.pointerId !== drag?.pointer) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (!drag.ghost) {
      if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) < 6) return;
      drag.ghost = drag.node.cloneNode(true);
      drag.ghost.classList.add("ghost");
      drag.marker = el("div", { className: "marker" });
      drag.node.classList.add("dragging");
      document.body.classList.add("is-dragging");
      document.body.append(drag.ghost);
      requestAnimationFrame(autoScroll);
    }
    updateDrag();
  });
  addEventListener("pointerup", e => {
    if (e.pointerId !== drag?.pointer) return;
    const { ghost, target, id } = drag;
    endDrag();
    if (!ghost) return;
    suppressClick = true;
    if (target) {
      selected = null;
      place(id, target.box.dataset.zone, target.before?.dataset.id);
    }
  });
  addEventListener("pointercancel", e => { if (e.pointerId === drag?.pointer) endDrag(); });

  document.addEventListener("click", e => {
    if (suppressClick) { suppressClick = false; return; }
    const node = e.target.closest(".tile");
    const zone = e.target.closest(".zone");
    if (node && (selected === null || selected === node.dataset.id)) {
      selected = selected === null ? node.dataset.id : null;
      const id = node.dataset.id;
      render();
      focusTile(id);
    } else if (zone && selected !== null) {
      const id = selected;
      selected = null;
      place(id, zone.dataset.zone, node?.dataset.id);
      focusTile(id);
    }
  });

  const focusTile = id => document.querySelector(`.tile[data-id="${id}"]`)?.focus({ preventScroll: true });

  // With someone focused: up/down changes tier, left/right changes order.
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      if (drag) { suppressClick = true; endDrag(); }
      if (selected !== null) { selected = null; render(); }
      return;
    }
    const id = e.target.closest?.(".tile")?.dataset.id;
    if (!id || !e.key.startsWith("Arrow")) return;
    e.preventDefault();
    const zone = zoneOf(id);
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const zones = [...state.tiers.keys(), "pool"];
      const next = zones[zones.indexOf(zone) + (e.key === "ArrowUp" ? -1 : 1)];
      if (next === undefined) return;
      place(id, next);
    } else {
      const list = listFor(zone);
      const i = list.indexOf(id);
      const j = i + (e.key === "ArrowLeft" ? -1 : 1);
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      commit();
    }
    focusTile(id);
  });

  // ---------- Buttons ----------
  let toastTimer;
  function toast(message) {
    $("toast").textContent = message;
    $("toast").classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $("toast").classList.remove("show"), 4000);
  }

  $("add").onclick = () => {
    const colors = ["#c9a2f2", "#f5a3cf", "#8fded0", "#c5ced6"];
    state.tiers.push({ name: "New", color: colors[state.tiers.length % colors.length], items: [] });
    commit();
    const name = $("tiers").lastElementChild.querySelector(".editable");
    name.focus();
    getSelection().selectAllChildren(name);
  };
  $("clear").onclick = () => {
    state.pool.push(...state.tiers.flatMap(t => t.items.splice(0)));
    selected = null;
    commit();
  };
  $("reset").onclick = () => {
    if (!confirm("Reset the title and tiers, and unrank everyone?")) return;
    state = normalise(null);
    selected = null;
    commit();
  };
  $("share").onclick = async () => {
    const url = `${location.href.split("#")[0]}#list=${encode(state)}`;
    try { await navigator.clipboard.writeText(url); toast("Link copied. It opens this exact list."); }
    catch { prompt("Copy this link:", url); }
  };
  $("copy-image").onclick = async () => {
    if (!navigator.clipboard?.write || !window.ClipboardItem) {
      toast("This browser can't copy images. Try updating it or using another one.");
      return;
    }
    try {
      // Safari only allows this if the clipboard is written to straight away,
      // so hand it the unfinished image instead of waiting for it first.
      const blob = draw().then(canvas => new Promise((ok, fail) =>
        canvas.toBlob(b => b ? ok(b) : fail(new Error("empty image")), "image/png")));
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      toast("Image copied. Paste it anywhere.");
    } catch {
      // Browsers block exporting pictures when the page is opened straight from disk.
      toast(location.protocol === "file:"
        ? "Copying the image only works on the website, not from a local file."
        : "Couldn't copy the image. Try again.");
    }
  };

  // ---------- Image export ----------
  const loadImage = src => new Promise(done => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = src;
  });

  function wrap(ctx, text, width) {
    const lines = [""];
    for (const word of text.split(" ")) {
      const last = lines.length - 1;
      const joined = lines[last] ? `${lines[last]} ${word}` : word;
      if (ctx.measureText(joined).width <= width) { lines[last] = joined; continue; }
      if (lines[last]) lines.push("");
      for (const ch of word) {
        if (lines.at(-1) && ctx.measureText(lines.at(-1) + ch).width > width) lines.push("");
        lines[lines.length - 1] += ch;
      }
    }
    return lines;
  }

  async function draw() {
    const T = 140, TH = T + 30, GAP = 8, LABEL = 180, PAD = 32, W = 1200;
    const FONT = 'ui-rounded, "Nunito", "Segoe UI", system-ui, sans-serif';
    const images = new Map(await Promise.all([...people.values()].map(async p =>
      [p.id, p.image ? await loadImage(p.image) : null])));
    const perRow = Math.floor((W - PAD * 2 - LABEL - GAP) / (T + GAP));
    const canvas = el("canvas");
    const ctx = canvas.getContext("2d");

    const titleFont = `800 52px ${FONT}`;
    ctx.font = titleFont;
    const title = state.title ? wrap(ctx, state.title, W - PAD * 2) : [];
    const rows = state.tiers.map(t => {
      const size = t.name.length > 4 ? 26 : 44;
      ctx.font = `800 ${size}px ${FONT}`;
      const lines = wrap(ctx, t.name, LABEL - 20);
      const h = Math.max(Math.ceil(t.items.length / perRow) || 1) * (TH + GAP) + GAP;
      return { t, size, lines, h: Math.max(h, lines.length * size * 1.15 + 20) };
    });
    const top = PAD + (title.length ? title.length * 60 + 20 : 0);
    canvas.width = W;
    canvas.height = top + rows.reduce((sum, r) => sum + r.h + 5, 0) + PAD - 5;

    ctx.fillStyle = "#17212b";
    ctx.fillRect(0, 0, W, canvas.height);
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#f3f6f8";
    ctx.font = titleFont;
    title.forEach((line, i) => ctx.fillText(line, PAD, PAD + i * 60 + 30));

    ctx.textAlign = "center";
    let y = top;
    for (const { t, size, lines, h } of rows) {
      ctx.fillStyle = "#22303d";
      ctx.fillRect(PAD, y, W - PAD * 2, h);
      ctx.fillStyle = t.color;
      ctx.fillRect(PAD, y, LABEL, h);
      ctx.fillStyle = textOn(t.color);
      ctx.font = `800 ${size}px ${FONT}`;
      lines.forEach((line, i) =>
        ctx.fillText(line, PAD + LABEL / 2, y + h / 2 + (i - (lines.length - 1) / 2) * size * 1.15));
      t.items.forEach((id, i) => {
        const p = people.get(id), img = images.get(id);
        const x = PAD + LABEL + GAP + (i % perRow) * (T + GAP);
        const ty = y + GAP + Math.floor(i / perRow) * (TH + GAP);
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, ty, T, TH, 10);
        ctx.clip();
        ctx.fillStyle = p.color;
        ctx.fillRect(x, ty, T, TH);
        if (img) {
          const s = Math.min(img.naturalWidth, img.naturalHeight);
          ctx.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, x, ty, T, T);
        } else {
          ctx.fillStyle = "#fff";
          ctx.font = `800 56px ${FONT}`;
          ctx.fillText(p.name[0], x + T / 2, ty + T / 2);
        }
        ctx.fillStyle = "#0c1218";
        ctx.fillRect(x, ty + T, T, 30);
        ctx.fillStyle = "#fff";
        ctx.font = `700 18px ${FONT}`;
        ctx.fillText(p.name, x + T / 2, ty + T + 16);
        ctx.restore();
      });
      y += h + 5;
    }
    return canvas;
  }

  // ---------- Start ----------
  let state = load();
  makeEditable($("title"), 80, value => { state.title = value; });
  render();
  addEventListener("hashchange", () => { state = load(); selected = null; render(); });
})();
