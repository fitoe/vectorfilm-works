/* VF-Framework v5 — Editorial Cinema Site Interactions */

const HERO_SCENES = [
  {
    src: "./assets/art/bg_winter_kingdom.png",
    tag: "场景氛围 · CONCEPT ART",
    title: "冬日王国 · 乌木窗前",
  },
  {
    src: "./assets/art/bg_mirror_hall.png",
    tag: "场景氛围 · CONCEPT ART",
    title: "魔镜大殿 · 哥特拱顶",
  },
  {
    src: "./assets/art/bg_dark_forest.png",
    tag: "场景氛围 · CONCEPT ART",
    title: "暗夜密林 · 银月光束",
  },
  {
    src: "./assets/art/bg_cottage_interior.png",
    tag: "场景氛围 · CONCEPT ART",
    title: "暖炉木屋 · 体积斜光",
  },
  {
    src: "./assets/art/bg_starlit_summit.png",
    tag: "场景氛围 · CONCEPT ART",
    title: "极光圣坛 · 山巅夜幕",
  },
];

const SCRIPT_SAMPLES = {
  guofeng: {
    file: "bamboo-pavilion.vfs",
    code: `---
id: bamboo-pavilion
title: 听雨亭剑影录
style: storybook
cast:
  scholar: 青衫书生 | guofeng_scholar | solar_warm
  crane: 云间白鹤 | cloud_crane | child_gentle
---
# sc1 [bamboo_mist_valley] (gentle, fade)
> cast: scholar@slot_left, crane@slot_right
旁白 (vfx=petal_wind): 水墨竹林深处，书生手持折扇驻足溪畔。
scholar (gesture, 0.78): 听闻亭台藏着古卷，随白鹤一探究竟！`,
  },
  fairy: {
    file: "sneewittchen-v5.vfs",
    code: `# sc2_oracle_verdict [obsidian_oracle_hall] (ominous, fade)
> cast: queen@entry_left->slot_left, oracle@slot_right
queen (raise_high, fury, 0.65): 魔镜啊魔镜，谁是这国家最美的女人？
oracle (gesture, ominous, vision=maiden): 白雪公主比您美上一千倍！
queen (recoil, fury, 0.88, +ranger@entry_right->slot_right(kneel)): 猎人，带她去密林深处！

# sc7_glass_vigil [sapphire_glass_barrow] (vigil, cold, fade)
> setpiece: bier=gilded_glass_bier@center
> cast: maiden@center(lying_supine, sorrow), miner@slot_left(weep)
旁白: 小矮人们打造了一口透明水晶棺，日夜守望。`,
  },
  science: {
    file: "droplet-journey.vfs",
    code: `---
id: droplet-journey
title: 一滴水的旅程
style: kurzgesagt
cast:
  drop: 小水滴 | droplet_hero | child_gentle
  sun: 太阳 | sun_core | solar_warm
---
# sc1 [ocean_horizon_mg] (wonder, fade)
> cast: drop@slot_left, sun@slot_right
[chart: bar | 串行=72s, 并发=11s, 热缓=1.4s]
旁白: 原生支持动态矢量图表与 WebGPU 物理粒子。`,
  },
};

const FALLBACK_WORKS = [
  {
    title: "白雪公主 · 魔镜对峙",
    style: "Storybook",
    shot_count: 52,
    duration: 257,
    cover_url: "./assets/showcase/snow-white-mirror.png",
    featured: true,
    badge: "WEBGPU LIVE",
  },
  {
    title: "白雪公主 · 水晶棺守望",
    style: "Storybook",
    shot_count: 52,
    duration: 257,
    cover_url: "./assets/showcase/snow-white-coffin.png",
    badge: "WEBGPU LIVE",
  },
  {
    title: "卖火柴的小女孩",
    style: "Storybook",
    shot_count: 14,
    duration: 64,
    cover_url: "./assets/showcase/match-girl-cover.png",
    badge: "WEBGPU LIVE",
  },
  {
    title: "一滴水的旅程",
    style: "Kurzgesagt",
    shot_count: 12,
    duration: 59,
    cover_url: "./assets/showcase/droplet-scene.png",
    badge: "MOTION GRAPHIC",
  },
];

// Sticky nav glass transition
const siteNav = document.getElementById("site-nav");
const updateNav = () => siteNav?.classList.toggle("scrolled", window.scrollY > 36);
window.addEventListener("scroll", updateNav, { passive: true });
updateNav();

// Hero scene crossfade switcher
const heroImg = document.getElementById("hero-img");
const heroTag = document.getElementById("hero-tag");
const heroTitle = document.getElementById("hero-title");
const heroSwitcher = document.getElementById("hero-switcher");

heroSwitcher?.addEventListener("click", (e) => {
  const btn = e.target.closest(".switch-item");
  if (!btn) return;
  const item = HERO_SCENES[Number(btn.dataset.idx)];
  if (!item || !heroImg) return;
  heroSwitcher.querySelectorAll(".switch-item").forEach((b) => {
    const active = b === btn;
    b.classList.toggle("active", active);
    b.setAttribute("aria-selected", String(active));
  });
  heroImg.classList.add("fading");
  window.setTimeout(() => {
    heroImg.src = item.src;
    heroImg.alt = `${item.title}场景美术`;
    if (heroTag) heroTag.textContent = item.tag;
    if (heroTitle) heroTitle.textContent = item.title;
    heroImg.onload = () => heroImg.classList.remove("fading");
    window.setTimeout(() => heroImg.classList.remove("fading"), 120);
  }, 160);
});

// Preload hero assets for crisp transitions
HERO_SCENES.forEach((s) => {
  const img = new Image();
  img.src = s.src;
});

// Lightbox modal
const lightbox = document.getElementById("lightbox");
const lightboxImg = document.getElementById("lightbox-img");
const lightboxCaption = document.getElementById("lightbox-caption");
const lightboxLinks = document.getElementById("lightbox-links");

function openLightbox({ src, caption, linksHtml = "" }) {
  if (!lightbox || !lightboxImg) return;
  lightboxImg.src = src;
  lightboxImg.alt = caption || "预览画面";
  if (lightboxCaption) lightboxCaption.textContent = caption || "";
  if (lightboxLinks) lightboxLinks.innerHTML = linksHtml;
  lightbox.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeLightbox() {
  if (!lightbox) return;
  lightbox.hidden = true;
  document.body.style.overflow = "";
}

document.getElementById("lightbox-close")?.addEventListener("click", closeLightbox);
document.getElementById("lightbox-backdrop")?.addEventListener("click", closeLightbox);
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && lightbox && !lightbox.hidden) closeLightbox();
});

// Bind concept world cards
document.querySelectorAll("[data-lightbox]").forEach((el) => {
  el.addEventListener("click", () => {
    openLightbox({
      src: el.getAttribute("data-lightbox") || "",
      caption: el.getAttribute("data-caption") || "",
    });
  });
});

// Render screening room works
function renderWorks(works, isLive) {
  const grid = document.getElementById("live-works-grid");
  if (!grid) return;

  grid.innerHTML = works
    .map((w, idx) => {
      const styleLbl =
        w.style === "kurzgesagt" || w.style === "Kurzgesagt" ? "Kurzgesagt" : "Storybook";
      const badge = w.badge || (isLive ? "WEBGPU LIVE" : "SHOWCASE");
      const featuredCls = idx === 0 && (w.featured || works.length >= 3) ? " featured" : "";
      const linksHtml = isLive
        ? `<a href="${w.studio_url}" target="_blank" rel="noopener">Studio 预览 ↗</a>
           ${w.mp4_url ? `<a href="${w.mp4_url}" download>下载 MP4</a>` : ""}
           ${w.vf_url ? `<a href="${w.vf_url}" download>下载 .VF</a>` : ""}`
        : "";

      return `
        <article class="film-card${featuredCls}">
          <div class="film-poster" data-work-idx="${idx}">
            <img src="${w.cover_url}" alt="${w.title}" loading="lazy" />
            <span class="film-badge">${badge}</span>
          </div>
          <div class="film-meta">
            <strong>${w.title}</strong>
            <span>${w.shot_count} 镜 · ${Math.round(Number(w.duration) || 0)}s · ${styleLbl}</span>
          </div>
          ${linksHtml ? `<div class="film-links">${linksHtml}</div>` : ""}
        </article>`;
    })
    .join("");

  grid.querySelectorAll("[data-work-idx]").forEach((poster) => {
    poster.addEventListener("click", () => {
      const w = works[Number(poster.getAttribute("data-work-idx"))];
      if (!w) return;
      const linksHtml = isLive
        ? `<a href="${w.studio_url}" target="_blank" rel="noopener">Studio 预览 ↗</a>
           ${w.mp4_url ? `<a href="${w.mp4_url}" download>MP4</a>` : ""}
           ${w.vf_url ? `<a href="${w.vf_url}" download>.VF</a>` : ""}`
        : "";
      openLightbox({
        src: w.cover_url,
        caption: `${w.title} — ${w.shot_count} 镜 · ${Math.round(Number(w.duration) || 0)}s`,
        linksHtml,
      });
    });
  });
}

(async () => {
  try {
    const r = await fetch("/api/works");
    if (r.ok) {
      const d = await r.json();
      if (d?.works?.length) {
        renderWorks(d.works, true);
        return;
      }
    }
  } catch {
    // Static hosting fallback (GitHub Pages)
  }
  renderWorks(FALLBACK_WORKS, false);
})();

// Screenplay sample tabs
const scriptCode = document.getElementById("script-code");
const scriptFilename = document.getElementById("script-filename");
const scriptTabs = document.getElementById("script-tabs");

function setScriptSample(key) {
  const sample = SCRIPT_SAMPLES[key];
  if (!sample) return;
  if (scriptFilename) scriptFilename.textContent = sample.file;
  if (scriptCode) scriptCode.textContent = sample.code;
}
setScriptSample("guofeng");

scriptTabs?.addEventListener("click", (e) => {
  const btn = e.target.closest(".s-tab");
  if (!btn) return;
  scriptTabs.querySelectorAll(".s-tab").forEach((b) => {
    const active = b === btn;
    b.classList.toggle("active", active);
    b.setAttribute("aria-selected", String(active));
  });
  setScriptSample(btn.dataset.script);
});

// Copy CLI quickstart
document.getElementById("copy-cli-btn")?.addEventListener("click", async (e) => {
  const btn = e.currentTarget;
  const text = document.getElementById("cli-block")?.textContent || "";
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = "已复制";
    window.setTimeout(() => {
      btn.textContent = "复制命令";
    }, 1500);
  } catch {
    btn.textContent = "复制失败";
  }
});

// Scroll reveal animation (responsive on hash jumps & fast scrolling)
const revealEls = [...document.querySelectorAll(".reveal")];
const revealVisible = () => {
  const vh = window.innerHeight || 900;
  for (const el of revealEls) {
    const rect = el.getBoundingClientRect();
    if (rect.top < vh * 0.96 && rect.bottom > 0) {
      el.classList.add("in");
    }
  }
};
const observer = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("in");
        observer.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.02, rootMargin: "0px 0px -10px 0px" }
);
revealEls.forEach((el) => observer.observe(el));
window.addEventListener("hashchange", () => window.setTimeout(revealVisible, 60));
window.addEventListener("load", revealVisible);
revealVisible();
