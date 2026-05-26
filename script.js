"use strict";

const FACTIONS = {
  KINETIX_STRAY: {
    primary: [223, 255, 0],
    secondary: [252, 238, 9],
    cssP: "#DFFF00",
    cssS: "#FCEE09",
    ghostLife: 90,
    ghostSize: 22,
    ghostStyle: "ring",
    gridEnabled: false,
  },
  VULKAN_HEAVY: {
    primary: [255, 0, 85],
    secondary: [255, 0, 127],
    cssP: "#FF0055",
    cssS: "#FF007F",
    ghostLife: 60,
    ghostSize: 28,
    ghostStyle: "diamond",
    gridEnabled: false,
  },
  SPECTRA_TACTICAL: {
    primary: [0, 229, 255],
    secondary: [0, 255, 136],
    cssP: "#00E5FF",
    cssS: "#00FF88",
    ghostLife: 50,
    ghostSize: 16,
    ghostStyle: "cross",
    gridEnabled: true,
  },
};

const sndBgm = new Audio("ambient.mp3");
const sndVent = new Audio("air-release.mp3");
const sndAlarm = new Audio("alarm.mp3");

sndBgm.loop = true;
sndBgm.volume = 0;
sndVent.volume = 0.5;
sndAlarm.loop = true;
sndAlarm.volume = 0.35;

const CyberwareEngine = {
  faction: null,
  sketch: null,
  psychosisEl: null,
  mutatorRAF: null,
  prevTier: 1,
  scramFrame: 0,
  panelRect: null,

  tier: 1,
  synapseLoad: 0,
  humanity: 100,
  smoothVel: 0,
  fps: 60,
  psychosis: false,
  _t3Frames: 0,
  _stillFrames: 0,

  controls: {
    decayRate: 0.6,
    glitchAmt: 0.3,
    density: 0.5,
    threshold: 0.4,
  },
};

const GLYPHS = "!@#$%^&*01<>[]{}|\\/?";
function scramble(n) {
  let s = "";
  for (let i = 0; i < n; i++)
    s += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
  return s;
}

function getPanelRect() {
  if (CyberwareEngine.panelRect) return CyberwareEngine.panelRect;
  const el = document.getElementById("hud-bottomright");
  if (!el) return null;
  CyberwareEngine.panelRect = el.getBoundingClientRect();
  return CyberwareEngine.panelRect;
}

window.addEventListener("resize", () => {
  CyberwareEngine.panelRect = null;
});

function mouseOverPanel(mx, my) {
  const r = getPanelRect();
  return r
    ? mx >= r.left && mx <= r.right && my >= r.top && my <= r.bottom
    : false;
}

(function bootTypewriter() {
  const lines = [
    "[!] UNLEASHED NEURAL LINK DETECTED.",
    "[!] BIOMETRIC SCAN FAILED — ENTITY UNREGISTERED.",
    "[>] ILLEGAL CYBERWARE STACK: 14 MODULES FOUND.",
    "[>] FIRMWARE REQUIRED TO OVERCLOCK SANDEVISTAN.",
  ];
  const el = document.getElementById("boot-typewriter");
  let li = 0,
    ci = 0;

  function tick() {
    if (li >= lines.length) {
      const cur = document.createElement("span");
      cur.className = "tw-cursor";
      el.appendChild(cur);
      return;
    }
    if (ci === 0) {
      const row = document.createElement("div");
      row.id = "tw-row-" + li;
      el.appendChild(row);
    }
    document.getElementById("tw-row-" + li).textContent += lines[li][ci++];
    if (ci >= lines[li].length) {
      li++;
      ci = 0;
      setTimeout(tick, 200);
    } else setTimeout(tick, 22 + Math.random() * 18);
  }
  tick();
})();

document.querySelectorAll(".faction-btn").forEach((btn) => {
  btn.addEventListener("click", () => selectFaction(btn.dataset.faction));
});

function selectFaction(key) {
  const e = CyberwareEngine;
  const f = FACTIONS[key];

  e.faction = key;
  e.panelRect = null;

  document.documentElement.style.setProperty("--fp", f.cssP);
  document.documentElement.style.setProperty("--fs", f.cssS);
  document.body.classList.add("faction-active");
  setWidget("hud-firmware", key, "");

  document.getElementById("boot-overlay").classList.add("fade-out");
  document.getElementById("workspace").classList.remove("hidden");

  Object.assign(e, {
    tier: 1,
    synapseLoad: 0,
    humanity: 100,
    smoothVel: 0,
    fps: 60,
    psychosis: false,
    _t3Frames: 0,
    _stillFrames: 0,
  });

  sndBgm
    .play()
    .then(() => {
      const targetVolume = 0.2;
      const fadeInterval = setInterval(() => {
        if (sndBgm.volume < targetVolume) {
          sndBgm.volume = Math.min(targetVolume, sndBgm.volume + 0.01);
        } else {
          clearInterval(fadeInterval);
        }
      }, 50);
    })
    .catch((err) =>
      console.log("Sensory interface initialization failed:", err)
    );

  setTimeout(() => {
    if (e.sketch) {
      e.sketch.remove();
      e.sketch = null;
    }
    e.sketch = new p5(
      sketchFactory,
      document.getElementById("canvas-container")
    );
    startHudMutator();
  }, 300);
}

document.getElementById("btn-purge").addEventListener("click", () => {
  const e = CyberwareEngine;
  if (e.sketch) e.sketch._purge();
  e.synapseLoad = Math.max(0, e.synapseLoad - 0.3);
  if (e.tier === 3) exitPsychosis();
});

document.getElementById("btn-hotswap").addEventListener("click", () => {
  const e = CyberwareEngine;

  sndBgm.pause();
  sndBgm.currentTime = 0;
  sndAlarm.pause();
  sndAlarm.currentTime = 0;
  sndBgm.volume = 0;

  if (e.sketch) {
    e.sketch.remove();
    e.sketch = null;
  }
  stopHudMutator();

  document.body.classList.remove("faction-active", "t2", "t3");
  document.getElementById("boot-overlay").classList.remove("fade-out");
  document.getElementById("workspace").classList.add("hidden");
  e.faction = null;
  e.panelRect = null;
  exitPsychosis();
  resetHudToStable();
});

function wireSlider(sliderId, valId, key, transform) {
  const slider = document.getElementById(sliderId);
  const label = document.getElementById(valId);
  slider.addEventListener("input", () => {
    CyberwareEngine.controls[key] = transform(+slider.value);
    label.textContent = slider.value + "%";
    CyberwareEngine.panelRect = null;
  });
}
wireSlider("slider-decay", "val-decay", "decayRate", (n) => n / 100);
wireSlider("slider-glitch", "val-glitch", "glitchAmt", (n) => n / 100);
wireSlider("slider-density", "val-density", "density", (n) => n / 100);
wireSlider("slider-thresh", "val-thresh", "threshold", (n) => n / 100);

function triggerGlitchFlash(duration, cb) {
  const el = document.getElementById("glitch-flash");
  el.classList.remove("active");
  void el.offsetWidth;
  el.classList.add("active");
  setTimeout(() => {
    el.classList.remove("active");
    if (cb) cb();
  }, duration);
}

function buildPsychosisOverlay() {
  if (document.getElementById("psychosis-overlay")) return;
  const el = document.createElement("div");
  el.id = "psychosis-overlay";
  el.innerHTML = `
    <div class="psycho-line l1">FATAL ERROR // HUMANITY_0</div>
    <div class="psycho-line l2">LINK_CORRUPTED // NEURAL_STACK_OVERFLOW</div>
    <div class="psycho-line l3">STOP MOVING — AWAITING NEURAL COOLDOWN</div>`;
  document.body.appendChild(el);
  CyberwareEngine.psychosisEl = el;
}

function showPsychosisOverlay() {
  buildPsychosisOverlay();
  CyberwareEngine.psychosisEl.classList.add("active");
}

function hidePsychosisOverlay() {
  CyberwareEngine.psychosisEl?.classList.remove("active");
}

function startHudMutator() {
  if (CyberwareEngine.mutatorRAF)
    cancelAnimationFrame(CyberwareEngine.mutatorRAF);
  const loop = () => {
    mutateDom();
    CyberwareEngine.mutatorRAF = requestAnimationFrame(loop);
  };
  CyberwareEngine.mutatorRAF = requestAnimationFrame(loop);
}

function stopHudMutator() {
  cancelAnimationFrame(CyberwareEngine.mutatorRAF);
  CyberwareEngine.mutatorRAF = null;
}

function mutateDom() {
  const e = CyberwareEngine;
  e.scramFrame++;

  if (e.tier !== e.prevTier) {
    onTierChange(e.tier);
    e.prevTier = e.tier;
  }

  const fill = document.getElementById("synapse-fill");
  const pct = document.getElementById("synapse-pct");
  if (fill) {
    fill.style.width = (e.synapseLoad * 100).toFixed(1) + "%";
    fill.classList.toggle("t2", e.tier === 2);
    fill.classList.toggle("t3", e.tier === 3);
  }
  if (pct) pct.textContent = Math.round(e.synapseLoad * 100) + "%";

  if (e.tier === 2) {
    const secs = e._t3Frames / 60;
    const hf = document.getElementById("heat-fill");
    const ht = document.getElementById("heat-timer");
    if (hf) hf.style.width = ((1 - secs / 3.0) * 100).toFixed(1) + "%";
    if (ht) ht.textContent = Math.max(0, 3.0 - secs).toFixed(1) + "s";
  }

  if (e.tier === 3) {
    const prog = Math.min(1, e._stillFrames / 120);
    const cf = document.getElementById("cooldown-fill");
    const cp = document.getElementById("cooldown-pct");
    if (cf) cf.style.width = (prog * 100).toFixed(1) + "%";
    if (cp) cp.textContent = Math.round(prog * 100) + "%";
  }

  const hBar = document.getElementById("humanity-bar");
  const notch = document.getElementById("danger-notch");
  if (hBar) hBar.style.width = Math.max(0, e.humanity).toFixed(1) + "%";
  if (notch) notch.classList.toggle("active", e.humanity < 40 || e.tier >= 2);

  if (e.tier === 1) {
    setWidget("hud-fps", String(Math.round(e.fps)).padStart(2, "0"), "");
    setWidget("hud-firmware", e.faction || "--", "");
    setWidget(
      "hud-humanity",
      String(Math.round(e.humanity)),
      e.humanity < 30 ? "critical" : ""
    );
    setWidget("hud-velocity", e.smoothVel.toFixed(1), "");
    fixHumanityUnit();
  }

  if (e.tier === 2) {
    const gFps =
      e.scramFrame % 5 === 0
        ? scramble(2)
        : String(Math.round(e.fps)).padStart(2, "0");
    const gVel = (
      e.smoothVel + (e.scramFrame % 3 === 0 ? Math.random() * 2 - 1 : 0)
    ).toFixed(1);
    setWidget("hud-fps", gFps, "jitter");
    setWidget("hud-firmware", e.faction || "--", "");
    setWidget(
      "hud-humanity",
      String(Math.round(e.humanity)),
      e.humanity < 60 ? "critical jitter" : "jitter"
    );
    setWidget("hud-velocity", gVel, "jitter");
    fixHumanityUnit();
  }

  if (e.tier === 3) {
    setWidget("hud-fps", scramble(2), "scrambled");
    setWidget(
      "hud-firmware",
      e.scramFrame % 6 === 0 ? scramble(12) : e.faction || "",
      "scrambled"
    );
    setWidget("hud-humanity", scramble(2), "scrambled critical");
    setWidget("hud-velocity", scramble(4), "scrambled");
  }

  if (e.scramFrame % 90 === 0) pushAlertLog(e.tier, e.synapseLoad, e.humanity);
}

function setWidget(id, text, classes) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = text;
  el.className =
    "mw-value " +
    (id === "hud-firmware" ? "mw-firmware " : "") +
    (id === "hud-humanity" ? "mw-big " : "") +
    (id === "hud-velocity" ? "mw-med " : "") +
    classes;
}

function fixHumanityUnit() {
  const el = document.getElementById("hud-humanity");
  if (!el || el.classList.contains("scrambled") || el.querySelector(".mw-unit"))
    return;
  const num = el.textContent.replace("%", "");
  el.textContent = "";
  el.appendChild(document.createTextNode(num));
  const unit = document.createElement("span");
  unit.className = "mw-unit";
  unit.textContent = "%";
  el.appendChild(unit);
}

function onTierChange(newTier) {
  document.body.classList.remove("t2", "t3");
  ["overload-warning", "heat-wrap", "cooldown-wrap"].forEach((id) => {
    document.getElementById(id)?.classList.add("hidden");
  });

  if (newTier === 1) {
    resetHudToStable();
    hidePsychosisOverlay();
    addAlertLog("› COOLING — NEURAL LINK RESTORING");
  }
  if (newTier === 2) {
    document.body.classList.add("t2");
    document.getElementById("overload-warning")?.classList.remove("hidden");
    document.getElementById("heat-wrap")?.classList.remove("hidden");
    triggerGlitchFlash(180);
    addAlertLog("⚠ OVERCLOCK — SYNAPSE LOAD CRITICAL");
  }
  if (newTier === 3) {
    document.body.classList.add("t3");
    document.getElementById("overload-warning")?.classList.remove("hidden");
    document.getElementById("cooldown-wrap")?.classList.remove("hidden");
    showPsychosisOverlay();
    triggerGlitchFlash(400);
    addAlertLog("!! CYBERPSYCHOSIS — HUMANITY_0");
  }
}

function resetHudToStable() {
  document.body.classList.remove("t2", "t3");
  ["overload-warning", "heat-wrap", "cooldown-wrap"].forEach((id) => {
    document.getElementById(id)?.classList.add("hidden");
  });
  hidePsychosisOverlay();
  const fill = document.getElementById("synapse-fill");
  if (fill) {
    fill.classList.remove("t2", "t3");
    fill.style.width = "0%";
  }
  const pct = document.getElementById("synapse-pct");
  if (pct) pct.textContent = "0%";
  document.getElementById("danger-notch")?.classList.remove("active");
  CyberwareEngine.prevTier = 1;
}

function exitPsychosis() {
  const e = CyberwareEngine;
  e.tier = 1;
  e.psychosis = false;
  e._t3Frames = 0;
  e._stillFrames = 0;
  sndAlarm.pause();
  sndAlarm.currentTime = 0;
  sndBgm.volume = 0.2;
  sndBgm.play().catch(() => {});
  hidePsychosisOverlay();
  resetHudToStable();
}

function pushAlertLog(tier, load, humanity) {
  const msgs = {
    1: "› LOAD: " + Math.round(load * 100) + "% — NORMAL",
    2:
      "⚡ OVERCLOCK: LOAD " +
      Math.round(load * 100) +
      "% | HUM " +
      Math.round(humanity) +
      "%",
    3: "!! PSYCHOSIS ACTIVE — STOP MOVING TO RECOVER",
  };
  addAlertLog(msgs[tier] || "");
}

function addAlertLog(msg) {
  const log = document.getElementById("alert-log");
  if (!log || !msg) return;
  const d = document.createElement("div");
  d.className = "alog-line";
  d.textContent = msg;
  log.appendChild(d);
  while (log.children.length > 5) log.removeChild(log.firstChild);
}

function sketchFactory(p) {
  const e = CyberwareEngine;
  const F = FACTIONS[e.faction];
  const ctrl = e.controls;

  let ghosts = [];
  let bursts = [];
  let shockwaves = [];

  let pgBg;
  let prevX = 0,
    prevY = 0;
  let scanY = 0,
    frameN = 0,
    gridA = 0;

  let t3Frames = 0;
  let stillFrames = 0;
  const T3_TRIGGER = 180;
  const COOL_FRAMES = 120;

  p._purge = () => {
    ghosts.length = 0;
    bursts.length = 0;
    shockwaves.length = 0;
    pgBg.clear();
    pgBg.background(8, 8, 12);
  };

  p.setup = () => {
    const cnv = p.createCanvas(window.innerWidth, window.innerHeight);
    cnv.parent("canvas-container");
    p.frameRate(60);
    pgBg = p.createGraphics(p.width, p.height);
    pgBg.background(8, 8, 12);
    prevX = p.mouseX;
    prevY = p.mouseY;
  };

  p.windowResized = () => {
    p.resizeCanvas(window.innerWidth, window.innerHeight);
    const old = pgBg;
    pgBg = p.createGraphics(p.width, p.height);
    pgBg.background(8, 8, 12);
    pgBg.image(old, 0, 0, p.width, p.height);
    old.remove();
    e.panelRect = null;
  };

  p.draw = () => {
    frameN++;
    const dx = p.mouseX - prevX;
    const dy = p.mouseY - prevY;
    let rawVel = Math.sqrt(dx * dx + dy * dy);
    const overPanel = mouseOverPanel(p.mouseX, p.mouseY);

    if (overPanel) {
      rawVel = 0;
      e.smoothVel = 0;
    } else {
      e.smoothVel = p.lerp(e.smoothVel, rawVel, 0.22);
    }

    prevX = p.mouseX;
    prevY = p.mouseY;

    const velThresh = 18 + ctrl.threshold * 52;
    const velRatio = p.constrain(e.smoothVel / velThresh, 0, 1);

    if (e.psychosis) {
      if (e.smoothVel < 1.5) {
        stillFrames++;
        e.synapseLoad = Math.max(0, e.synapseLoad - 0.005);
      } else {
        stillFrames = 0;
      }
      e._stillFrames = stillFrames;

      if (e.synapseLoad <= 0) {
        e.psychosis = false;
        e.synapseLoad = 0;
        e.humanity = 40;
        e.tier = 1;
        t3Frames = 0;
        stillFrames = 0;
        exitPsychosis();
      } else if (stillFrames >= COOL_FRAMES) {
        e.psychosis = false;
        e.synapseLoad = 0.25;
        e.humanity = 40;
        e.tier = 1;
        t3Frames = 0;
        stillFrames = 0;
        exitPsychosis();
      }
    } else {
      if (!overPanel) {
        if (velRatio > 0.6) {
          e.synapseLoad = Math.min(1, e.synapseLoad + 0.004 * (1 + velRatio));
          e.humanity = Math.max(0, e.humanity - 0.18);
          stillFrames = 0;
        } else {
          e.synapseLoad = Math.max(0, e.synapseLoad - 0.007);
          e.humanity = Math.min(100, e.humanity + 0.04);
        }
      }

      t3Frames =
        e.synapseLoad >= 1.0 ? t3Frames + 1 : Math.max(0, t3Frames - 2);
      e._t3Frames = t3Frames;

      if (t3Frames >= T3_TRIGGER || e.humanity <= 0) triggerPsychoticBreak();
    }

    e.tier = e.psychosis ? 3 : velRatio > 0.6 ? 2 : 1;

    let shX = 0,
      shY = 0;
    if (e.tier === 2) {
      shX = p.random(-1, 1) * velRatio * 9 * ctrl.glitchAmt;
      shY = p.random(-1, 1) * velRatio * 6 * ctrl.glitchAmt;
    }
    if (e.tier === 3) {
      shX = p.random(-18, 18);
      shY = p.random(-14, 14);
    }

    if (frameN % 3 === 0) e.fps = p.frameRate();

    const clearA = p.map(ctrl.decayRate, 0, 1, 255, 5);
    pgBg.noStroke();
    pgBg.fill(8, 8, 12, clearA);
    pgBg.rect(0, 0, p.width, p.height);

    if (!(e.psychosis && e.smoothVel < 0.5)) spawnGhost(velRatio);
    dissolveInShockwaves();

    for (let i = ghosts.length - 1; i >= 0; i--) {
      const g = ghosts[i];
      g.age++;
      g.alpha = p.map(g.age, 0, g.maxLife, 255, 0);
      if (g.age >= g.maxLife || g.alpha <= 0) {
        ghosts.splice(i, 1);
        continue;
      }

      const a = g.alpha * (0.55 + ctrl.density * 0.45);
      const sz = g.size * (1 - (g.age / g.maxLife) * 0.35);

      if (e.tier === 3) {
        renderPixelDust(pgBg, g.x, g.y, sz, a, [g.r, g.g, g.b]);
      } else if (e.tier === 2 && ctrl.glitchAmt > 0.05) {
        const off = p.map(velRatio, 0, 1, 4, 45) * ctrl.glitchAmt;
        renderGhost(
          pgBg,
          g.x - off,
          g.y + p.random(-2, 2),
          sz,
          a * 0.7,
          [0, 229, 255],
          g.angle
        );
        renderGhost(
          pgBg,
          g.x + off,
          g.y + p.random(-2, 2),
          sz,
          a * 0.7,
          [255, 0, 127],
          g.angle
        );
        renderGhost(pgBg, g.x, g.y, sz * 0.75, a, [g.r, g.g, g.b], g.angle);
      } else {
        renderGhost(pgBg, g.x, g.y, sz, a, [g.r, g.g, g.b], g.angle);
      }
    }

    if (F.gridEnabled) {
      gridA = p.lerp(gridA, e.tier >= 2 ? 55 : 14, 0.04);
      drawGrid(pgBg, gridA);
    }

    p.push();
    p.translate(shX, shY);
    if (e.tier === 3) {
      p.filter(p.INVERT);
      p.image(pgBg, 0, 0);
      p.filter(p.INVERT);
    } else {
      p.image(pgBg, 0, 0);
    }
    p.pop();

    if (e.tier === 2 && ctrl.glitchAmt > 0.08 && frameN % 3 === 0)
      drawChromaticSlice(velRatio);

    drawScanlines();
    updateShockwaves();
    updateBursts();
    drawCursor(velRatio);
  };

  function triggerPsychoticBreak() {
    if (e.psychosis) return;
    e.psychosis = true;
    e.tier = 3;
    e.humanity = 0;
    e.synapseLoad = 1.0;
    t3Frames = 0;
    stillFrames = 0;
    ghosts.forEach((g) => {
      g.maxLife = g.age + 25;
    });
    sndBgm.pause();
    sndAlarm.play().catch(() => {});
    triggerGlitchFlash(600);
  }

  function spawnGhost(velRatio) {
    if (
      p.mouseX < 0 ||
      p.mouseX > p.width ||
      p.mouseY < 0 ||
      p.mouseY > p.height
    )
      return;
    if (p.random() > 0.28 + ctrl.density * 0.72 + velRatio * 0.6) return;

    const [r, g, b] = F.primary;
    const isPsycho = e.tier === 3;
    const lifeScale = 1 + ctrl.decayRate * 0.8;

    ghosts.push({
      x: p.mouseX + (isPsycho ? p.random(-12, 12) : 0),
      y: p.mouseY + (isPsycho ? p.random(-10, 10) : 0),
      alpha: 255,
      size: F.ghostSize * (1 + p.random(-0.25, 0.35)) * (1 + velRatio * 0.8),
      age: 0,
      maxLife: Math.floor(F.ghostLife * lifeScale * (isPsycho ? 0.45 : 1)),
      r,
      g,
      b,
      angle: p.atan2(p.mouseY - prevY, p.mouseX - prevX),
    });
    if (ghosts.length > 35) ghosts.shift();

    if (e.faction === "VULKAN_HEAVY" && velRatio > 0.35) {
      const count = Math.floor(velRatio * 5 * ctrl.density);
      for (let i = 0; i < count; i++) {
        ghosts.push({
          x: p.mouseX + p.random(-22, 22),
          y: p.mouseY + p.random(-22, 22),
          alpha: 255,
          size: F.ghostSize * p.random(0.15, 0.45),
          age: 0,
          maxLife: Math.floor(F.ghostLife * 0.36),
          r,
          g,
          b,
          angle: p.random(p.TWO_PI),
        });
        if (ghosts.length > 35) ghosts.shift();
      }
    }
  }

  function renderGhost(g, x, y, sz, alpha, col, angle) {
    const [r, c, b] = col;
    const scales = [2.2, 1.0, 0.52];
    const alphas = [0.08, 0.45, 1.0];
    const weights = [sz * 0.45, 2, 1];

    g.push();
    g.translate(x, y);
    g.rotate(angle);
    g.noFill();

    for (let layer = 0; layer < 3; layer++) {
      const s = sz * scales[layer];
      const a = alpha * alphas[layer];
      g.strokeWeight(weights[layer]);
      g.stroke(r, c, b, a);

      switch (F.ghostStyle) {
        case "ring":
          g.ellipse(0, 0, s, s);
          break;

        case "diamond": {
          const h = s * 0.5;
          g.beginShape();
          g.vertex(0, -h);
          g.vertex(h, 0);
          g.vertex(0, h);
          g.vertex(-h, 0);
          g.endShape(p.CLOSE);
          break;
        }

        case "cross": {
          const arm = s * 0.5;
          const gap = sz * 0.14;
          g.ellipse(0, 0, s, s);
          if (layer > 0) {
            g.line(-arm, 0, -gap, 0);
            g.line(gap, 0, arm, 0);
            g.line(0, -arm, 0, -gap);
            g.line(0, gap, 0, arm);
          }
          break;
        }
      }
    }

    if (F.ghostStyle === "cross") {
      const t = sz * 0.28;
      g.strokeWeight(0.7);
      g.stroke(r, c, b, alpha * 0.55);
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].forEach(([sx, sy]) => {
        g.line(sx * t, sy * (t - 3), sx * t, sy * t);
        g.line(sx * (t - 3), sy * t, sx * t, sy * t);
      });
    }

    g.noStroke();
    g.fill(r, c, b, alpha);
    const dotSize = F.ghostStyle === "cross" ? 2.5 : 3;
    g.ellipse(0, 0, dotSize, dotSize);
    g.pop();
  }

  function renderPixelDust(g, x, y, sz, alpha, col) {
    const [r, c, b] = col;
    g.noStroke();
    for (let i = 0; i < Math.floor(6 + sz * 0.4); i++) {
      const ox = p.random(-sz, sz);
      const oy = p.random(-sz * 0.7, sz * 0.7);
      const ps = p.random(1, sz * 0.25);
      g.fill(
        p.lerp(r, 255, p.random(0.3, 0.8)),
        p.lerp(c, 0, p.random(0.5, 1.0)),
        p.lerp(b, 60, p.random(0.3, 0.8)),
        alpha * p.random(0.3, 1.0)
      );
      g.rect(x + ox, y + oy, ps, ps);
    }
  }

  function drawGrid(g, a) {
    const [r, cr, b] = F.primary;
    g.stroke(r, cr, b, a);
    g.strokeWeight(0.4);
    for (let x = 0; x < p.width; x += 60) g.line(x, 0, x, p.height);
    for (let y = 0; y < p.height; y += 60) g.line(0, y, p.width, y);
  }

  function drawChromaticSlice(velRatio) {
    const count = Math.floor(ctrl.glitchAmt * velRatio * 7);
    for (let i = 0; i < count; i++) {
      const sy = p.random(p.height);
      const sh = p.random(2, 12);
      const off = p.random(-45, 45) * ctrl.glitchAmt * velRatio;
      p.push();
      p.blendMode(p.ADD);
      p.tint(0, 229, 255, 58);
      p.image(
        pgBg,
        off,
        0,
        p.width,
        p.height,
        0,
        sy,
        p.width,
        sh,
        0,
        sy,
        p.width,
        sh
      );
      p.tint(255, 0, 127, 58);
      p.image(
        pgBg,
        -off,
        0,
        p.width,
        p.height,
        0,
        sy,
        p.width,
        sh,
        0,
        sy,
        p.width,
        sh
      );
      p.blendMode(p.BLEND);
      p.noTint();
      p.pop();
    }
  }

  function drawScanlines() {
    scanY = (scanY + 0.6) % 4;
    p.noStroke();
    for (let y = Math.floor(scanY); y < p.height; y += 4) {
      p.fill(0, 0, 0, 20);
      p.rect(0, y, p.width, 1);
    }
    if (frameN % 90 < 2) {
      p.fill(255, 255, 255, 6);
      p.rect(0, (frameN * 3) % p.height, p.width, 2);
    }
  }

  function drawCursor(velRatio) {
    const mx = p.mouseX,
      my = p.mouseY;
    const sz = p.map(velRatio, 0, 1, 11, 28);
    const [r, g, b] = e.tier >= 2 ? [255, 26, 26] : F.primary;
    const a = e.tier >= 2 ? 255 : 205;

    p.push();
    p.noFill();
    p.push();
    p.translate(mx, my);
    p.rotate(frameN * (e.tier === 3 ? 0.12 : 0.032));
    p.stroke(r, g, b, a * 0.45);
    p.strokeWeight(0.8);
    p.rect(-sz * 0.6, -sz * 0.6, sz * 1.2, sz * 1.2);
    p.pop();
    const gap = 5,
      arm = sz + 7;
    p.stroke(r, g, b, a);
    p.strokeWeight(e.tier === 3 ? 2 : 1);
    p.line(mx - arm, my, mx - gap, my);
    p.line(mx + gap, my, mx + arm, my);
    p.line(mx, my - arm, mx, my - gap);
    p.line(mx, my + gap, mx, my + arm);
    p.noStroke();
    p.fill(r, g, b, a * 0.06);
    p.ellipse(mx, my, sz * 3, sz * 3);
    p.fill(r, g, b, a);
    p.ellipse(mx, my, 3, 3);
    p.pop();
  }

  p.mouseClicked = () => {
    e.synapseLoad = Math.max(0, e.synapseLoad - 0.3);
    sndVent.currentTime = 0;
    sndVent.play().catch(() => {});
    addAlertLog("⚡ NEURAL VENT — PRESSURE RELEASED −30%");

    shockwaves.push({
      x: p.mouseX,
      y: p.mouseY,
      r: 0,
      maxR: 180 + ctrl.density * 120,
      life: 1.0,
      decay: 0.018,
    });

    const [r, g, b] = F.primary;
    const count = Math.floor(55 + ctrl.density * 100 + e.smoothVel * 2.5);
    for (let i = 0; i < count; i++) {
      const angle = p.random(p.TWO_PI);
      const speed = p.random(1.5, 14 + e.smoothVel * 0.5);
      bursts.push({
        x: p.mouseX,
        y: p.mouseY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r,
        g,
        b,
        life: 1.0,
        decay: p.random(0.014, 0.042),
        size: p.random(1.5, F.ghostSize * 0.5),
        square: p.random() < ctrl.glitchAmt * 0.5,
      });
    }

    pgBg.push();
    pgBg.noFill();
    pgBg.stroke(r, g, b, 190);
    pgBg.strokeWeight(1.5);
    [26, 54, 82].forEach((d) => pgBg.ellipse(p.mouseX, p.mouseY, d, d));
    pgBg.pop();

    if (e.tier >= 2) triggerGlitchFlash(150);
  };

  function dissolveInShockwaves() {
    shockwaves.forEach((sw) => {
      const nextR = sw.r + 14;
      for (let i = ghosts.length - 1; i >= 0; i--) {
        const d = p.dist(ghosts[i].x, ghosts[i].y, sw.x, sw.y);
        if (d > sw.r && d <= nextR + 10) ghosts[i].maxLife = ghosts[i].age + 6;
      }
    });
  }

  function updateShockwaves() {
    const [r, g, b] = F.primary;
    p.push();
    p.noFill();
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.r += 14;
      sw.life -= sw.decay;
      if (sw.r > sw.maxR || sw.life <= 0) {
        shockwaves.splice(i, 1);
        continue;
      }
      const a = sw.life * 200;
      p.stroke(r, g, b, a * 0.6);
      p.strokeWeight(2 - sw.life);
      p.ellipse(sw.x, sw.y, sw.r * 2, sw.r * 2);
      p.stroke(255, 255, 255, a * 0.14);
      p.strokeWeight(8 * sw.life);
      p.ellipse(sw.x, sw.y, (sw.r - 12) * 2, (sw.r - 12) * 2);
    }
    p.pop();
  }

  function updateBursts() {
    p.push();
    p.noStroke();
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.x += b.vx;
      b.y += b.vy;
      b.vx *= 0.91;
      b.vy *= 0.91;
      b.vy += 0.06;
      b.life -= b.decay;
      if (b.life <= 0) {
        bursts.splice(i, 1);
        continue;
      }
      p.fill(b.r, b.g, b.b, b.life * 215);
      const s = b.size * b.life;
      if (b.square) p.rect(b.x - s / 2, b.y - s / 2, s, s);
      else p.ellipse(b.x, b.y, s, s);
    }
    p.pop();
  }
}
