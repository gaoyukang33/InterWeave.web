(() => {
  "use strict";

  const DATA = window.INTERWEAVE_DATA || {};
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key === "style") node.style.cssText = value;
      else node.setAttribute(key, value);
    }
    for (const child of [].concat(children)) if (child) node.append(child);
    return node;
  }

  // ---------------------------------------------------------------- videos

  // Loading: nothing is fetched until it matters. A video gets its poster
  // within a screen of the viewport and its file within half a screen, so it
  // is ready when it scrolls in. It plays while a quarter of it is visible and
  // pauses otherwise, also when the tab is hidden. A click pauses it until
  // the next click. With reduced motion or data saver, videos wait for a click.
  const saveData = navigator.connection?.saveData === true;
  const manualPlay = reducedMotion || saveData;
  const sourceOf = (item) => item.src;
  const visibleVideos = new Set();
  const userPaused = new WeakSet();
  const pauseGroup = new WeakMap();   // videos that pause and resume together

  function loadVideo(video) {
    if (video.dataset.poster && !video.poster) video.poster = video.dataset.poster;
    if (!video.src && video.dataset.src) {
      video.src = video.dataset.src;
      video.preload = "auto";
    }
  }

  const posterObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const video = entry.target;
      if (video.dataset.poster && !video.poster) video.poster = video.dataset.poster;
      posterObserver.unobserve(video);
    }
  }, { rootMargin: "100% 0px" });

  const nearObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      if (!manualPlay) loadVideo(entry.target);
      nearObserver.unobserve(entry.target);
    }
  }, { rootMargin: "50% 0px" });

  const playObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const video = entry.target;
      if (entry.isIntersecting) {
        visibleVideos.add(video);
        if (manualPlay) {
          if (video.dataset.poster && !video.poster) video.poster = video.dataset.poster;
        } else if (!userPaused.has(video)) {
          loadVideo(video);
          video.play().catch(() => { });
        }
      } else {
        visibleVideos.delete(video);
        video.pause();
      }
    }
  }, { threshold: 0.25 });

  document.addEventListener("visibilitychange", () => {
    for (const video of visibleVideos) {
      if (document.hidden) video.pause();
      else if (!manualPlay && !userPaused.has(video)) video.play().catch(() => { });
    }
  });

  function pauseOnClick(video) {
    video.addEventListener("click", () => {
      const resume = video.paused;
      for (const v of pauseGroup.get(video) || [video]) {
        if (resume) {
          userPaused.delete(v);
          loadVideo(v);
          v.play().catch(() => { });
        } else {
          userPaused.add(v);
          v.pause();
        }
      }
    });
  }

  function watch(video) {
    posterObserver.observe(video);
    nearObserver.observe(video);
    playObserver.observe(video);
  }

  function makeVideo(item, { managed = false } = {}) {
    const video = el("video", { muted: "", loop: "", playsinline: "", preload: "none", disablepictureinpicture: "" });
    video.muted = true;
    video.dataset.src = sourceOf(item);
    if (item.poster) video.dataset.poster = item.poster;
    if (manualPlay) {
      video.controls = true;
      video.addEventListener("play", () => loadVideo(video), { once: true });
    } else {
      pauseOnClick(video);
    }
    if (!managed) watch(video);
    return video;
  }

  // Warm the posters of nearby carousel slides, so a slide never appears blank.
  function warmPosters(slide) {
    if (!slide) return;
    for (const video of $$("video", slide)) {
      if (video.dataset.poster && !video.poster) video.poster = video.dataset.poster;
    }
  }

  const teaser = $("#teaser-video");
  if (teaser && DATA.teaser) {
    teaser.muted = true;
    if (DATA.teaser.poster) teaser.poster = DATA.teaser.poster;
    // The smallest teaser that still covers the screen pixels it fills, never
    // upscaled by more than 5 %: 960 px (phones), 1280 px (standard laptops),
    // 1920 px (high-density screens).
    const pixels = teaser.getBoundingClientRect().width * (window.devicePixelRatio || 1);
    const version = (pixels <= 960 * 1.05 && DATA.teaser.small)
      || (pixels <= 1280 * 1.05 && DATA.teaser.medium) || DATA.teaser;
    teaser.dataset.src = sourceOf(version);
    if (manualPlay) {
      teaser.controls = true;
      teaser.addEventListener("play", () => loadVideo(teaser), { once: true });
    } else {
      pauseOnClick(teaser);
    }
    playObserver.observe(teaser);
    // A visitor who scrolls well past the teaser before it has downloaded
    // stops its download; scrolling back starts it again (playObserver).
    const fullyLoaded = () => teaser.buffered.length > 0
      && teaser.buffered.end(teaser.buffered.length - 1) >= teaser.duration - 0.5;
    if (!manualPlay) {
      new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting && teaser.getAttribute("src") && !fullyLoaded()) {
          teaser.removeAttribute("src");
          teaser.load();
        }
      }, { rootMargin: "50% 0px" }).observe(teaser);
    }
    // The teaser is the page's main visual: fetch it once the page has loaded.
    if (!manualPlay) {
      if (document.readyState === "complete") loadVideo(teaser);
      else window.addEventListener("load", () => loadVideo(teaser), { once: true });
    }
  }

  // ---------------------------------------------------------------- navbar

  // The navbar slides in once the title has scrolled away, highlights the
  // section in view, and shows the reading progress along its bottom edge.
  const progress = $("#progress-bar");
  const navbar = $(".navbar");
  const navLinksBox = $(".navbar-links");
  const navLinks = $$(".navbar-links a");
  const sections = $$("main section[id], main h3[id]");   // sections and linked subsections
  const title = $(".hero .title");
  let lastActive = null;

  function onScroll() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    if (progress) progress.style.width = `${max > 0 ? (window.scrollY / max) * 100 : 0}%`;
    if (navbar && title) navbar.classList.toggle("visible", title.getBoundingClientRect().bottom < 0);

    let current = null;
    for (const section of sections) {
      if (section.getBoundingClientRect().top <= window.innerHeight * 0.35) current = section.id;
    }
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
      current = sections[sections.length - 1]?.id;
    }
    for (const link of navLinks) {
      const active = link.getAttribute("href") === `#${current}`;
      link.classList.toggle("active", active);
      // On narrow screens the links scroll sideways: keep the active one in view.
      if (active && link !== lastActive && navLinksBox.scrollWidth > navLinksBox.clientWidth) {
        navLinksBox.scrollTo({
          left: link.offsetLeft - (navLinksBox.clientWidth - link.offsetWidth) / 2,
          behavior: "smooth",
        });
        lastActive = link;
      }
    }
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  onScroll();

  // ---------------------------------------------------------------- tl;dr

  // Balanced text leaves empty space at the sides of its box: shrink the box
  // to its longest line.
  const tldr = $(".tldr");
  function fitTldr() {
    if (!tldr) return;
    tldr.style.width = "";
    const range = document.createRange();
    range.selectNodeContents(tldr);
    const widest = Math.max(...[...range.getClientRects()].map((r) => r.right))
      - Math.min(...[...range.getClientRects()].map((r) => r.left));
    const style = getComputedStyle(tldr);
    const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    tldr.style.width = `${Math.ceil(widest + padding) + 1}px`;
  }
  document.fonts?.ready.then(fitTldr);
  window.addEventListener("resize", fitTldr);
  fitTldr();

  // ---------------------------------------------------------------- abstract

  // Narrow the abstract paragraphs, a few pixels at a time, until no
  // paragraph ends on a short last line. The widest such width wins.
  function lastLineRatio(p) {
    const range = document.createRange();
    range.selectNodeContents(p);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0);
    if (!rects.length) return 1;
    const bottom = Math.max(...rects.map((r) => r.top));
    const top = Math.min(...rects.map((r) => r.top));
    if (Math.abs(bottom - top) < 2) return 1;
    const last = rects.filter((r) => Math.abs(r.top - bottom) < 2);
    const width = Math.max(...last.map((r) => r.right)) - Math.min(...last.map((r) => r.left));
    return width / p.clientWidth;
  }

  // The page has one fixed content width (--content in style.css). A
  // paragraph that would end on a short last line gets an imperceptible
  // letter-spacing change (at most 0.02 em), enough to reflow its last line;
  // justified text keeps both edges straight.
  const SPACINGS = [0, -0.004, 0.004, -0.008, 0.008, -0.012, 0.012, -0.016, 0.016, -0.02, 0.02];

  function fitProse(minRatio = 0.2) {
    const paragraphs = $$(".prose > p:not(.eyebrow)").filter((p) => p.offsetParent !== null);
    for (const p of paragraphs) {
      let best = 0;
      let bestRatio = -1;
      for (const spacing of SPACINGS) {
        p.style.letterSpacing = spacing ? `${spacing}em` : "";
        const ratio = lastLineRatio(p);
        if (ratio >= minRatio) { best = spacing; bestRatio = ratio; break; }
        if (ratio > bestRatio) { best = spacing; bestRatio = ratio; }
      }
      p.style.letterSpacing = best ? `${best}em` : "";
    }
  }

  document.fonts?.ready.then(() => fitProse());
  window.addEventListener("resize", () => fitProse());
  fitProse();

  // ---------------------------------------------------------------- stats

  // Animate the statistics together once the block is visible, and replay
  // after the visitor has scrolled completely away and returned.
  function formatCount(value, node) {
    const decimals = Number(node.dataset.decimals || 0);
    let text = value.toFixed(decimals);
    if (node.dataset.separator) text = text.replace(/\B(?=(\d{3})+(?!\d))/g, node.dataset.separator);
    return text + (node.dataset.suffix || "");
  }

  if (!reducedMotion) {
    for (const region of $$(".stats")) {
      const counters = $$("[data-count]", region);
      let frame = 0;
      let played = false;
      const reset = () => counters.forEach((node) => { node.textContent = formatCount(0, node); });
      reset();
      region.classList.add("reveal");
      const observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) {
          cancelAnimationFrame(frame);
          played = false;
          reset();
          return;
        }
        if (entry.intersectionRatio < 0.6 || played) return;
        played = true;
        region.classList.add("in");
        const start = performance.now();
        const duration = 1600;
        const tick = (now) => {
          const t = Math.min(Math.max((now - start) / duration, 0), 1);
          const eased = 1 - Math.pow(1 - t, 4);
          for (const node of counters) {
            node.textContent = formatCount(Number(node.dataset.count) * eased, node);
          }
          if (t < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      }, { threshold: [0, 0.6] });
      observer.observe(region);
    }
  }

  // ---------------------------------------------------------------- main idea

  const compose = $("#compose");
  if (compose && DATA.idea) {
    const items = {
      mirror_to: { tag: "HOI Motion" },
      target: { tag: "3D Scene" },
      composed: { tag: "HOSI Motion" },
    };
    const previewItems = {
      ...DATA.idea,
      mirror_to: { ...DATA.idea.mirror_to, src: "static/videos/idea/interweave-hoi-framed.mp4", poster: "static/videos/idea/interweave-hoi-framed.webp" },
      target: { ...DATA.idea.target, image: "static/images/scene-kitchen-20261129.webp" },
      composed: DATA.idea.composed,
    };
    const ideaMedia = (item) => item.image
      ? el("img", { src: item.image, alt: item.caption || "", loading: "lazy", decoding: "async" })
      : makeVideo(item);
    for (const [key, info] of Object.entries(items)) {
      const node = $(`[data-node="${key}"]`, compose);
      if (!node) continue;
      node.append(
        el("div", { class: "media" }, ideaMedia(previewItems[key])),
        el("span", { class: "tag", text: info.tag }),
      );
    }
    const spotlight = $('[data-node="composed"]', compose);
    const media = $(".media", spotlight);
    const viewButtons = $$(".idea-view-switcher button", compose);
    const sources = $$(".idea-source", compose);
    $(".tag", spotlight).setAttribute("aria-live", "polite");
    let selected = "composed";
    function select(key) {
      if (selected === key) return;
      selected = key;
      for (const video of $$("video", media)) {
        video.pause();
        posterObserver.unobserve(video);
        nearObserver.unobserve(video);
        playObserver.unobserve(video);
        visibleVideos.delete(video);
      }
      const next = ideaMedia(previewItems[key]);
      media.replaceChildren(next);
      $(".tag", spotlight).textContent = items[key].tag;
      for (const source of sources) source.setAttribute("aria-pressed", String(source.dataset.node === key));
      for (const button of viewButtons) button.setAttribute("aria-pressed", String(button.dataset.view === key));
      if (!reducedMotion) media.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: 250, easing: "ease-out" });
      if (next.tagName === "VIDEO" && !manualPlay) {
        loadVideo(next);
        next.play().catch(() => {});
      }
    }
    for (const source of sources) source.addEventListener("click", () => select(source.dataset.node));
    for (const button of viewButtons) button.addEventListener("click", () => select(button.dataset.view));
  }

  // ---------------------------------------------------------------- carousels

  // Tag each render panel like the clips of the main-idea diagram: parent
  // clips are "Original" (or "Mirrored"), coloured by the hand they use, and
  // the last panel is the composed sequence.
  // The renders colour the right hand red, the left blue, and both purple.
  // Composed sequences get their own colour, which no render uses.
  function roleOf(caption) {
    if (/both hands/.test(caption)) return "purple";
    if (/left hand/.test(caption)) return "blue";
    if (/right hand/.test(caption)) return "red";
    return "skin";
  }

  // A caption with every hand phrase ("with the left hand", "using their
  // right hand", "with both hands") and the object held by that hand in the
  // hand's colour. The object is the last "a"/"an" phrase of the same clause.
  const HAND = /\b(?:with|using|in)\s+(?:the|their)\s+(left|right)\s+hand\b|\b(?:with|using)\s+both\s+hands\b/g;
  const CLAUSE_END = /,|;|\.|\band\b|\bthen\b|\bwhile\b/g;

  // Nouns of the action, not objects: "takes a picture", "gives it a shake".
  const ACTION = "(?:picture|shake|drink|call|seat|sip|bite|look)\\b";

  function heldObject(clause) {
    // The phrase after the last "a"/"an" that names an object, or else the
    // phrase after the last preposition ("through binoculars").
    const starts = [...clause.matchAll(/\b(?:a|an)\s+/g)]
      .map((m) => m.index + m[0].length)
      .filter((i) => !new RegExp(`^${ACTION}`).test(clause.slice(i)));
    const after = [...clause.matchAll(/\b(?:through|with|from|into|on|to)\s+/g)];
    const start = starts.length ? starts[starts.length - 1]
      : after.length ? after[after.length - 1].index + after[after.length - 1][0].length : -1;
    if (start < 0) return null;
    // "gives a water bottle a shake": the object ends before the action noun.
    const cut = clause.slice(start).search(new RegExp(`\\s+(?:a|an)\\s+${ACTION}`));
    const end = cut < 0 ? clause.trimEnd().length : start + cut;
    const text = clause.slice(start, end);
    return text ? { start, end, text } : null;
  }

  function handCaption(text) {
    const out = document.createDocumentFragment();
    const mark = (part, role) => el("span", { class: "hand-word", "data-role": role, text: part });
    let cursor = 0;
    for (const match of text.matchAll(HAND)) {
      const role = match[1] === "left" ? "blue" : match[1] === "right" ? "red" : "purple";
      // The clause that ends with this hand phrase.
      let start = cursor;
      for (const end of text.slice(cursor, match.index).matchAll(CLAUSE_END)) {
        start = cursor + end.index + end[0].length;
      }
      const clause = text.slice(start, match.index);
      out.append(text.slice(cursor, start));
      const object = heldObject(clause);
      if (object) {
        out.append(clause.slice(0, object.start), mark(object.text, role), clause.slice(object.end));
      } else {
        out.append(clause);
      }
      out.append(mark(match[0], role));
      cursor = match.index + match[0].length;
    }
    out.append(text.slice(cursor));
    return out;
  }

  // A composed caption: the actions of the original clips that use no hand
  // ("sits on a stool", from the parent "A person sits on a stool.") in the
  // body colour, then the hand phrases as above.
  function composedCaption(item) {
    const text = item.caption;
    const ranges = [];
    for (const parent of item.parents || []) {
      if (roleOf(parent) !== "skin") continue;
      const action = parent.replace(/^A person /, "").replace(/\.$/, "");
      const start = text.indexOf(action);
      if (start >= 0 && !ranges.some((r) => start < r.end && start + action.length > r.start)) {
        ranges.push({ start, end: start + action.length });
      }
    }
    ranges.sort((a, b) => a.start - b.start);
    const out = document.createDocumentFragment();
    let cursor = 0;
    for (const range of ranges) {
      out.append(handCaption(text.slice(cursor, range.start)),
        el("span", { class: "hand-word", "data-role": "skin", text: text.slice(range.start, range.end) }));
      cursor = range.end;
    }
    out.append(handCaption(text.slice(cursor)));
    return out;
  }

  function compositionPanels(item) {
    const ids = item.parent_ids || [];
    const parents = item.parents.map((caption, i) => {
      const id = ids[i] || "";
      // A HOT3D clip appears twice: hands only, then on the fitted body,
      // which carries the action. Both take the colour of the hand.
      if (/^H\d/.test(id) && ids[i + 1] === id) {
        return { tag: "HOT3D", role: roleOf(caption), caption: "HOT3D recording: hands only." };
      }
      if (/^H\d/.test(id) && ids[i - 1] === id) {
        return { tag: "Fitted body", role: roleOf(caption), caption: caption.replace(/\.$/, " (fitted body).") };
      }
      const tag = id.endsWith("_mirrored") ? "Mirrored" : "Original";
      return { tag, role: roleOf(caption), caption };
    });
    return [...parents, { tag: "Composed", role: "compose", caption: "Composed sequence." }];
  }

  function panelHeads(item, panels) {
    if (!panels || panels.length !== item.panels) return null;
    const row = el("div", { class: "panel-heads", style: `grid-template-columns: repeat(${item.panels}, 1fr)` });
    for (const panel of panels) {
      // Every panel, the composed one included, gets a full-width capsule.
      row.append(el("div", { class: "panel-head", "data-role": panel.role },
        el("span", { class: "tag panel-caption" }, [
          el("span", { class: "long", text: panel.caption }),
          el("span", { class: "short", text: panel.tag || panel.caption }),
        ])));
    }
    return row;
  }

  // A carousel of prepared slides: arrows level with the centre of the
  // current slide's first video, one dot per slide.
  // The annotation rows of a carousel share the height of the tallest one:
  // every video starts at the same height, whatever the annotation length.
  function equalHeads(container) {
    const rows = $$(".panel-heads", container);
    if (!rows.length) return;
    const fit = () => {
      rows.forEach((row) => { row.style.minHeight = ""; });
      const tallest = Math.max(...rows.map((row) => row.offsetHeight));
      rows.forEach((row) => { row.style.minHeight = `${tallest}px`; });
    };
    fit();
    document.fonts?.ready.then(fit);
    window.addEventListener("resize", fit);
  }

  function carouselFrame(container, slides) {
    container.replaceChildren();
    const track = el("div", { class: "carousel-track" }, slides);
    const dots = el("div", { class: "dots" });
    slides.forEach((slide, i) => {
      slide.setAttribute("aria-label", `${i + 1} of ${slides.length}`);
      const dot = el("button", { "aria-label": `Show slide ${i + 1}` });
      dot.addEventListener("click", () => go(i));
      dots.append(dot);
    });

    let index = 0;
    function go(i) {
      track.scrollTo({ left: track.children[i].offsetLeft - track.offsetLeft, behavior: "smooth" });
    }
    const arrow = (dir, path, cls) => {
      const button = el("button", { class: `arrow ${cls}`, "aria-label": dir < 0 ? "Previous" : "Next" });
      button.innerHTML = `<svg class="icon" viewBox="0 0 24 24"><path d="${path}"/></svg>`;
      button.addEventListener("click", () => go((index + dir + slides.length) % slides.length));
      return button;
    };
    const stage = el("div", { class: "carousel-stage" }, [
      track, arrow(-1, "m15 18-6-6 6-6", "prev"), arrow(1, "m9 18 6-6-6-6", "next"),
    ]);

    function update() {
      index = Math.round(track.scrollLeft / track.clientWidth);
      $$("button", dots).forEach((dot, i) => dot.setAttribute("aria-current", i === index));
      warmPosters(track.children[index + 1]);
      warmPosters(track.children[(index - 1 + slides.length) % slides.length]);
      const media = $(".media", track.children[index] || track.children[0]);
      if (media) stage.style.setProperty("--arrow-top", `${media.offsetTop + media.offsetHeight / 2}px`);
    }
    track.addEventListener("scroll", () => requestAnimationFrame(update), { passive: true });
    window.addEventListener("resize", update);

    container.append(stage, el("div", { class: "carousel-nav" }, dots));
    equalHeads(container);
    update();
  }

  // Composition slides: the render panels of one clip, with their tags and caption.
  function carousel(container, items, panelsFor, { maxPanels: widest, handColours = true } = {}) {
    // Every panel has the same size: slides with fewer panels are narrower,
    // never shorter. The caption box is as wide as its video.
    // When every slide is narrower than maxPanels, the carousel shrinks to the
    // widest slide, so the arrows stay beside the video.
    const used = Math.max(...items.map((item) => item.panels));
    const maxPanels = Math.min(widest || used, used);
    container.style.maxWidth = widest > used ? `${(100 * used) / widest}%` : "";
    container.style.marginInline = widest > used ? "auto" : "";
    const slides = items.map((item) => {
      const media = el("div", {
        class: "media",
        style: `aspect-ratio: ${item.panels * 640} / 845`,
      }, makeVideo(item));
      const body = el("div", { class: "slide-body", style: `max-width: ${(100 * item.panels) / maxPanels}%` }, [
        panelHeads(item, panelsFor(item)),
        media,
        item.caption ? el("figcaption", { class: "slide-caption" }, el("span", {}, handColours ? composedCaption(item) : item.caption)) : null,
      ]);
      return el("figure", { class: "slide" }, body);
    });
    carouselFrame(container, slides);
  }

  // ---------------------------------------------------------------- comparisons

  // One example per slide: InterWeave, then the five baselines. The clips are
  // landscape scene renders, so they are shown in a 3 + 2 board instead of a
  // row of five slivers. Baselines 1 and 2 sit on the second row, centred.
  const COMPARE_ORDER = ["ours", "b4", "b3", "b5", "b1", "b2"];
  const COMPARE_NAMES = {
    ours: "InterWeave",
    b1: "LINGO",
    b2: "CHOIS",
    b3: "HOSIG w/ hands",
    b4: "HOIFHLI w/ hands",
    b5: "InfBaGel",
  };
  // The action verbs of the prompt carry the comparison: Lift / move / put
  // down are emphasised, like the coloured terms in the method paragraph.
  function emphasizePrompt(text) {
    const pattern = /\b(put down|Lift|move)\b/g;
    const parts = [];
    let last = 0;
    for (const match of text.matchAll(pattern)) {
      if (match.index > last) parts.push(text.slice(last, match.index));
      parts.push(el("span", { class: "prompt-verb", text: match[0] }));
      last = match.index + match[0].length;
    }
    if (last < text.length) parts.push(text.slice(last));
    return parts;
  }

  // One example per slide, in the comparison language: a capsule per
  // method above its clip, then the caption, with arrows beside the row and
  // dots below it (both from carouselFrame).
  function compareSlide(entry) {
    const methods = COMPARE_ORDER.filter((m) => entry.videos[m]);
    const videos = methods.map((m) => makeVideo(entry.videos[m]));
    videos.forEach((video) => pauseGroup.set(video, videos));

    const cells = methods.map((m, i) => el("div", {
      class: `compare-cell${m === "ours" ? " is-ours" : ""}`,
      style: `--i: ${i}`,
    }, [
      el("div", { class: "compare-tag" }, m === "ours"
        ? ["InterWeave", el("span", { class: "ours-note", text: " (ours)" })]
        : COMPARE_NAMES[m]),
      el("div", { class: "media" }, videos[i]),
    ]));

    return el("figure", { class: "slide compare-slide" }, el("div", { class: "slide-body" }, [
      el("div", { class: "compare-grid", "data-count": methods.length }, cells),
      el("figcaption", { class: "slide-caption" },
        el("span", { class: "compare-caption-title" },
          entry.prompt
            ? emphasizePrompt(entry.prompt)
            : [entry.scene, entry.objects].filter(Boolean).join(" · "))),
    ]));
  }

  const compareGallery = $("#compare-gallery");
  if (compareGallery && DATA.comparisons) {
    carouselFrame(compareGallery, DATA.comparisons.map((entry) => compareSlide(entry)));

    // The arrows sit at the vertical centre of the whole board (both rows),
    // not at the centre of the first row.
    const stage = $(".carousel-stage", compareGallery);
    const grid = $(".compare-grid", compareGallery);
    if (stage && grid) {
      const centerArrows = () => {
        const media = grid.querySelectorAll(".media");
        if (!media.length) return;
        const first = media[0].getBoundingClientRect();
        const last = media[media.length - 1].getBoundingClientRect();
        const top = (first.top + last.bottom) / 2 - stage.getBoundingClientRect().top;
        stage.style.setProperty("--compare-arrow-top", `${top}px`);
      };
      centerArrows();
      window.addEventListener("resize", centerArrows);
    }
  }

  // ---------------------------------------------------------------- reveal

  if (!reducedMotion) {
    const revealObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          revealObserver.unobserve(entry.target);
        }
      }
    }, { threshold: 0.08 });
    for (const node of $$(".section .narrow, .section .wide > :not(.compose)")) {
      node.classList.add("reveal");
      revealObserver.observe(node);
    }
  }

  // Dataset examples: three clips per slide, two slides.
  const datasetExampleGallery = $("#dataset-example-gallery");
  if (datasetExampleGallery && DATA.datasetExamples) {
    const slides = [];
    for (let i = 0; i < DATA.datasetExamples.length; i += 3) {
      const clips = DATA.datasetExamples.slice(i, i + 3).map((item) =>
        el("figure", { class: "clip" }, [
          el("div", { class: "media" }, makeVideo(item)),
          el("figcaption", { class: "example-caption" },
            el("span", { class: "example-en", text: item.en || "" })),
        ])
      );
      slides.push(el("figure", { class: "slide dataset-slide" },
        el("div", { class: "slide-body dataset-grid" }, clips)));
    }
    carouselFrame(datasetExampleGallery, slides);
  }


  // BibTeX copy button
  const copyBibtex = $("#copy-bibtex");
  copyBibtex?.addEventListener("click", async () => {
    const code = $("#bibtex-code");
    if (!code) return;
    const label = $("span", copyBibtex);
    let copied = false;
    try {
      await navigator.clipboard.writeText(code.innerText);
      copied = true;
    } catch (error) {
      try {
        const area = document.createElement("textarea");
        area.value = code.innerText;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.append(area);
        area.select();
        copied = document.execCommand("copy");
        area.remove();
      } catch (fallbackError) {
        console.warn(fallbackError);
      }
    }
    if (!copied) return;
    if (label) label.textContent = "Copied";
    copyBibtex.classList.add("done");
    setTimeout(() => {
      if (label) label.textContent = "Copy";
      copyBibtex.classList.remove("done");
    }, 1600);
  });

})();
