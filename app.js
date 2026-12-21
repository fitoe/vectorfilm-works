/* VF-Framework Light Product Landing Page — ES5 & WeChat Compatible */
(function () {
  var SCENES = [
    { src: "./assets/showcase/snow-white-mirror.png", alt: "白雪公主 · 魔镜对峙", note: "绘本童话 · 七幕 56 镜 · 全量配音配乐" },
    { src: "./assets/showcase/snow-white-coffin.png", alt: "白雪公主 · 水晶棺守望", note: "双层透明容器遮挡 · 躺姿与守望光束" },
    { src: "./assets/showcase/match-girl-cover.png", alt: "卖火柴的小女孩", note: "寒夜微光 · 暖色情绪幻象转场" },
    { src: "./assets/showcase/droplet-scene.png", alt: "一滴水的旅程", note: "动态柱状图与流程图 · 科普动画" }
  ];

  var STAGES = [
    {
      img: "./assets/showcase/snow-white-mirror.png",
      title: "锁定戏剧冲突与全片色板",
      desc: "在进入分镜之前先确立核心冲突与情绪走势，避免后半段风格漂移或忘掉前文伏笔。"
    },
    {
      img: "./assets/art/bg_dark_forest.png",
      title: "拆解场次节拍与昼夜色温",
      desc: "把故事按戏剧张力拆为独立场次，规划冷暖氛围对比与自然转场节奏。"
    },
    {
      img: "./assets/showcase/snow-white-coffin.png",
      title: "单场隔离分镜，调度精准不降智",
      desc: "每场只读取当场活跃角色与精简上下文，角色站位与变装形态跨镜头自然延续。"
    },
    {
      img: "./assets/showcase/match-girl-cover.png",
      title: "0.35s – 0.85s 电影微蒙太奇",
      desc: "自动把关键表演拆成眼神极特写、手部握持、过肩正反打与空镜留白，用画面讲戏。"
    },
    {
      img: "./assets/art/bg_royal_cathedral.png",
      title: "自动审片与 -16 LUFS 广播级母带",
      desc: "自动检查轴线、构图与字幕安全区，通过后合成多声线配音与配乐闪避，直出 MP4 与 .vf。"
    }
  ];

  var PROMPTS = {
    short: {
      text: "帮我用纯矢量拍一部忠于原著的《快乐王子》七幕童话短片，配齐多声线配音、交响配乐和电影微蒙太奇镜头，拍完发到天马岛。",
      result: "自动完成五级分镜、角色舞台造物、广播级混音与 .vf / MP4 交付。"
    },
    fresh: {
      text: "放弃之前的旧素材，用最新框架帮我完全从零重做一版《白雪公主》，所有角色、场景和道具都要全新生成。",
      result: "100% 跳过旧素材，全新合成角色、变装形态与多层景深舞台。"
    },
    patch: {
      text: "把第 4 个镜头推近成面部特写，加一点倾斜压迫感和闪电特效，其他镜头完全不要动。",
      result: "0.15 秒原位热修单个镜头，保留原有配音、口型与全片节拍。"
    },
    series: {
      text: "把这个故事大纲拆成 12 集国风奇幻连续剧，建立共享角色服装变体和跨集连贯性账本，先帮我做出第 1 集。",
      result: "自动启用共享 IP 圣经、服装变体与跨集防穿帮门禁。"
    }
  };

  function swapImage(imgEl, nextSrc, nextAlt) {
    if (!imgEl || imgEl.getAttribute("src") === nextSrc) return;
    imgEl.classList.add("fading");
    window.setTimeout(function () {
      imgEl.src = nextSrc;
      if (nextAlt) imgEl.alt = nextAlt;
      imgEl.onload = function () { imgEl.classList.remove("fading"); };
      window.setTimeout(function () { imgEl.classList.remove("fading"); }, 140);
    }, 100);
  }

  // 1. Hero switcher
  var heroImg = document.getElementById("hero-img");
  var heroNote = document.getElementById("hero-note");
  var heroSw = document.getElementById("hero-switcher");
  if (heroSw && heroImg) {
    heroSw.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest(".h-tab") : null;
      if (!btn) return;
      var item = SCENES[Number(btn.getAttribute("data-idx"))];
      if (!item) return;

      var all = heroSw.querySelectorAll(".h-tab");
      for (var i = 0; i < all.length; i++) {
        var act = all[i] === btn;
        all[i].classList.toggle("active", act);
        all[i].setAttribute("aria-selected", act ? "true" : "false");
      }
      if (heroNote) heroNote.textContent = item.note;
      swapImage(heroImg, item.src, item.alt);
    });
  }

  // 2. Five-stage director interactive showcase
  var stageBar = document.getElementById("stage-bar");
  var stageImg = document.getElementById("stage-img");
  var stageCapTitle = document.getElementById("stage-cap-title");
  var stageCapDesc = document.getElementById("stage-cap-desc");

  if (stageBar) {
    stageBar.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest(".pipe-item") : null;
      if (!btn) return;
      var item = STAGES[Number(btn.getAttribute("data-lv"))];
      if (!item) return;

      var all = stageBar.querySelectorAll(".pipe-item");
      for (var i = 0; i < all.length; i++) {
        var act = all[i] === btn;
        all[i].classList.toggle("active", act);
        all[i].setAttribute("aria-selected", act ? "true" : "false");
      }
      if (stageCapTitle) stageCapTitle.textContent = item.title;
      if (stageCapDesc) stageCapDesc.textContent = item.desc;
      swapImage(stageImg, item.img, item.title);
    });
  }

  // 3. Prompt switcher + WeChat-safe copy
  var promptTabs = document.getElementById("prompt-tabs");
  var promptText = document.getElementById("prompt-text");
  var promptResult = document.getElementById("prompt-result");
  var copyBtn = document.getElementById("copy-btn");
  var curKey = "short";

  function renderPrompt(key) {
    var item = PROMPTS[key];
    if (!item) return;
    curKey = key;
    if (promptText) promptText.textContent = "“" + item.text + "”";
    if (promptResult) promptResult.textContent = item.result;
  }
  renderPrompt("short");

  if (promptTabs) {
    promptTabs.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest(".p-tab") : null;
      if (!btn) return;
      var tabs = promptTabs.querySelectorAll(".p-tab");
      for (var i = 0; i < tabs.length; i++) {
        var act = tabs[i] === btn;
        tabs[i].classList.toggle("active", act);
        tabs[i].setAttribute("aria-selected", act ? "true" : "false");
      }
      renderPrompt(btn.getAttribute("data-key"));
    });
  }

  function execCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-9999px";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      if (ta.setSelectionRange) ta.setSelectionRange(0, text.length);
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch (err) {
      return false;
    }
  }

  function copyWithFallback(text, done) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(execCopy(text)); });
    } else {
      done(execCopy(text));
    }
  }

  if (copyBtn) {
    copyBtn.addEventListener("click", function () {
      var raw = PROMPTS[curKey] ? PROMPTS[curKey].text : "";
      copyWithFallback(raw, function (ok) {
        copyBtn.textContent = ok ? "已复制，直接发给 AI" : "请长按上方文字复制";
        window.setTimeout(function () {
          copyBtn.textContent = "复制这句话";
        }, ok ? 1600 : 2500);
      });
    });
  }

  // 4. Lightbox
  var lb = document.getElementById("lightbox");
  var lbBg = document.getElementById("lightbox-bg");
  var lbClose = document.getElementById("lightbox-close");
  var lbImg = document.getElementById("lightbox-img");
  var lbCap = document.getElementById("lightbox-cap");

  function closeLb() {
    if (!lb) return;
    lb.hidden = true;
    document.body.style.overflow = "";
  }

  var cards = document.querySelectorAll(".bento-card");
  for (var j = 0; j < cards.length; j++) {
    cards[j].addEventListener("click", function () {
      if (!lb || !lbImg) return;
      lbImg.src = this.getAttribute("data-src") || "";
      lbImg.alt = this.getAttribute("data-cap") || "";
      if (lbCap) lbCap.textContent = this.getAttribute("data-cap") || "";
      lb.hidden = false;
      document.body.style.overflow = "hidden";
    });
  }

  if (lbClose) lbClose.addEventListener("click", closeLb);
  if (lbBg) lbBg.addEventListener("click", closeLb);
  window.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && lb && !lb.hidden) closeLb();
  });
})();
