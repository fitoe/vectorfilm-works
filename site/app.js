/* VF-Framework v5 Minimal Site Interactions */
const HERO_SCENES = [
  "./assets/showcase/snow-white-cover.png",
  "./assets/showcase/snow-white-mirror.png",
  "./assets/showcase/snow-white-coffin.png",
  "./assets/showcase/match-girl-cover.png",
  "./assets/showcase/droplet-scene.png",
];

const heroImg = document.getElementById("hero-img");
const reframeMask = document.getElementById("reframe-mask");

document.getElementById("scene-tabs")?.addEventListener("click", (e) => {
  const btn = e.target.closest(".pill");
  if (!btn) return;
  const src = HERO_SCENES[Number(btn.dataset.idx)];
  if (!src) return;
  document.querySelectorAll("#scene-tabs .pill").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  heroImg.src = src;
});

document.querySelector(".aspect-toggle")?.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  document.querySelectorAll(".aspect-toggle button").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  reframeMask.classList.toggle("visible", btn.dataset.aspect === "9:16");
});

const FALLBACK_WORKS = [
  { title: "白雪公主", style: "Storybook", shot_count: 41, duration: 207.5, cover_url: "./assets/showcase/snow-white-cover.png" },
  { title: "卖火柴的小女孩", style: "Storybook", shot_count: 14, duration: 64.2, cover_url: "./assets/showcase/match-girl-cover.png" },
  { title: "一滴水的旅程", style: "Kurzgesagt", shot_count: 12, duration: 58.6, cover_url: "./assets/showcase/droplet-cover.png" },
];

function renderWorks(works, isLive) {
  const grid = document.getElementById("live-works-grid");
  if (!grid) return;
  grid.innerHTML = works
    .map((w) => {
      const styleLbl = w.style === "kurzgesagt" || w.style === "Kurzgesagt" ? "Kurzgesagt" : "Storybook";
      const links = isLive
        ? `<div class="work-actions">
            <a href="${w.studio_url}" target="_blank" rel="noopener">预览 ↗</a>
            ${w.mp4_url ? `<a href="${w.mp4_url}" download>MP4</a>` : ""}
            ${w.vf_url ? `<a href="${w.vf_url}" download>.VF</a>` : ""}
          </div>`
        : "";
      return `
      <article class="work">
        <div class="work-img"><img src="${w.cover_url}" alt="${w.title}" loading="lazy" /></div>
        <div class="work-info">
          <strong>${w.title}</strong>
          <span>${w.shot_count} 镜 · ${Number(w.duration).toFixed(0)}s · ${styleLbl}</span>
        </div>
        ${links}
      </article>`;
    })
    .join("");
}

(async () => {
  try {
    const r = await fetch("/api/works");
    if (r.ok) {
      const d = await r.json();
      if (d?.works?.length) { renderWorks(d.works, true); return; }
    }
  } catch {}
  renderWorks(FALLBACK_WORKS, false);
})();

document.getElementById("copy-cli-btn")?.addEventListener("click", async (e) => {
  try {
    await navigator.clipboard.writeText(document.getElementById("cli-block")?.textContent || "");
    e.target.textContent = "已复制";
    setTimeout(() => { e.target.textContent = "复制"; }, 1400);
  } catch {}
});
