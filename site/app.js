/* ==========================================================================
   VF-STUDIO PIPELINE v3.0 OFFICIAL SITE INTERACTIONS
   ========================================================================== */

// 1. HERO PURE-VECTOR SCENE & ASPECT SWITCHER
const SCENES = [
  { src: "./assets/flagship/s01_hall_establish.png", label: "旗舰示范片 · 魔镜大殿静默建置镜（100% 纯矢量实渲染）" },
  { src: "./assets/flagship/s05_mirror_verdict.png", label: "旗舰示范片 · 翠绿神谕过肩反打（Master Rig v6 + SDL v2）" },
  { src: "./assets/flagship/s08_crimson_wrath.png",  label: "旗舰示范片 · 猩红暴怒特写（Furious 表情槽位 + 荷兰角）" },
  { src: "./assets/flagship/s09_forest_moon.png",    label: "旗舰示范片 · 月夜松林生态（丁达尔体积光束 + 4 层纵深）" },
];

const heroImg = document.getElementById("hero-img");
const stageCaption = document.getElementById("stage-caption");
const reframeMask = document.getElementById("reframe-mask");

document.getElementById("scene-tabs")?.addEventListener("click", (e) => {
  const btn = e.target.closest(".scene-tab");
  if (!btn) return;
  const scene = SCENES[Number(btn.dataset.idx)];
  if (!scene) return;
  document.querySelectorAll(".scene-tab").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  heroImg.src = scene.src;
  heroImg.alt = scene.label;
  stageCaption.textContent = scene.label;
});

document.querySelector(".aspect-switch")?.addEventListener("click", (e) => {
  const btn = e.target.closest(".aspect-btn");
  if (!btn) return;
  document.querySelectorAll(".aspect-btn").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  reframeMask.classList.toggle("visible", btn.dataset.aspect === "9:16");
});

// 2. COLOR SCRIPT & EXPRESSION VARIANT COMPARATOR
const PAIRS = [
  {
    before: "./assets/flagship/s03_queen_ask.png",
    after: "./assets/flagship/s08_crimson_wrath.png",
    leftPill: "紫罗兰暮光 · Proud",
    rightPill: "猩红暴怒 · Furious CU",
  },
  {
    before: "./assets/flagship/s01_hall_establish.png",
    after: "./assets/flagship/s05_mirror_verdict.png",
    leftPill: "默认暮光 · Default Twilight",
    rightPill: "翠绿神谕 · Emerald Oracle",
  },
  {
    before: "./assets/flagship/s09_forest_moon.png",
    after: "./assets/flagship/s11_forest_ots.png",
    leftPill: "月夜建置 · ELS Establish",
    rightPill: "密林对峙 · OTS Dialogue",
  },
];

const cmpSlider = document.getElementById("cmp-slider");
const cmpAfterWrap = document.getElementById("cmp-after-wrap");
const cmpLine = document.getElementById("cmp-line");
const cmpPillLeft = document.getElementById("cmp-pill-left");
const cmpPillRight = document.getElementById("cmp-pill-right");

cmpSlider?.addEventListener("input", (e) => {
  const v = Number(e.target.value);
  cmpAfterWrap.style.clipPath = `inset(0 0 0 ${v}%)`;
  cmpLine.style.left = `${v}%`;
});

document.getElementById("pair-switch")?.addEventListener("click", (e) => {
  const btn = e.target.closest(".pair-btn");
  if (!btn) return;
  const pair = PAIRS[Number(btn.dataset.pair)];
  if (!pair) return;
  document.querySelectorAll(".pair-btn").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  document.getElementById("cmp-before").src = pair.before;
  document.getElementById("cmp-after").src = pair.after;
  if (cmpPillLeft) cmpPillLeft.textContent = pair.leftPill;
  if (cmpPillRight) cmpPillRight.textContent = pair.rightPill;
});
