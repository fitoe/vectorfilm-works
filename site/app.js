/* ==========================================================================
   VF-STUDIO PIPELINE v3.0 OFFICIAL SITE INTERACTIONS
   ========================================================================== */

// 1. HERO PURE-VECTOR SCENE & ASPECT SWITCHER
const SCENES = [
  { src: "./assets/flagship/cover_16x9.png",         label: "旗舰成片 · 自动纯矢量电影封面（16:9 院线级主视觉）" },
  { src: "./assets/flagship/v5_s07_mirror_oracle.png", label: "第二幕 · 翠绿神谕过肩反打（6 头身绘本角色 + 哥特花窗）" },
  { src: "./assets/flagship/v5_s18_cottage_dwarfs.png", label: "第四幕 · 七矮人暖光木屋（参数化多色群像自动布阵）" },
  { src: "./assets/flagship/v5_s27_crystal_coffin.png", label: "第六幕 · 月夜水晶棺雪峰（丁达尔体积光束 + 4 层纵深）" },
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
    before: "./assets/flagship/v5_s05_queen_ask.png",
    after: "./assets/flagship/v5_s09_queen_order.png",
    leftPill: "紫罗兰暮光 · Proud",
    rightPill: "猩红暴怒 · Furious Order",
  },
  {
    before: "./assets/flagship/v5_s18_cottage_dwarfs.png",
    after: "./assets/flagship/v5_s24_peddler_apple.png",
    leftPill: "暖光木屋 · Dwarf Ensemble",
    rightPill: "乔装老妇 · Poisoned Apple",
  },
  {
    before: "./assets/flagship/v5_s27_crystal_coffin.png",
    after: "./assets/flagship/v5_s35_dawn_wedding.png",
    leftPill: "月夜水晶棺 · Crystal Summit",
    rightPill: "破晓婚礼 · Dawn Triumph",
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
