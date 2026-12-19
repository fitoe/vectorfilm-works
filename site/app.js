/* ==========================================================================
   VF-FRAMEWORK v5.0 OFFICIAL SITE INTERACTIONS
   ========================================================================== */

// 1. HERO PURE-VECTOR SHOWCASE SWITCHER
const HERO_SCENES = [
  {
    src: "./assets/showcase/snow-white-cover.png",
    label: "《白雪公主》· 16:9 绘本剧场纯矢量海报封面（WebGPU 实时渲染）",
  },
  {
    src: "./assets/showcase/snow-white-mirror.png",
    label: "《白雪公主》· 魔镜大殿五层视差 + 色彩脚本光影包裹（Storybook）",
  },
  {
    src: "./assets/showcase/snow-white-coffin.png",
    label: "《白雪公主》· 水晶棺双层三明治容器 + 昏迷躺姿世界状态推断",
  },
  {
    src: "./assets/showcase/match-girl-cover.png",
    label: "《卖火柴的小女孩》· 寒雪街巷暖光剧场版（零硬编码盲测成片）",
  },
  {
    src: "./assets/showcase/droplet-scene.png",
    label: "《一滴水的旅程》· Kurzgesagt 几何科普风格 + 太阳微距物理隐喻",
  },
];

const heroImg = document.getElementById("hero-img");
const stageCaption = document.getElementById("stage-caption");
const reframeMask = document.getElementById("reframe-mask");

document.getElementById("scene-tabs")?.addEventListener("click", (e) => {
  const btn = e.target.closest(".scene-tab");
  if (!btn) return;
  const item = HERO_SCENES[Number(btn.dataset.idx)];
  if (!item) return;
  document.querySelectorAll(".scene-tab").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  heroImg.src = item.src;
  heroImg.alt = item.label;
  stageCaption.textContent = item.label;
});

document.querySelector(".aspect-switch")?.addEventListener("click", (e) => {
  const btn = e.target.closest(".aspect-btn");
  if (!btn) return;
  document.querySelectorAll(".aspect-btn").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  reframeMask.classList.toggle("visible", btn.dataset.aspect === "9:16");
});

// 2. LIVE `/api/works` AUTO-DISCOVERY GALLERY (WITH STATIC GITHUB PAGES FALLBACK)
const FALLBACK_WORKS = [
  {
    title: "白雪公主",
    style: "storybook",
    aspects: ["16:9"],
    shot_count: 41,
    duration: 207.5,
    cover_url: "./assets/showcase/snow-white-cover.png",
    desc: "8 幕 43 镜导演剪辑版 · 乔装变身、水晶棺双层三明治容器、昏迷躺姿与苏醒微表情完整演绎。",
  },
  {
    title: "卖火柴的小女孩",
    style: "storybook",
    aspects: ["16:9", "9:16"],
    shot_count: 14,
    duration: 64.2,
    cover_url: "./assets/showcase/match-girl-cover.png",
    desc: "零硬编码盲测作品 · 寒夜飞雪与暖灯幻境冷暖对比，原生横竖屏双构图交付。",
  },
  {
    title: "一滴水的旅程",
    style: "kurzgesagt",
    aspects: ["16:9", "9:16"],
    shot_count: 12,
    duration: 58.6,
    cover_url: "./assets/showcase/droplet-cover.png",
    desc: "Kurzgesagt 几何动态图形科普风格 · 海洋蒸发到云层凝结的纯矢量科学叙事。",
  },
];

function renderWorksGrid(works, isLive) {
  const grid = document.getElementById("live-works-grid");
  if (!grid) return;

  grid.innerHTML = works
    .map((w) => {
      const isMg = w.style === "kurzgesagt";
      const pillClass = isMg ? "mg" : "sb";
      const pillText = isMg ? "KURZGESAGT MG" : "STORYBOOK THEATRE";
      const aspectsText = (w.aspects || ["16:9"]).join(" + ");
      const linksHtml = isLive
        ? [
            `<a class="primary" href="${w.studio_url}" target="_blank" rel="noopener">Studio GPU 播放 ↗</a>`,
            w.mp4_url ? `<a class="mp4" href="${w.mp4_url}" download>MP4 成片</a>` : "",
            w.vf_url ? `<a class="vf" href="${w.vf_url}" download>.VF 母带</a>` : "",
            w.srt_url ? `<a class="srt" href="${w.srt_url}" download>SRT 字幕</a>` : "",
          ]
            .filter(Boolean)
            .join("")
        : `<span style="color:var(--text-dim);font-weight:500;">运行 <code>npm run site</code> 解锁本地实时预览与下载</span>`;

      return `
      <article class="work-card">
        <div class="work-thumb">
          <img src="${w.cover_url}" alt="${w.title}" loading="lazy" />
          <span class="style-pill ${pillClass}">${pillText}</span>
        </div>
        <div class="work-body">
          <h3><span>${w.title}</span></h3>
          <div class="work-meta">${w.shot_count} 镜 · ${Number(w.duration).toFixed(1)}s · ${aspectsText}</div>
          ${w.desc ? `<p class="work-desc">${w.desc}</p>` : ""}
          <div class="work-links">${linksHtml}</div>
        </div>
      </article>`;
    })
    .join("");
}

async function initWorksGallery() {
  try {
    const resp = await fetch("/api/works");
    if (resp.ok) {
      const data = await resp.json();
      if (Array.isArray(data?.works) && data.works.length > 0) {
        renderWorksGrid(data.works, true);
        return;
      }
    }
  } catch {
    // Fallback to static showcase cards on GitHub Pages / file://
  }
  renderWorksGrid(FALLBACK_WORKS, false);
}
initWorksGallery();

// 3. INTERACTIVE .VFS / CATALOG / PATCH CODE TABS
const CODE_TABS = {
  vfs: {
    title: "stories/bamboo-pavilion.vfs",
    badge: "~83% Syntax Token Reduction",
    code: `---
id: bamboo-pavilion
title: 听雨亭剑影录
style: storybook
cast:
  scholar: 青衫书生 | guofeng_scholar | solar_warm
  crane: 云间白鹤 | cloud_crane | child_gentle
---
# sc1 [bamboo_mist_valley] (gentle, contemplative, fade)
> override S02: size=CU, rig=DUTCH_MENACE
> cast: scholar@slot_left, crane@slot_right
旁白 (0.52, vfx=petal_wind): 烟雨朦胧的水墨竹林深处，青衫书生手持折扇驻足溪畔。
scholar (gesture, warm, 0.78): 听闻飞檐亭台之上藏着古卷天机，今日便随白鹤一探究竟！
[insert: ink_folding_fan] 旁白 (radiant, 0.86): 水墨折扇骤然展开，扇骨间流转出温润的金光。

# sc2 [modern_office_skyline] (wonder, wipe)
[chart: bar | 串行=72s, 6路并发=11s, 哈希热缓=1.4s] 旁白: 同样支持一键嵌入动态生长矢量图表！`,
  },
  catalog: {
    title: "node framework/cli/vf-film.mjs catalog & inspect",
    badge: "< 220 Input Tokens",
    code: `$ node framework/cli/vf-film.mjs catalog
# VF-Framework Asset & Token-Saving Catalog
actors (11): droplet_hero(mg), sun_core(mg,immobile@pedestal), ...
stages (14): royal_mirror_hall(+pedestal_top), crystal_coffin_glade(+coffin_altar), ...
setpieces (1): crystal_coffin | props (4): poisoned_apple_macro, lit_match_macro, ...
auto-kitbash: 任何未注册角色/舞台/道具/容器 ID 均自动按语义实时拼装！

$ node framework/cli/vf-film.mjs inspect outputs/snow-white --shots 4
# VF-Inspect: 白雪公主 (snow-white | style=storybook | aspects=16:9)
duration: 207.49s | editorial_shots: 41 (+2 bookends) | scene_file: snow-white.json
shot_sizes: ELS:9, TWO_SHOT:9, MCU:6, CU:7, MS:2, WS:2, OTS:4, ECU:2`,
  },
  patch: {
    title: "node framework/cli/vf-film.mjs patch (Surgical Single-Shot Edit)",
    badge: "95ms In-Place Hot-Patch",
    code: `$ node framework/cli/vf-film.mjs patch outputs/bamboo-pavilion \\
    --shot S01 --zoom 1.36 --pan 24,-10 --roll -2.2 \\
    --vfx magic_burst --actor "scholar:dx=18,pose=raise_high"

[VF-Patch] Hot-patched S01 (16:9) in 95ms -> outputs/bamboo-pavilion/bamboo-pavilion.json
  changes: zoom=1.28->1.36, pan+=[24,-10], roll=-2.2deg,
           vfx=magic_burst (+2 vector layers), actor.scholar.pose=raise_high`,
  },
};

const codeTitle = document.getElementById("code-title");
const codeBadge = document.getElementById("code-badge");
const codeContent = document.getElementById("code-content");

function selectCodeTab(key) {
  const item = CODE_TABS[key];
  if (!item || !codeContent) return;
  codeTitle.textContent = item.title;
  codeBadge.textContent = item.badge;
  codeContent.textContent = item.code;
}
selectCodeTab("vfs");

document.getElementById("dsl-tabs")?.addEventListener("click", (e) => {
  const btn = e.target.closest(".dsl-tab");
  if (!btn) return;
  document.querySelectorAll(".dsl-tab").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  selectCodeTab(btn.dataset.tab);
});

// 4. ONE-CLICK CLI COPY
document.getElementById("copy-cli-btn")?.addEventListener("click", async (e) => {
  const text = document.getElementById("cli-block")?.textContent || "";
  try {
    await navigator.clipboard.writeText(text);
    e.target.textContent = "已复制 ✓";
    setTimeout(() => { e.target.textContent = "复制命令"; }, 1600);
  } catch {
    e.target.textContent = "请手动复制";
  }
});
