(() => {
  "use strict";

  // ═════════════ Icônes (SVG inline) ═════════════
  const svg = (d, fill = false) => `<svg class="ico" viewBox="0 0 24 24" fill="${fill ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    sound: svg('<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/>'),
    mute: svg('<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/>'),
    sword: svg('<path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6"/><path d="m16 16 4 4"/><path d="m19 21 2-2"/>'),
    shield: svg('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'),
  };

  // ═════════════ Données & config ═════════════
  const CARDS = window.JB_CARDS;
  const SPECIAL = window.JB_SPECIAL || {};
  const PINNED = window.JB_PINNED || {};
  const START = window.JB_START;
  const FIRST = window.JB_FIRST;

  const RARITY = {
    commune:    { label: "Commune",    color: "#c3cad6", gems: 1, charge: 700 },
    rare:       { label: "Rare",       color: "#4da3ff", gems: 2, charge: 1000 },
    epique:     { label: "Épique",     color: "#b36bff", gems: 3, charge: 1400 },
    legendaire: { label: "Légendaire", color: "#ffc23d", gems: 4, charge: 1900 },
    mythique:   { label: "Mythique",   color: "#ff5bd8", gems: 5, charge: 2600 },
  };
  const RANK = ["commune", "rare", "epique", "legendaire", "mythique"];

  const byId = Object.fromEntries(CARDS.map((c) => [c.id, c]));
  const specialIds = new Set(Object.values(SPECIAL));
  const REGULAR = CARDS.filter((c) => !specialIds.has(c.id));

  // ═════════════ Dates ═════════════
  const pad = (n) => String(n).padStart(2, "0");
  const toUTC = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const fromUTC = (t) => { const d = new Date(t); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
  const addDays = (s, n) => fromUTC(toUTC(s) + n * 864e5);
  // Une carte par jour de semaine : rien le samedi ni le dimanche.
  const weekday = (s) => new Date(toUTC(s)).getUTCDay(); // 0 = dimanche, 6 = samedi
  const isWeekend = (s) => weekday(s) === 0 || weekday(s) === 6;
  const lastWeekday = (s) => { while (isWeekend(s)) s = addDays(s, -1); return s; };
  const nextWeekday = (s) => { do s = addDays(s, 1); while (isWeekend(s)); return s; };
  // nombre de jours de semaine entre START (inclus) et s (exclu)
  function dayIndex(s) {
    const days = Math.round((toUTC(s) - toUTC(START)) / 864e5);
    if (days <= 0) return 0;
    let n = Math.floor(days / 7) * 5;
    const w0 = weekday(START);
    for (let i = 0; i < days % 7; i++) { const w = (w0 + i) % 7; if (w !== 0 && w !== 6) n++; }
    return n;
  }
  const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

  const params = new URLSearchParams(location.search);
  const forced = params.get("date");
  const TODAY = forced && /^\d{4}-\d{2}-\d{2}$/.test(forced) ? forced : localToday();
  // Le week-end, on reste sur la carte du vendredi.
  const DRAW = lastWeekday(TODAY);
  // ?tout : aperçu avec toutes les cartes dévoilées dans le Jeandex (rien n'est sauvegardé)
  const PREVIEW = params.has("tout");

  const fmtLong = (s) => new Date(toUTC(s)).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const fmtShort = (s) => new Date(toUTC(s)).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

  // ═════════════ Tirage déterministe ═════════════
  // Tout le monde voit la même carte le même jour, sans serveur.
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Jeu de mot = tout ce qui ne commence pas par « Jean Ba… » (Jean Sérien, Jean Bobiné…)
  const isPun = (c) => !/^Jean[ -]B[aâ]/.test(c.name);
  function shuffle(arr, rnd) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  const permCache = {};
  function perm(cycle) {
    if (permCache[cycle]) return permCache[cycle];
    const rnd = mulberry32(0x7ea4b + cycle * 7919);
    const all = shuffle(REGULAR.slice(), rnd);
    const first = cycle === 0 && FIRST ? all.find((c) => c.id === FIRST) : null;
    const puns = all.filter((c) => isPun(c) && c !== first);
    const rest = all.filter((c) => !isPun(c) && c !== first);
    let arr;
    if (puns.length <= rest.length) {
      // Jamais deux jeux de mot d'affilée : chacun va juste après une carte
      // « normale », dans un emplacement tiré au hasard. Un cycle commence
      // toujours par une carte normale, donc pas de doublé entre deux cycles.
      const slots = new Set(shuffle([...rest.keys()], rnd).slice(0, puns.length));
      arr = [];
      let p = 0;
      rest.forEach((c, i) => { arr.push(c); if (slots.has(i)) arr.push(puns[p++]); });
    } else {
      arr = puns.concat(rest);
      shuffle(arr, rnd);
    }
    if (first) arr.unshift(first);
    return (permCache[cycle] = arr);
  }
  // Carte de fête du jour. Une fête qui tombe un week-end sort le vendredi d'avant.
  function specialFor(date) {
    if (isWeekend(date)) return null;
    const keys = [date.slice(5)];
    if (weekday(date) === 5) keys.push(addDays(date, 1).slice(5), addDays(date, 2).slice(5));
    for (const k of keys) if (SPECIAL[k] && byId[SPECIAL[k]]) return byId[SPECIAL[k]];
    return null;
  }
  function cardFor(date) {
    date = lastWeekday(date);
    if (PINNED[date] && byId[PINNED[date]]) return byId[PINNED[date]];
    const sp = specialFor(date);
    if (sp) return sp;
    const d = Math.max(0, dayIndex(date));
    const n = REGULAR.length;
    return perm(Math.floor(d / n))[d % n];
  }
  const dayNumber = (date) => Math.max(0, dayIndex(date)) + 1;
  const dexNumber = (card) => `${pad(CARDS.indexOf(card) + 1).padStart(3, "0")}/${String(CARDS.length).padStart(3, "0")}`;

  // ═════════════ Sauvegarde locale ═════════════
  const KEY = "carte-du-jean:v1";
  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
  }
  const state = Object.assign({ revealed: {}, muted: false }, load());
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* navigation privée */ }
  }
  const isRevealed = (date) => !!state.revealed[date];
  function markRevealed(date, card) {
    state.revealed[date] = card.id;
    save();
  }

  // ═════════════ Son (synthétisé, zéro fichier) ═════════════
  let actx;
  function audio() {
    if (state.muted) return null;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
      return actx;
    } catch { return null; }
  }
  function tone(freq, start, dur, { type = "sine", gain = 0.12, slide } = {}) {
    const ctx = audio(); if (!ctx) return;
    const t0 = ctx.currentTime + start;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(dur = 0.35, gain = 0.25) {
    const ctx = audio(); if (!ctx) return;
    const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 1800;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(f).connect(g).connect(ctx.destination); src.start();
  }
  const sfx = {
    tear() { noise(0.4, 0.3); tone(300, 0, 0.25, { type: "triangle", gain: 0.06, slide: 900 }); },
    whoosh() { tone(200, 0, 0.4, { type: "sine", gain: 0.08, slide: 700 }); },
    charge(dur) { tone(140, 0, dur / 1000, { type: "sawtooth", gain: 0.035, slide: 880 }); },
    tick() { tone(1400, 0, 0.05, { type: "square", gain: 0.03 }); },
    reveal(r) {
      const lvl = RANK.indexOf(r);
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568];
      const count = 2 + lvl;
      for (let i = 0; i < count; i++) tone(notes[i], i * 0.085, 0.5 + lvl * 0.1, { type: "triangle", gain: 0.1 });
      if (lvl >= 3) {
        tone(notes[count - 1] * 2, count * 0.085, 1.2, { type: "sine", gain: 0.06 });
        tone(130.8, 0, 1.2, { type: "sawtooth", gain: 0.04 });
      }
      if (lvl >= 4) for (let i = 0; i < 10; i++) tone(2000 + Math.random() * 2500, 0.5 + i * 0.07, 0.25, { gain: 0.025 });
    },
  };

  // ═════════════ Particules ═════════════
  const fx = (() => {
    const cv = document.getElementById("fx");
    const ctx = cv.getContext("2d");
    let parts = [], raf = 0, dpr = 1;
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
    }
    resize(); addEventListener("resize", resize);

    function burst(x, y, { colors, count = 60, speed = 9, confetti = false, gravity = 0.18 }) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = speed * (0.35 + Math.random() * 0.75);
        parts.push({
          x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (confetti ? 4 : 1),
          life: 1, decay: 0.008 + Math.random() * 0.014,
          size: confetti ? 5 + Math.random() * 6 : 1.5 + Math.random() * 2.5,
          color: colors[(Math.random() * colors.length) | 0],
          rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
          confetti, gravity: confetti ? gravity : gravity * 0.4,
        });
      }
      if (!raf) raf = requestAnimationFrame(loop);
    }
    function loop() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      parts = parts.filter((p) => p.life > 0 && p.y < innerHeight + 40);
      for (const p of parts) {
        p.vx *= 0.985; p.vy = p.vy * 0.985 + p.gravity;
        p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= p.decay;
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.5));
        ctx.fillStyle = p.color;
        if (p.confetti) {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2 * (0.4 + Math.abs(Math.sin(p.rot * 2))));
          ctx.restore();
        } else {
          ctx.shadowBlur = 8; ctx.shadowColor = p.color;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
      ctx.globalAlpha = 1;
      raf = parts.length ? requestAnimationFrame(loop) : 0;
      if (!raf) ctx.clearRect(0, 0, innerWidth, innerHeight);
    }
    return { burst };
  })();

  function flash(color) {
    const el = document.getElementById("flash");
    el.style.setProperty("--flash", color);
    el.classList.remove("go"); void el.offsetWidth; el.classList.add("go");
  }
  function quake() {
    document.body.classList.remove("quake"); void document.body.offsetWidth;
    document.body.classList.add("quake");
    setTimeout(() => document.body.classList.remove("quake"), 600);
  }

  // ═════════════ Rendu d'une carte ═════════════
  function hueOf(card) {
    if (typeof card.hue === "number") return card.hue;
    let h = 0; for (const ch of card.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return h % 360;
  }
  function cardEl(card, { flipped = false, date = null } = {}) {
    const r = RARITY[card.rarity];
    const len = card.name.length;
    const nameCls = len > 19 ? "xlong" : len > 15 ? "long" : "";
    const el = document.createElement("div");
    el.className = `card r-${card.rarity}`;
    el.style.setProperty("--h", hueOf(card));
    el.innerHTML = `
      <div class="card-inner${flipped ? " flipped instant" : ""}">
        <div class="face back">
          <span class="back-text t">La Carte du Jean</span>
          <div class="back-emblem">JB</div>
          <span class="back-text b">${date ? "N°" + dayNumber(date) : "Jean-Ba… TCG"}</span>
          <div class="back-shine"></div>
        </div>
        <div class="face front">
          <div class="frame">
            <header class="c-head">
              <span class="c-name ${nameCls}">${card.name}</span>
              <span class="c-gems">${"<i></i>".repeat(r.gems)}</span>
            </header>
            <div class="c-art">
              <div class="c-pattern"></div><div class="c-dots"></div>
              ${date && specialFor(date) ? '<span class="c-tag">Édition spéciale</span>' : ""}
              ${card.art ? `<span class="c-emoji c-drawn">${card.art}</span>` : `<span class="c-emoji">${card.emoji}</span>`}
              <span class="c-num">${dexNumber(card)}</span>
            </div>
            <div class="c-type"><span>${card.type}</span><span class="rar">${r.label}</span></div>
            <div class="c-text">
              <p class="c-power"><b>${card.power}.</b> ${card.text}</p>
              <p class="c-flavor">${card.flavor}</p>
            </div>
            <footer class="c-foot">
              <span class="stat">${ICON.sword}${card.atk}</span>
              <span class="set">JB·TCG</span>
              <span class="stat">${ICON.shield}${card.def}</span>
            </footer>
          </div>
          <div class="holo"></div><div class="sparkle"></div><div class="glare"></div>
        </div>
      </div>`;
    if (flipped) requestAnimationFrame(() => requestAnimationFrame(() => el.querySelector(".card-inner").classList.remove("instant")));
    attachTilt(el);
    return el;
  }

  // Inclinaison 3D + reflet holographique qui suit le doigt / la souris
  function attachTilt(el, max = 16) {
    let raf = 0;
    function move(e) {
      const rect = el.getBoundingClientRect();
      const pt = e.touches ? e.touches[0] : e;
      const x = Math.min(1, Math.max(0, (pt.clientX - rect.left) / rect.width));
      const y = Math.min(1, Math.max(0, (pt.clientY - rect.top) / rect.height));
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        // la face avant est retournée : on inverse l'axe Y si la carte est révélée
        const flipped = el.querySelector(".card-inner")?.classList.contains("flipped");
        el.classList.add("tilting");
        el.style.setProperty("--rx", `${(0.5 - y) * max}deg`);
        el.style.setProperty("--ry", `${(x - 0.5) * max * 1.2}deg`);
        const mx = flipped ? 1 - x : x;
        el.style.setProperty("--mx", `${mx * 100}%`);
        el.style.setProperty("--my", `${y * 100}%`);
        el.style.setProperty("--px", `${15 + mx * 70}%`);
        el.style.setProperty("--py", `${15 + y * 70}%`);
      });
    }
    function leave() {
      cancelAnimationFrame(raf);
      el.classList.remove("tilting");
      ["--rx", "--ry"].forEach((p) => el.style.setProperty(p, "0deg"));
    }
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("touchmove", move, { passive: true });
    el.addEventListener("touchend", leave);
  }

  // ═════════════ Mise en scène de la révélation ═════════════
  function createReveal(host, date, { onRevealed, already = false } = {}) {
    const card = cardFor(date);
    const r = RARITY[card.rarity];
    host.innerHTML = "";
    const stage = document.createElement("div");
    stage.className = "stage";
    stage.dataset.rarity = card.rarity;
    stage.style.setProperty("--rc", r.color);
    stage.innerHTML = `
      <div class="rays"></div>
      <div class="aura"></div>
      <div class="card-slot"></div>
      <button class="pack" aria-label="Ouvrir le booster du jour">
        <div class="pack-top"></div>
        <div class="pack-body">
          <div class="pack-logo">JB</div>
          <div class="pack-title">La Carte<br/>du Jean</div>
          <div class="pack-sub">${fmtShort(date)}</div>
          <div class="pack-num">BOOSTER N°${dayNumber(date)}</div>
        </div>
      </button>
      <p class="hint"></p>`;
    host.appendChild(stage);

    const slot = stage.querySelector(".card-slot");
    const hint = stage.querySelector(".hint");
    const pack = stage.querySelector(".pack");
    const el = cardEl(card, { flipped: already, date });
    slot.appendChild(el);
    const inner = el.querySelector(".card-inner");
    if (!already) slot.setAttribute("aria-hidden", "true"); // pas de spoiler pour les lecteurs d'écran

    const setState = (s, h = "") => { stage.dataset.state = s; hint.textContent = h; };

    if (already) {
      setState("revealed");
      return { card, stage };
    }
    setState("pack", "Touche le booster pour l'ouvrir");

    pack.addEventListener("click", () => {
      if (stage.dataset.state !== "pack") return;
      setState("opening", "");
      sfx.tick();
      setTimeout(() => {
        setState("torn", "");
        sfx.tear();
        const b = pack.getBoundingClientRect();
        fx.burst(b.left + b.width / 2, b.top + b.height * 0.1, { colors: ["#ffd23d", "#f107a3", "#7b2ff7", "#fff"], count: 40, speed: 7, confetti: true });
        setTimeout(() => setState("back", "Touche la carte pour la retourner"), 900);
      }, 550);
    });

    slot.addEventListener("click", () => {
      if (stage.dataset.state !== "back") return;
      const dur = r.charge;
      setState("charging", "…");
      stage.style.setProperty("--glow", "#ffffff");
      sfx.charge(dur);
      // le suspense : la couleur de la rareté n'apparaît qu'à la fin de la charge
      const ticks = setInterval(sfx.tick, 160);
      setTimeout(() => {
        stage.classList.add("charged");
        stage.style.setProperty("--glow", r.color);
        hint.textContent = card.rarity === "commune" ? "…" : `${r.label.toUpperCase()} ?!`;
      }, dur * 0.55);
      setTimeout(() => {
        clearInterval(ticks);
        stage.classList.remove("charged");
        inner.classList.add("flipped");
        slot.removeAttribute("aria-hidden");
        setState("revealed", "");
        celebrate(el, card);
        markRevealed(date, card);
        onRevealed && onRevealed(card);
      }, dur);
    });

    return { card, stage };
  }

  function celebrate(el, card) {
    const r = RARITY[card.rarity];
    const lvl = RANK.indexOf(card.rarity);
    const b = el.getBoundingClientRect();
    const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    const palette = card.rarity === "mythique"
      ? ["#ff4d6d", "#ffd23d", "#3dffb8", "#3db8ff", "#c53dff", "#fff"]
      : [r.color, "#ffffff", r.color, "#ffffffaa"];
    sfx.reveal(card.rarity);
    flash(lvl >= 2 ? r.color : "#ffffff");
    fx.burst(cx, cy, { colors: palette, count: 40 + lvl * 35, speed: 7 + lvl * 2.5 });
    if (lvl >= 2) setTimeout(() => fx.burst(cx, cy - b.height * 0.2, { colors: palette, count: 50 + lvl * 30, speed: 12, confetti: true }), 180);
    if (lvl >= 3) {
      quake();
      setTimeout(() => {
        fx.burst(innerWidth * 0.1, innerHeight, { colors: palette, count: 70, speed: 16, confetti: true, gravity: 0.22 });
        fx.burst(innerWidth * 0.9, innerHeight, { colors: palette, count: 70, speed: 16, confetti: true, gravity: 0.22 });
      }, 350);
    }
    if (lvl >= 4) {
      for (let i = 1; i <= 4; i++) setTimeout(() => { flash(palette[i]); fx.burst(Math.random() * innerWidth, Math.random() * innerHeight * 0.6, { colors: palette, count: 60, speed: 10 }); }, i * 350);
    }
  }

  // ═════════════ Page : carte du jour ═════════════
  const $ = (s) => document.querySelector(s);
  const todayCard = cardFor(DRAW);
  const weekend = isWeekend(TODAY);

  $("#today-num").textContent = `${weekend ? "Carte du vendredi" : "Carte du jour"} n°${dayNumber(DRAW)}`;
  $("#today-date").textContent = fmtLong(DRAW);
  if (weekend) $("#countdown-label").textContent = "Pas de carte le week-end. Prochaine carte dans";

  function fillInfo(prefix, card) {
    const r = RARITY[card.rarity];
    const badge = $(`#${prefix}-rarity`);
    badge.textContent = r.label;
    badge.className = `rarity-badge ${card.rarity}`;
    badge.style.setProperty("--rc", r.color);
    $(`#${prefix}-name`).textContent = card.name;
    const info = $(`#${prefix}-info`);
    info.hidden = false;
    info.style.animation = "none"; void info.offsetWidth; info.style.animation = "";
  }

  function mountToday(replay = false) {
    const already = isRevealed(DRAW) && !replay;
    $("#today-info").hidden = true;
    createReveal($("#today-host"), DRAW, {
      already,
      onRevealed: (c) => { fillInfo("today", c); renderDex(); },
    });
    if (already) fillInfo("today", todayCard);
  }
  mountToday();

  $("#btn-replay").addEventListener("click", () => {
    mountToday(true);
    $("#today").scrollIntoView({ behavior: "smooth" });
  });

  $("#btn-share").addEventListener("click", async () => {
    const r = RARITY[todayCard.rarity];
    const url = location.origin + location.pathname;
    const text = `La Carte du Jean n°${dayNumber(DRAW)} : ${todayCard.name} (${r.label})`;
    if (navigator.share) {
      try { await navigator.share({ title: "La Carte du Jean", text, url }); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); toast("Copié, colle-le dans le groupe"); }
    catch { toast("Impossible de copier le lien"); }
  });

  // ═════════════ Mute ═════════════
  const muteBtn = $("#mute");
  const paintMute = () => { muteBtn.innerHTML = state.muted ? ICON.mute : ICON.sound; muteBtn.setAttribute("aria-label", state.muted ? "Activer le son" : "Couper le son"); };
  paintMute();
  muteBtn.addEventListener("click", () => { state.muted = !state.muted; save(); paintMute(); });

  // ═════════════ Compte à rebours ═════════════
  function tick() {
    const now = new Date();
    const [y, mo, d] = nextWeekday(localToday()).split("-").map(Number);
    const next = new Date(y, mo - 1, d);
    let s = Math.max(0, Math.floor((next - now) / 1000));
    const j = Math.floor(s / 86400); s -= j * 86400;
    const h = Math.floor(s / 3600); s -= h * 3600;
    const m = Math.floor(s / 60); s -= m * 60;
    $("#countdown").textContent = `${j ? j + " j " : ""}${pad(h)}:${pad(m)}:${pad(s)}`;
    if (!forced && localToday() !== TODAY) location.reload();
  }
  tick(); setInterval(tick, 1000);

  // ═════════════ Jeandex ═════════════
  function renderDex() {
    const found = PREVIEW ? new Set(CARDS.map((c) => c.id)) : new Set(Object.values(state.revealed));
    const total = CARDS.length;
    $("#dex-count").textContent = `${found.size} / ${total} cartes`;
    $("#dex-count-mini").textContent = `${found.size}/${total}`;
    $("#dex-bar").style.width = `${(found.size / total) * 100}%`;

    // jours de semaine passés (30 derniers max)
    const hist = $("#history");
    hist.innerHTML = "";
    let prev = DRAW;
    for (let k = 0; k < 30; k++) {
      const date = (prev = lastWeekday(addDays(prev, -1)));
      if (toUTC(date) < toUTC(START)) break;
      const done = isRevealed(date);
      const c = cardFor(date);
      const b = document.createElement("button");
      b.className = `day${done ? "" : " sealed"}`;
      b.innerHTML = done
        ? `<span class="d-date">${fmtShort(date)}</span><span class="d-emoji">${c.emoji}</span><span class="d-name">${c.name}</span>`
        : `<span class="d-date">${fmtShort(date)}</span><span class="d-emoji">JB</span><span class="d-name">À ouvrir !</span>`;
      b.addEventListener("click", () => openModal(date, !done));
      hist.appendChild(b);
    }
    $("#history-wrap").hidden = hist.children.length === 0;

    // grille
    const grid = $("#dex-grid");
    grid.innerHTML = "";
    CARDS.forEach((c, i) => {
      const cell = document.createElement("div");
      cell.className = "dex-cell";
      if (found.has(c.id)) {
        const el = cardEl(c, { flipped: true });
        el.addEventListener("click", () => openCardModal(c));
        cell.appendChild(el);
      } else {
        cell.innerHTML = `<div class="locked"><b>?</b><span>N°${String(i + 1).padStart(3, "0")}</span></div>`;
      }
      grid.appendChild(cell);
    });
  }
  renderDex();

  // ═════════════ Modale ═════════════
  const modal = $("#modal");
  function openModal(date, sealed) {
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    $("#modal-info").hidden = true;
    $("#modal-kicker").textContent = `Carte n°${dayNumber(date)} · ${fmtLong(date)}`;
    createReveal($("#modal-host"), date, {
      already: !sealed,
      onRevealed: (c) => { fillInfo("modal", c); renderDex(); },
    });
    if (!sealed) fillInfo("modal", cardFor(date));
  }
  function openCardModal(card) {
    // retrouve la date où la carte a été dévoilée
    const date = Object.keys(state.revealed).find((d) => state.revealed[d] === card.id);
    if (date) return openModal(date, false);
  }
  function closeModal() {
    modal.hidden = true;
    document.body.style.overflow = "";
    $("#modal-host").innerHTML = "";
  }
  modal.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeModal(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !modal.hidden) closeModal(); });

  // ═════════════ Toast ═════════════
  let toastT;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2400);
  }
})();
