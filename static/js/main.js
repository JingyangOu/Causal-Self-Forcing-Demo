(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const h = (tag, cls, html) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  };
  const DATA = window.CSF_DATA || { backbones: [] };

  function releaseVideo(v) {
    v.pause();
    v.removeAttribute("src");
    v.load();
  }

  /* ------------------------------------------------------------
     SyncGroup: plays several videos in lock-step.
     The first video leads; the others are nudged back when they drift.
     ------------------------------------------------------------ */
  class SyncGroup {
    constructor(videos, { onTick } = {}) {
      this.videos = videos;
      this.playing = true;
      this.onTick = onTick;
      this.alive = true;
      const start = () => {
        if (this.videos.every(v => v.readyState >= 2) && this.playing) this.play();
      };
      videos.forEach(v => {
        v.muted = true; v.loop = true; v.playsInline = true;
        v.addEventListener("loadeddata", start);
      });
      const loop = () => {
        if (!this.alive) return;
        const [lead, ...rest] = this.videos;
        if (lead && lead.duration) {
          for (const v of rest) {
            if (v.readyState >= 2 && Math.abs(v.currentTime - lead.currentTime) > 0.07) {
              v.currentTime = lead.currentTime;
            }
          }
          if (this.onTick) this.onTick(lead.currentTime, lead.duration);
        }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }
    play() { this.playing = true; this.videos.forEach(v => v.play().catch(() => {})); }
    pause() { this.playing = false; this.videos.forEach(v => v.pause()); }
    toggle() { this.playing ? this.pause() : this.play(); return this.playing; }
    seek(frac) {
      const d = this.videos[0].duration;
      if (!d) return;
      this.videos.forEach(v => { v.currentTime = frac * d; });
    }
    destroy() { this.alive = this.playing = false; this.videos.forEach(releaseVideo); }
  }

  const pad2 = n => String(n).padStart(2, "0");
  const fmtTime = t => (t >= 60 ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}` : t.toFixed(1) + " s");

  function bindPlayButton(btn, group) {
    const sync = () => { btn.textContent = group.playing ? "❚❚" : "▶"; btn.setAttribute("aria-label", group.playing ? "Pause" : "Play"); };
    btn.onclick = () => { group.toggle(); sync(); };
    sync();
  }

  function bindScrub(track, group) {
    const seekAt = e => {
      const r = track.getBoundingClientRect();
      group.seek(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
    };
    track.onpointerdown = e => {
      seekAt(e);
      track.setPointerCapture(e.pointerId);
      track.onpointermove = seekAt;
      track.onpointerup = () => { track.onpointermove = null; };
    };
  }

  /* ---------------- Figure 1: teacher vs student ---------------- */
  function initTeaser() {
    const root = $("#teaser");
    if (!root) return;
    const head = $(".tl-head", root), time = $(".tl-time", root);
    const group = new SyncGroup($$("video", root), {
      onTick: (t, d) => {
        head.style.left = (100 * t / d) + "%";
        time.textContent = fmtTime(t);
      }
    });
    bindPlayButton($(".tl-play", root), group);
    bindScrub($(".tl-track", root), group);
    pauseWhenHidden(root, group, $(".tl-play", root));
  }

  // Save bandwidth/CPU: pause a group while it is off-screen (if the user had it playing).
  function pauseWhenHidden(el, group, btn) {
    if (!("IntersectionObserver" in window)) return;
    let wanted = true;
    new IntersectionObserver(([e]) => {
      if (!group.alive) return;
      if (e.isIntersecting) { if (wanted) group.play(); }
      else { wanted = group.playing; group.pause(); group.playing = wanted; }
      if (btn) btn.textContent = group.playing ? "❚❚" : "▶";
    }, { threshold: 0.15 }).observe(el);
  }

  /* ---------------- Video demos ---------------- */
  const cmp = { bb: null, scene: null, group: null, observer: null, page: 0 };

  function src(scene, m) { return scene.dir + m.id + ".mp4"; }

  function renderPages(bb) {
    const host = $("#demo-pages");
    const count = bb.pageSize ? Math.ceil(bb.scenes.length / bb.pageSize) : 1;
    cmp.page = 0;
    host.replaceChildren();
    host.hidden = count < 2;
    if (host.hidden) return;
    for (let i = 0; i < count; i++) {
      const b = h("button", "", String(i + 1));
      b.type = "button";
      b.setAttribute("aria-label", `Page ${i + 1} of ${count}`);
      b.setAttribute("aria-controls", "stage");
      if (!i) b.setAttribute("aria-current", "page");
      b.onclick = () => {
        if (cmp.page === i) return;
        host.children[cmp.page].removeAttribute("aria-current");
        b.setAttribute("aria-current", "page");
        cmp.page = i;
        buildStage();
      };
      host.appendChild(b);
    }
  }

  function buildGallery(stage, bb) {
    stage.className = "demo-gallery";
    const autoplay = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const resume = new Set();
    if ("IntersectionObserver" in window) {
      cmp.observer = new IntersectionObserver(entries => {
        for (const { target: v, isIntersecting } of entries) {
          if (!v.isConnected) continue;
          if (isIntersecting) {
            const first = !v.hasAttribute("src");
            if (first) v.src = v.dataset.src;
            if ((first && autoplay) || resume.delete(v)) {
              v.play().catch(() => { v.controls = true; });
            }
          } else if (!v.paused) {
            // Only resume clips that were playing when they left the viewport.
            resume.add(v);
            v.pause();
          }
        }
      });
    }
    const size = bb.pageSize || bb.scenes.length;
    const start = cmp.page * size;
    for (const scene of bb.scenes.slice(start, start + size)) {
      const v = h("video");
      v.muted = v.defaultMuted = v.loop = v.playsInline = true;
      v.preload = "none";
      v.tabIndex = 0;
      // Keep the recorded key presses visible until the viewer interacts.
      v.controls = !autoplay || !cmp.observer;
      if (!v.controls) {
        const showControls = () => { v.controls = true; };
        for (const event of ["pointerenter", "pointerdown", "focus"]) {
          v.addEventListener(event, showControls, { once: true });
        }
      }
      v.setAttribute("aria-label", bb.label + " — " + scene.title);
      v.poster = bb.dir + scene.id + ".jpg";
      v.dataset.src = bb.dir + scene.id + ".mp4";
      stage.appendChild(v);
      if (cmp.observer) cmp.observer.observe(v);
      else v.src = v.dataset.src;
    }
  }

  function clearStage() {
    if (cmp.group) {
      cmp.group.destroy();
      cmp.group = null;
    } else {
      if (cmp.observer) cmp.observer.disconnect();
      cmp.observer = null;
      $$("#stage video").forEach(releaseVideo);
    }
    $("#stage").replaceChildren();
  }

  function buildStage() {
    clearStage();
    const stage = $("#stage");
    const bb = cmp.bb, scene = cmp.scene;
    const gallery = bb.layout === "gallery";
    $("#cmp-tools").hidden = gallery;
    if (gallery) {
      $("#scenes").replaceChildren();
      buildGallery(stage, bb);
      return;
    }
    stage.className = "stage grid";
    const videos = bb.methods.map(m => {
      const cell = h("div", "cell" + (m.ours ? " ours" : ""));
      const v = h("video"); v.src = src(scene, m);
      if (m.ours) v.poster = scene.dir + "poster.jpg";
      cell.append(v, h("span", "stage-label" + (m.ours ? " ours" : ""), m.label));
      stage.appendChild(cell);
      return v;
    });
    $$("video", stage).forEach(v => { v.preload = "auto"; });
    const fill = $("#cmp-scrub .scrub-fill"), time = $("#cmp-time");
    cmp.group = new SyncGroup(videos, {
      onTick: (t, d) => { fill.style.width = (100 * t / d) + "%"; time.textContent = fmtTime(t); }
    });
    bindPlayButton($("#cmp-play"), cmp.group);
    bindScrub($("#cmp-scrub"), cmp.group);
  }

  function renderScenes() {
    const host = $("#scenes");
    host.innerHTML = "";
    host.style.setProperty("--cols", Math.min(5, cmp.bb.scenes.length) || 5);
    cmp.bb.scenes.forEach((s, k) => {
      const b = h("button", "scene" + (s === cmp.scene ? " on" : ""),
        `<img src="${s.dir}poster.jpg" alt="" loading="lazy"><span class="t">${s.title}</span><span class="d">${s.duration} s rollout</span>`);
      b.type = "button";
      b.onclick = () => { cmp.scene = s; renderScenes(); buildStage(); };
      host.appendChild(b);
    });
  }

  function selectBackbone(id) {
    const bb = DATA.backbones.find(b => b.id === id);
    if (!bb || bb === cmp.bb) return;
    cmp.bb = bb;
    cmp.scene = bb.scenes[0] || null;
    renderPages(bb);

    $$("#cmp-backbone button").forEach(b => {
      b.classList.toggle("on", b.value === id);
      b.setAttribute("aria-pressed", String(b.value === id));
    });
    const body = $("#cmp-body");
    let empty = $("#cmp-empty");
    if (!cmp.scene) {
      clearStage();
      body.hidden = true;
      if (!empty) {
        empty = h("div", "cmp-empty", "Demos coming soon.");
        empty.id = "cmp-empty";
        body.after(empty);
      }
      empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;
    body.hidden = false;
    if (bb.layout !== "gallery") renderScenes();
    buildStage();
  }

  function initCompare() {
    if (!$("#compare") || !DATA.backbones.length) return;
    for (const bb of DATA.backbones) {
      const b = h("button", "", bb.label);
      b.type = "button";
      b.value = bb.id;
      if (bb.preview) b.appendChild(h("span", "tag-mini", "preview"));
      b.onclick = () => selectBackbone(bb.id);
      $("#cmp-backbone").appendChild(b);
    }
    selectBackbone(DATA.backbones[0].id);
    if ("IntersectionObserver" in window) {
      let wanted = true;
      new IntersectionObserver(([e]) => {
        const g = cmp.group;
        if (!g || !g.alive) return;
        if (e.isIntersecting) { if (wanted) g.play(); }
        else { wanted = g.playing; g.pause(); g.playing = wanted; }
      }, { threshold: 0.15 }).observe($("#compare"));
    }
    $$("a[data-backbone]").forEach(a => a.addEventListener("click", () => selectBackbone(a.dataset.backbone)));
  }

  /* ---------------- Results tables ---------------- */
  // Values from the paper (Table 2: WBench navigation split; Table 3: SANA-WM, 60 s, 480p).
  const RESULTS = {
    wbench: {
      cols: [["Overall", 1], ["Quality", 1], ["Consistency", 1], ["Interaction", 1], ["Setting", 1], ["Physical", 1], ["User rank", -1]],
      range: [65, 80],
      dec: [1, 1, 1, 1, 1, 1, 2],
      note: "WBench navigation split. User rank: average rank from 10 participants over 20 video groups (lower is better). All methods use Wan2.2-5B.",
      rows: [
        { name: "CSF", sub: "ours · causal teacher", ours: true, v: [75.7, 78.5, 81.7, 82.8, 77.1, 58.6, 1.67] },
        { name: "Self Forcing", sub: "SolarWM-5B · bidirectional teacher", v: [72.8, 76.2, 76.6, 81.0, 75.5, 54.8, 2.33] },
        { name: "Full CMD", sub: "causal teacher", v: [72.3, 76.6, 78.1, 80.0, 76.6, 50.1, 2.94] },
        { name: "CausVid", sub: "bidirectional teacher", v: [70.9, 75.0, 76.6, 78.2, 76.9, 48.0, 3.06] }
      ]
    },
    sana: {
      cols: [["VBench", 1], ["RotErr", -1], ["TransErr", -1], ["CamMC", -1], ["PSNR", 1], ["SSIM", 1], ["LPIPS", -1], ["ΔIQ", -1]],
      range: [65, 80],
      dec: [2, 2, 2, 2, 2, 4, 4, 2],
      note: "SANA-WM benchmark, 60 s at 480p. RotErr / TransErr / CamMC: camera-control error. PSNR / SSIM / LPIPS: revisit consistency. ΔIQ: imaging-quality drop from the first to the last 10 s.",
      simple: [
        { name: "CSF", sub: "ours · 5B", ours: true, v: [78.40, 9.88, 1.81, 1.85, 13.21, 0.2656, 0.5371, 5.19] },
        { name: "LingBot-World-Fast", sub: "14B", v: [78.34, 27.49, 2.50, 2.70, 12.59, 0.3156, 0.5853, 4.43] },
        { name: "HY-WorldPlay", sub: "8B", v: [77.46, 9.27, 1.79, 1.82, 14.31, 0.3388, 0.4490, 6.48] },
        { name: "Full CMD", sub: "5B", v: [76.93, 25.21, 2.42, 2.59, 12.49, 0.2475, 0.5867, 6.34] },
        { name: "Self Forcing", sub: "SolarWM-5B", v: [73.99, 20.64, 2.38, 2.50, 14.90, 0.4100, 0.5334, 24.31] },
        { name: "CausVid", sub: "5B", v: [68.91, 26.75, 2.61, 2.79, 11.94, 0.1738, 0.5992, 15.19] }
      ],
      hard: [
        { name: "CSF", sub: "ours · 5B", ours: true, v: [79.40, 19.86, 1.84, 1.99, 13.11, 0.2712, 0.5339, 3.42] },
        { name: "HY-WorldPlay", sub: "8B", v: [78.67, 23.28, 1.90, 2.09, 13.29, 0.2734, 0.4784, 4.21] },
        { name: "LingBot-World-Fast", sub: "14B", v: [78.39, 42.89, 2.55, 2.89, 12.61, 0.3035, 0.5774, 2.60] },
        { name: "Full CMD", sub: "5B", v: [77.26, 29.05, 2.08, 2.32, 12.69, 0.2591, 0.5855, 6.11] },
        { name: "Self Forcing", sub: "SolarWM-5B", v: [75.07, 28.61, 2.11, 2.33, 15.24, 0.3901, 0.5243, 19.67] },
        { name: "CausVid", sub: "5B", v: [70.18, 29.86, 2.18, 2.42, 11.96, 0.2186, 0.5383, 9.67] }
      ]
    }
  };

  function renderResults(tab) {
    const spec = tab === "wbench" ? RESULTS.wbench : RESULTS.sana;
    const rows = tab === "wbench" ? spec.rows : spec[tab];
    const [lo, hi] = spec.range;
    const best = spec.cols.map(([, dir], j) => {
      const vals = rows.map(r => r.v[j]);
      return dir > 0 ? Math.max(...vals) : Math.min(...vals);
    });
    // medals on the main (first) column
    const order = rows.map((r, i) => [r.v[0], i]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
    const medal = i => {
      const k = order.indexOf(i);
      return k < 3 ? `<span class="medal m${k + 1}">${k + 1}</span>` : '<span class="medal none"></span>';
    };
    const arrow = d => (d > 0 ? "↑" : "↓");

    let html = "<thead><tr><th>Method</th>" +
      spec.cols.map(([c, d], j) => `<th class="${j === 0 ? "main" : ""}">${c} ${arrow(d)}</th>`).join("") +
      "</tr></thead><tbody>";
    rows.forEach((r, i) => {
      html += `<tr class="${r.ours ? "ours" : ""}"><td>${r.name}<small>${r.sub}</small></td>`;
      r.v.forEach((x, j) => {
        if (j === 0) {
          const w = Math.max(0, Math.min(100, 100 * (x - lo) / (hi - lo)));
          html += `<td class="main"><div class="bar-cell">${medal(i)}<span class="bar-num">${x.toFixed(spec.dec[j])}</span>` +
            `<span class="bar"><i style="width:${w.toFixed(1)}%"></i></span></div></td>`;
        } else {
          html += `<td class="${x === best[j] ? "best" : ""}">${x.toFixed(spec.dec[j])}</td>`;
        }
      });
      html += "</tr>";
    });
    $("#rtable").innerHTML = html + "</tbody>";
    $("#rtable-note").textContent = spec.note + " Bold: best in column.";
    $$("#result-tabs .chip").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
  }

  function initResults() {
    if (!$("#rtable")) return;
    $$("#result-tabs .chip").forEach(b => (b.onclick = () => renderResults(b.dataset.tab)));
    renderResults("wbench");
  }

  /* ---------------- BibTeX ---------------- */
  function initBib() {
    const btn = $("#copy-bib");
    if (!btn) return;
    btn.onclick = async () => {
      const text = $("#bib-text").textContent;
      try { await navigator.clipboard.writeText(text); }
      catch {
        const r = document.createRange(); r.selectNodeContents($("#bib-text"));
        const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand("copy"); s.removeAllRanges();
      }
      btn.classList.add("done"); btn.setAttribute("aria-label", "Copied");
      setTimeout(() => { btn.classList.remove("done"); btn.setAttribute("aria-label", "Copy BibTeX"); }, 1500);
    };
  }

  initTeaser(); initResults(); initCompare(); initBib();
})();
