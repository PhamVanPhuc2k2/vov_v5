document.addEventListener("DOMContentLoaded", function () {
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));

  // localStorage / sessionStorage có thể bị trình duyệt chặn
  const store = {
    get(area, key) {
      try {
        return JSON.parse(window[area].getItem(key));
      } catch (e) {
        return null;
      }
    },
    set(area, key, value) {
      try {
        window[area].setItem(key, JSON.stringify(value));
      } catch (e) {}
    },
  };

  const fmt = (sec) => {
    sec = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = String(sec % 60).padStart(2, "0");
    return h ? h + ":" + String(m).padStart(2, "0") + ":" + s : m + ":" + s;
  };

  /*=========================================================================
    HIỆU ỨNG (phần còn lại nằm trong scss/_motion.scss)
  =========================================================================*/
  const motion = {
    off: window.matchMedia("(prefers-reduced-motion: reduce)"),

    // cho một nhóm phần tử lần lượt hiện lên
    enter: function (els) {
      if (this.off.matches || !Element.prototype.animate) return;
      els
        .filter((el) => el.offsetParent)
        .forEach((el, i) => {
          el.classList.remove("reveal", "in");
          el.animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], {
            duration: 450,
            delay: Math.min(i, 8) * 40,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            fill: "backwards",
          });
        });
    },

    // khối nằm dưới màn hình đầu sẽ hiện dần khi cuộn tới
    reveal: function () {
      if (this.off.matches || !("IntersectionObserver" in window)) return;
      const sel =
        ".section > .heading, .band .heading, .podcast-latest .chips, .show-slide, .trip, .series, .box-live, .side-title," +
        " .rank-list li, .episode, .episode-lead, .news-item, .show-item, .detail-content figure, .schedule li, .home-cates .sub";
      const done = (el) => {
        el.classList.remove("reveal", "in");
        el.style.removeProperty("--delay");
      };
      const io = new IntersectionObserver(
        (entries) => {
          entries
            .filter((e) => e.isIntersecting)
            .forEach((e, i) => {
              const el = e.target;
              io.unobserve(el);
              if (!el.classList.contains("reveal")) return;
              const delay = Math.min(i, 6) * 60;
              el.style.setProperty("--delay", delay + "ms");
              el.classList.add("in");
              // trả lại phần tử nguyên trạng để hover không bị trễ
              setTimeout(() => done(el), delay + 750);
            });
        },
        { rootMargin: "0px 0px -6% 0px" }
      );
      const fold = window.innerHeight;
      $$(sel, $("#main"))
        .filter((el) => !el.parentElement.closest(".show-slide, .trip, .series, .box-live, .episode-lead, .news-item, .episode"))
        .filter((el) => !el.offsetParent || el.getBoundingClientRect().top > fold)
        .forEach((el) => {
          el.classList.add("reveal");
          io.observe(el);
        });
      // đi bằng phím Tab tới đâu thì hiện ngay tới đó
      document.addEventListener("focusin", (e) => {
        const el = e.target.closest(".reveal");
        if (el) done(el);
      });
    },

    // vuốt xuống để thu nhỏ trình phát trên mobile
    dragClose: function (sheet) {
      if (!sheet) return;
      let y0 = null;
      let dy = 0;
      let t0 = 0;
      const end = (cancel) => {
        if (y0 === null) return;
        const fast = dy / Math.max(1, Date.now() - t0) > 0.5;
        y0 = null;
        sheet.classList.remove("is-drag");
        sheet.style.transform = "";
        if (!cancel && (dy > 140 || (fast && dy > 30))) sheet.close();
      };
      $$(".player-full__top, .player-full__img", sheet).forEach((area) => {
        area.addEventListener("pointerdown", (e) => {
          if (e.target.closest("button")) return;
          y0 = e.clientY;
          dy = 0;
          t0 = Date.now();
          area.setPointerCapture(e.pointerId);
          sheet.classList.add("is-drag");
        });
        area.addEventListener("pointermove", (e) => {
          if (y0 === null) return;
          dy = Math.max(0, e.clientY - y0);
          sheet.style.transform = "translateY(" + dy + "px)";
        });
        area.addEventListener("pointerup", () => end(false));
        area.addEventListener("pointercancel", () => end(true));
      });
    },
  };

  let toastTimer;
  const toast = (text) => {
    const el = $("#toast");
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), 4000);
  };

  /*=========================================================================
    TRÌNH PHÁT
    Nút phát:  <button class="js__play" data-audio data-title data-show
                       data-cover data-link data-sec [data-live]>
    Danh sách: các nút nằm trong .js__queue sẽ phát nối tiếp nhau
  =========================================================================*/
  const player = {
    audio: new Audio(),
    hls: null,
    track: null,
    queue: [],
    wantPlay: false,
    sleepTimer: null,
    lastSave: 0,
    speeds: [1, 1.25, 1.5, 2, 0.75],

    init: function () {
      this.bar = $("#player");
      this.full = $("#player-full");
      if (!this.bar) return;
      this.audio.preload = "none";
      this.bindAudio();
      this.bindControls();
      this.restoring = true;
      this.restore();
      this.render();
      this.restoring = false;
      motion.dragClose(this.full);
    },

    fromButton: function (btn) {
      const d = btn.dataset;
      return {
        src: d.audio,
        title: d.title || "",
        show: d.show || "",
        cover: d.cover || "",
        link: d.link || "",
        sec: Number(d.sec) || 0,
        live: d.live !== undefined,
      };
    },

    same: function (a, b) {
      return !!a && !!b && a.src === b.src;
    },

    // mở một track; autoplay = false khi chỉ khôi phục trạng thái
    load: function (track, autoplay, at) {
      this.saveProgress(true);
      this.track = track;
      this.wantPlay = autoplay;
      if (this.hls) {
        this.hls.destroy();
        this.hls = null;
      }
      this.audio.pause();
      this.audio.removeAttribute("src");

      if (track.live) {
        this.render();
        if (autoplay) this.startLive();
        return;
      }
      const progress = store.get("localStorage", "vov_progress") || {};
      const saved = progress[track.src];
      const start = at !== undefined ? at : saved && saved.t < saved.d - 10 ? saved.t : 0;
      this.startAt = start;
      this.audio.src = track.src;
      if (start) {
        this.audio.preload = "metadata";
        this.audio.addEventListener(
          "loadedmetadata",
          () => {
            if (this.same(this.track, track)) this.audio.currentTime = start;
            this.startAt = 0;
          },
          { once: true }
        );
      }
      this.audio.defaultPlaybackRate = this.audio.playbackRate = this.rate || 1;
      this.render();
      if (autoplay) this.play();
    },

    startLive: function () {
      const track = this.track;
      this.wantPlay = true;
      this.render();
      const attach = () => {
        if (!this.same(this.track, track) || !this.wantPlay) return;
        if (this.hls) this.hls.destroy();
        this.hls = null;
        if (window.Hls && Hls.isSupported()) {
          this.hls = new Hls({ liveDurationInfinity: true });
          this.hls.on(Hls.Events.ERROR, (e, data) => {
            if (data.fatal) this.fail();
          });
          this.hls.loadSource(track.src);
          this.hls.attachMedia(this.audio);
        } else if (this.audio.canPlayType("application/vnd.apple.mpegurl")) {
          this.audio.src = track.src;
        } else {
          this.fail();
          return;
        }
        this.play();
      };
      if (window.Hls) return attach();
      // chỉ tải hls.js khi người nghe mở đài
      const script = document.createElement("script");
      script.src = "./lib/hls/hls.light.min.js";
      script.onload = attach;
      script.onerror = attach;
      document.head.appendChild(script);
    },

    play: function () {
      this.wantPlay = true;
      const p = this.audio.play();
      if (p) {
        p.catch((err) => {
          if (err.name === "AbortError") return;
          this.wantPlay = false;
          this.render();
          if (err.name !== "NotAllowedError") this.fail();
        });
      }
      this.render();
    },

    pause: function () {
      this.wantPlay = false;
      this.audio.pause();
      // dừng đài thì ngắt luồng, bấm lại sẽ vào đúng thời điểm trực tiếp
      if (this.track && this.track.live) {
        if (this.hls) this.hls.destroy();
        this.hls = null;
        this.audio.removeAttribute("src");
      }
      this.saveProgress(true);
      this.render();
    },

    toggle: function () {
      if (!this.track) return;
      if (this.wantPlay) this.pause();
      else if (this.track.live) this.startLive();
      else this.play();
    },

    fail: function () {
      if (!this.wantPlay && !this.track) return;
      this.wantPlay = false;
      if (this.hls) this.hls.destroy();
      this.hls = null;
      this.render();
      toast("Không phát được âm thanh. Kiểm tra kết nối rồi bấm phát lại.");
    },

    skip: function (sec) {
      if (!this.track || this.track.live) return;
      const max = this.duration();
      this.seek(Math.min(Math.max(0, this.time() + sec), max || Infinity));
    },

    seek: function (t) {
      if (this.audio.readyState > 0) {
        this.audio.currentTime = t;
      } else {
        this.load(this.track, this.wantPlay, t);
      }
      this.tick();
    },

    time: function () {
      return this.startAt || this.audio.currentTime || 0;
    },

    duration: function () {
      const d = this.audio.duration;
      return isFinite(d) && d > 0 ? d : (this.track && this.track.sec) || 0;
    },

    next: function () {
      const i = this.queue.findIndex((t) => this.same(t, this.track));
      const track = i > -1 ? this.queue[i + 1] : null;
      if (track) this.load(track, true);
      return !!track;
    },

    setSleep: function (min) {
      clearTimeout(this.sleepTimer);
      this.sleepMin = min;
      if (min) {
        this.sleepTimer = setTimeout(() => {
          this.sleepMin = 0;
          this.pause();
          toast("Đã tắt theo hẹn giờ.");
        }, min * 60000);
        toast("Sẽ tự tắt sau " + min + " phút.");
      } else {
        toast("Đã bỏ hẹn giờ tắt.");
      }
      this.render();
    },

    saveProgress: function (force) {
      if (!this.track) return;
      const now = Date.now();
      if (!force && now - this.lastSave < 4000) return;
      this.lastSave = now;
      const t = this.time();
      const d = this.duration();
      if (!this.track.live && t > 5 && d) {
        const all = store.get("localStorage", "vov_progress") || {};
        if (t >= d - 10) delete all[this.track.src];
        else all[this.track.src] = { t: t, d: d, at: now, track: this.track };
        // chỉ giữ 20 tập gần nhất
        const keys = Object.keys(all).sort((a, b) => all[b].at - all[a].at);
        keys.slice(20).forEach((k) => delete all[k]);
        store.set("localStorage", "vov_progress", all);
      }
      this.saveState();
    },

    saveState: function () {
      if (!this.track) return;
      store.set("sessionStorage", "vov_player", {
        track: this.track,
        queue: this.queue,
        t: this.time(),
        playing: this.wantPlay,
        rate: this.rate || 1,
      });
    },

    // chuyển trang vẫn giữ nguyên thứ đang nghe
    restore: function () {
      const s = store.get("sessionStorage", "vov_player");
      if (!s || !s.track) return;
      this.queue = s.queue || [];
      this.rate = s.rate || 1;
      this.load(s.track, s.playing, s.track.live ? undefined : s.t);
    },

    bindAudio: function () {
      const a = this.audio;
      ["playing", "pause", "waiting", "loadedmetadata"].forEach((ev) => a.addEventListener(ev, () => this.render()));
      a.addEventListener("timeupdate", () => {
        this.tick();
        this.saveProgress();
      });
      a.addEventListener("ended", () => {
        this.saveProgress(true);
        if (!this.next()) {
          this.wantPlay = false;
          this.render();
        }
      });
      a.addEventListener("error", () => {
        if (a.getAttribute("src") && !this.hls && this.wantPlay) this.fail();
      });
      window.addEventListener("pagehide", () => this.saveProgress(true));
    },

    bindControls: function () {
      document.addEventListener("click", (e) => {
        const btn = e.target.closest("button");
        if (!btn) return;
        const has = (c) => btn.classList.contains(c);

        if (has("js__play")) {
          const track = this.fromButton(btn);
          if (this.same(track, this.track)) return this.toggle();
          const list = btn.closest(".js__queue");
          this.queue = [];
          if (list && !track.live) {
            $$(".js__play:not([data-live])", list)
              .filter((b) => b.offsetParent)
              .map(this.fromButton)
              .forEach((t) => {
                if (!this.queue.some((q) => this.same(q, t))) this.queue.push(t);
              });
          }
          this.load(track, true);
        } else if (has("js__playAll")) {
          const first = $(btn.dataset.target + " .js__play");
          if (first) first.click();
        } else if (has("js__toggle")) this.toggle();
        else if (has("js__back")) this.skip(-15);
        else if (has("js__forward")) this.skip(30);
        else if (has("js__speed")) {
          const i = this.speeds.indexOf(this.rate || 1);
          this.rate = this.speeds[(i + 1) % this.speeds.length];
          this.audio.defaultPlaybackRate = this.audio.playbackRate = this.rate;
          this.render();
        } else if (has("js__sleep")) {
          const steps = [0, 15, 30, 60];
          this.setSleep(steps[(steps.indexOf(this.sleepMin || 0) + 1) % steps.length]);
        } else if (has("js__openFull")) {
          if (window.matchMedia("(max-width: 992px)").matches) {
            this.full.showModal();
            this.render();
          } else if (this.track.link) location.href = this.track.link;
        } else if (has("js__closeFull")) this.full.close();
        else if (has("js__queueItem")) this.load(this.queue[btn.dataset.index], true);
      });

      document.addEventListener("input", (e) => {
        const el = e.target;
        if (el.matches(".js__volume")) {
          this.audio.volume = el.value / 100;
          el.style.setProperty("--p", el.value + "%");
        }
        if (!el.matches(".js__seek")) return;
        const own = el.closest("[data-src]");
        // thanh tua trong trang tập: bấm vào là mở luôn tập đó
        if (own && (!this.track || own.dataset.src !== this.track.src)) {
          const btn = $(".js__play", own);
          this.queue = [];
          this.load(this.fromButton(btn), true, (el.value / 1000) * Number(btn.dataset.sec));
        } else {
          this.seek((el.value / 1000) * this.duration());
        }
      });
      const vol = $(".js__volume");
      if (vol) vol.style.setProperty("--p", vol.value + "%");

      if ("mediaSession" in navigator) {
        const on = (name, fn) => {
          try {
            navigator.mediaSession.setActionHandler(name, fn);
          } catch (e) {}
        };
        on("play", () => !this.wantPlay && this.toggle());
        on("pause", () => this.pause());
        on("seekbackward", () => this.skip(-15));
        on("seekforward", () => this.skip(30));
        on("nexttrack", () => this.next());
      }
    },

    // cập nhật thời gian
    tick: function () {
      if (!this.track) return;
      const t = this.time();
      const d = this.duration();
      const p = this.track.live || !d ? 0 : Math.min(100, (t / d) * 100);
      this.bar.style.setProperty("--p", p + "%");
      const scopes = [this.bar, this.full].concat($$("[data-src]").filter((el) => el.dataset.src === this.track.src));
      scopes.forEach((el) => {
        const seek = $(".js__seek", el);
        if (seek) {
          seek.value = p * 10;
          seek.style.setProperty("--p", p + "%");
          seek.setAttribute("aria-valuetext", fmt(t) + " trên " + fmt(d));
        }
        $$(".js__time", el).forEach((x) => (x.textContent = fmt(t)));
        $$(".js__dur", el).forEach((x) => (x.textContent = fmt(d)));
      });
    },

    // cập nhật toàn bộ giao diện theo trạng thái
    render: function () {
      const tr = this.track;
      const on = this.wantPlay;
      $$(".js__play").forEach((btn) => {
        const mine = on && tr && btn.dataset.audio === tr.src;
        btn.classList.toggle("is-playing", !!mine);
        const label = btn.dataset.label;
        if (label) btn.setAttribute("aria-label", (mine ? "Tạm dừng " : "Nghe ") + label);
        const text = $(".js__playText", btn);
        if (text) {
          if (!text.dataset.text) text.dataset.text = text.textContent;
          text.textContent = mine ? "Đang phát" : text.dataset.text;
        }
      });
      if (!tr) return;

      // chỉ trượt lên ở lần mở đầu tiên, chuyển trang thì đứng yên
      if (this.bar.hidden && !this.restoring) this.bar.classList.add("is-enter");
      this.bar.hidden = false;
      const changed = this.shown && this.shown !== tr.src;
      this.shown = tr.src;
      document.body.classList.add("has-player");
      [this.bar, this.full].forEach((el) => {
        el.classList.toggle("is-live", tr.live);
        $$(".js__cover", el).forEach((x) => {
          if (x.getAttribute("src") !== tr.cover) x.src = tr.cover;
        });
        $$(".js__title", el).forEach((x) => (x.textContent = tr.title));
        $$(".js__show", el).forEach((x) => (x.textContent = tr.show));
      });
      if (changed) motion.enter([$(".player__info", this.bar)].concat($$(".js__cover, .js__title, .js__show", this.full)));
      $$(".js__toggle").forEach((btn) => {
        btn.classList.toggle("is-playing", on);
        btn.classList.toggle("is-loading", on && this.audio.readyState < 3);
        btn.setAttribute("aria-label", on ? "Tạm dừng" : "Phát");
      });
      $$(".js__speed").forEach((x) => (x.textContent = String(this.rate || 1).replace(".", ",") + "x"));
      $$(".js__sleep").forEach((x) => {
        x.classList.toggle("active", !!this.sleepMin);
        const t = $(".js__sleepText", x);
        if (t) t.textContent = this.sleepMin ? "Tắt sau " + this.sleepMin + " phút" : "Hẹn giờ tắt";
      });

      const box = $(".js__queueBox");
      if (box) {
        const i = this.queue.findIndex((t) => this.same(t, tr));
        const rest = i > -1 ? this.queue.slice(i + 1, i + 9) : [];
        box.hidden = !rest.length;
        const ul = $("ul", box);
        ul.textContent = "";
        rest.forEach((t, k) => {
          const li = document.createElement("li");
          const b = document.createElement("button");
          const s = document.createElement("span");
          b.type = "button";
          b.className = "js__queueItem";
          b.dataset.index = i + 1 + k;
          b.textContent = t.title;
          s.textContent = t.show + (t.sec ? ", " + Math.round(t.sec / 60) + " phút" : "");
          b.appendChild(s);
          li.appendChild(b);
          ul.appendChild(li);
        });
      }

      if ("mediaSession" in navigator && window.MediaMetadata) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: tr.title,
          artist: tr.show,
          album: "VOV Giao thông",
          artwork: tr.cover ? [{ src: new URL(tr.cover, location.href).href }] : [],
        });
        navigator.mediaSession.playbackState = on ? "playing" : "paused";
      }
      this.tick();
      this.saveState();
    },
  };

  const app = {
    // menu, tìm kiếm
    handleEvent: function () {
      const menu = $("#menu");
      $$(".js_menu_show").forEach((b) => (b.onclick = () => menu.showModal()));
      $$(".js_menu_close").forEach((b) => (b.onclick = () => menu.close()));

      const form = $("#search-form");
      const btnSearch = $("#header-btn-search");
      if (form && btnSearch) {
        const show = (open) => {
          form.classList.toggle("hidden", !open);
          btnSearch.setAttribute("aria-expanded", open);
          if (open) $("input", form).focus();
        };
        btnSearch.onclick = () => show(form.classList.contains("hidden"));
        document.addEventListener("keydown", (e) => {
          if (e.key === "Escape" && !form.classList.contains("hidden")) {
            show(false);
            btnSearch.focus();
          }
        });
        document.addEventListener("click", (e) => {
          if (!form.contains(e.target) && !btnSearch.contains(e.target)) form.classList.add("hidden");
        });
      }

      // cỡ chữ bài viết
      const size = $(".js__size");
      if (size) {
        size.onclick = () => {
          const big = $(".detail-content").classList.toggle("plusSize");
          size.setAttribute("aria-pressed", big);
        };
      }

      // chia sẻ
      $$(".js__share").forEach((b) => {
        b.onclick = async () => {
          const data = { title: document.title, url: location.href };
          try {
            if (navigator.share) await navigator.share(data);
            else {
              await navigator.clipboard.writeText(data.url);
              toast("Đã sao chép liên kết.");
            }
          } catch (e) {}
        };
      });

      // xem thêm
      $$(".js__loadMore").forEach((b) => {
        b.onclick = () => {
          const more = $$(".js__more[hidden]");
          more.forEach((el) => el.removeAttribute("hidden"));
          b.parentElement.hidden = true;
          motion.enter(more);
          const link = more[0] && $(".news-item__title a, .episode__title a", more[0]);
          if (link) link.focus();
        };
      });

      // đảo thứ tự tập
      $$(".js__sort").forEach((b) => {
        b.onclick = () => {
          const list = $(b.dataset.target);
          Array.from(list.children)
            .reverse()
            .forEach((el) => list.appendChild(el));
          motion.enter(Array.from(list.children));
          b.textContent = b.textContent.trim() === "Mới nhất trước" ? "Cũ nhất trước" : "Mới nhất trước";
        };
      });
    },

    // dải trượt ngang: vuốt là cuộn sẵn có của trình duyệt, js chỉ lo hai nút
    handleSlide: function () {
      $$(".js__slide").forEach((item) => {
        const list = $(".js__slideList", item);
        const prev = $(".js__prev", item);
        const next = $(".js__next", item);
        if (!list || !prev || !next) return;
        const update = () => {
          prev.disabled = list.scrollLeft < 2;
          next.disabled = list.scrollLeft > list.scrollWidth - list.clientWidth - 2;
        };
        const move = (dir) =>
          list.scrollBy({ left: dir * list.clientWidth * 0.6, behavior: motion.off.matches ? "auto" : "smooth" });
        prev.onclick = () => move(-1);
        next.onclick = () => move(1);
        list.addEventListener("scroll", update, { passive: true });
        new ResizeObserver(update).observe(list);
      });
    },

    // lọc danh sách bằng chip: data-filter so với data-group của từng mục
    handleFilter: function () {
      $$(".js__filter").forEach((wrap) => {
        const items = $$(wrap.dataset.target + " > *");
        const chips = $$("button", wrap);
        chips.forEach((chip) => {
          chip.onclick = () => {
            chips.forEach((c) => {
              c.classList.toggle("active", c === chip);
              c.setAttribute("aria-pressed", c === chip);
            });
            const f = chip.dataset.filter;
            // "Tất cả" chỉ hiện các tập đầu, chọn chương trình thì hiện hết
            items.forEach((el, i) => (el.hidden = f ? el.dataset.group !== f : i >= Number(wrap.dataset.limit || 99)));
            motion.enter(items);
          };
        });
      });
    },

    // ghép các tập vừa đủ thời gian đi đường
    handleTrip: function () {
      const box = $("#trip");
      if (!box) return;
      const list = $(".js__tripList", box);
      const sum = $(".js__tripSum", box);
      const source = $$("#episode-list > .episode");
      const chips = $$(".js__trip", box);

      const build = (min) => {
        let left = min * 60 + 30;
        const pick = [];
        const shows = [];
        // ưu tiên mỗi chương trình một tập, sau đó lấp chỗ trống
        [true, false].forEach((unique) => {
          source.forEach((el) => {
            const sec = Number($(".js__play", el).dataset.sec);
            if (sec > left || pick.includes(el) || (unique && shows.includes(el.dataset.group))) return;
            pick.push(el);
            shows.push(el.dataset.group);
            left -= sec;
          });
        });
        list.textContent = "";
        pick.forEach((el) => {
          const c = el.cloneNode(true);
          c.hidden = false;
          c.classList.remove("reveal", "in");
          list.appendChild(c);
        });
        const total = pick.reduce((t, el) => t + Number($(".js__play", el).dataset.sec), 0);
        sum.textContent = pick.length + " tập, tổng " + Math.round(total / 60) + " phút";
        player.render();
      };
      chips.forEach((chip) => {
        chip.onclick = () => {
          chips.forEach((c) => {
            c.classList.toggle("active", c === chip);
            c.setAttribute("aria-pressed", c === chip);
          });
          build(Number(chip.dataset.min));
          motion.enter(Array.from(list.children));
        };
      });
      build(Number($(".js__trip.active", box).dataset.min));
    },

    // các tập đang nghe dở
    handleContinue: function () {
      const box = $("#continue");
      if (!box) return;
      const all = store.get("localStorage", "vov_progress") || {};
      const list = Object.values(all)
        .filter((x) => x.track)
        .sort((a, b) => b.at - a.at)
        .slice(0, 4);
      if (!list.length) return;
      const tpl = $("template", box);
      const wrap = $(".js__continueList", box);
      list.forEach((x) => {
        const el = tpl.content.cloneNode(true);
        const t = x.track;
        $("img", el).src = t.cover;
        const a = $(".episode__title a", el);
        a.textContent = t.title;
        a.href = t.link || "#";
        $(".js__left", el).textContent = "Còn " + Math.max(1, Math.round((x.d - x.t) / 60)) + " phút";
        $(".episode__bar span", el).style.width = (x.t / x.d) * 100 + "%";
        const b = $(".js__play", el);
        Object.assign(b.dataset, { audio: t.src, title: t.title, show: t.show, cover: t.cover, link: t.link, sec: t.sec, label: t.title });
        wrap.appendChild(el);
      });
      box.hidden = false;
      player.render();
    },

    // giờ Việt Nam, tính bằng phút
    nowMin: function () {
      const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
      return this.toMin(p);
    },
    toMin: (s) => Number(s.split(":")[0]) * 60 + Number(s.split(":")[1]),

    // chương trình đang phát: data-schedule = [["06:30","09:15","Tên"], ...]
    updateNow: function () {
      const now = this.nowMin();
      $$("[data-schedule]").forEach((el) => {
        const list = JSON.parse(el.dataset.schedule);
        const cur = list.find((x) => now >= this.toMin(x[0]) && now < this.toMin(x[1]));
        const next = list.find((x) => this.toMin(x[0]) > now);
        $$(".js__now", el).forEach((x) => (x.textContent = cur ? cur[2] : "Đang phát trực tiếp"));
        $$(".js__nextShow", el).forEach((x) => (x.textContent = next ? "Tiếp theo lúc " + next[0] + ": " + next[2] : ""));
      });
      $$(".schedule li").forEach((li) => {
        const s = this.toMin(li.dataset.start);
        const e = this.toMin(li.dataset.end);
        const isNow = now >= s && now < e;
        li.classList.toggle("is-now", isNow);
        li.classList.toggle("is-past", now >= e);
        $(".js__state", li).hidden = !isNow;
      });
    },

    // trang nghe đài: chuyển kênh
    handleRadio: function () {
      const tabs = $$(".js__station");
      if (!tabs.length) return;
      const pick = (tab, push) => {
        tab.parentElement.style.setProperty("--i", tabs.indexOf(tab));
        tabs.forEach((t) => {
          const on = t === tab;
          t.setAttribute("aria-selected", on);
          t.tabIndex = on ? 0 : -1;
          $("#" + t.getAttribute("aria-controls")).hidden = !on;
          $("#hero-" + t.dataset.id).hidden = !on;
        });
        if (push) motion.enter($$("#" + tab.getAttribute("aria-controls") + " .schedule li, #" + tab.getAttribute("aria-controls") + " .empty"));
        if (push) history.replaceState(null, "", "#" + tab.dataset.id);
      };
      tabs.forEach((tab, i) => {
        tab.onclick = () => {
          pick(tab, true);
          // đang nghe đài thì chuyển kênh luôn
          const btn = $("#hero-" + tab.dataset.id + " .js__play");
          if (player.track && player.track.live && player.wantPlay && player.track.src !== btn.dataset.audio) btn.click();
        };
        tab.onkeydown = (e) => {
          const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
          if (!step) return;
          const t = tabs[(i + step + tabs.length) % tabs.length];
          t.focus();
          t.click();
        };
      });
      const fromHash = () => {
        const t = tabs.find((x) => "#" + x.dataset.id === location.hash);
        if (t) pick(t);
      };
      const live = tabs.find((x) => player.track && $("#hero-" + x.dataset.id + " .js__play").dataset.audio === player.track.src);
      if (!location.hash && live) pick(live);
      fromHash();
      window.addEventListener("hashchange", fromHash);
    },

    // video: chỉ nhúng YouTube khi bấm xem
    handleVideo: function () {
      document.addEventListener("click", (e) => {
        const btn = e.target.closest(".js__video");
        if (!btn) return;
        player.wantPlay && player.pause();
        const box = document.createElement("div");
        box.className = btn.className.replace("js__video", "");
        const f = document.createElement("iframe");
        f.src = "https://www.youtube-nocookie.com/embed/" + btn.dataset.video + "?autoplay=1&rel=0";
        f.title = btn.dataset.title;
        f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
        f.allowFullscreen = true;
        box.appendChild(f);
        btn.replaceWith(box);
        f.focus();
      });
    },

    // trang tìm kiếm mẫu: lọc trong danh sách có sẵn, không phân biệt dấu
    handleSearch: function () {
      const page = $("#search-page");
      if (!page) return;
      const norm = (s) =>
        s
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/đ/g, "d");
      const input = $("#q", page);
      const items = $$(".search-result > *", page);
      const count = $(".js__count", page);
      const chips = $$(".js__type", page);
      let type = "";
      const run = () => {
        const words = norm(input.value).split(/\s+/).filter(Boolean);
        let n = 0;
        items.forEach((el) => {
          const text = norm(el.textContent);
          const ok = words.every((w) => text.includes(w)) && (!type || el.dataset.type === type);
          el.hidden = !ok;
          if (ok) n++;
        });
        const q = input.value.trim();
        count.textContent = n ? n + " kết quả" + (q ? " cho “" + q + "”" : "") : "Không có kết quả cho “" + q + "”. Thử từ khóa ngắn hơn.";
      };
      input.value = new URLSearchParams(location.search).get("q") || "";
      input.oninput = run;
      $("form", page).onsubmit = (e) => {
        e.preventDefault();
        run();
      };
      chips.forEach((c) => {
        c.onclick = () => {
          type = c.dataset.type;
          chips.forEach((x) => {
            x.classList.toggle("active", x === c);
            x.setAttribute("aria-pressed", x === c);
          });
          run();
        };
      });
      run();
    },

    // trang liên hệ quảng cáo: xem vị trí ngay trên giao diện thật, đặt trong iframe thu nhỏ
    handleAdDemo: function () {
      const box = $(".js__adDemo");
      if (!box) return;
      const stage = $(".ad-demo__stage", box);
      const screen = $(".ad-demo__screen", box);
      let frame = $("iframe", box);
      const pages = $$(".js__adPage", box);
      const devices = $$(".js__adDevice", box);
      let page = "index";
      let device = window.innerWidth > 992 ? "pc" : "mb";
      let zone = "";

      const fit = () => {
        const width = device === "pc" ? 1440 : 390;
        const scale = screen.clientWidth / width;
        frame.style.width = width + "px";
        frame.style.height = screen.clientHeight / scale + "px";
        frame.style.transform = "scale(" + scale + ")";
      };
      const send = () => zone && frame.contentWindow.postMessage({ adZone: zone }, "*");
      const mark = (list, on) =>
        list.forEach((b) => {
          b.classList.toggle("active", on(b));
          b.setAttribute("aria-pressed", on(b));
        });
      const load = () => {
        zone = "";
        mark(pages, (b) => b.dataset.page === page);
        mark(devices, (b) => b.dataset.device === device);
        $$("[data-list]", box).forEach((l) => (l.hidden = l.dataset.list !== page + "-" + device));
        const btns = $$(".js__adGo", box);
        btns.forEach((b) => b.setAttribute("aria-pressed", "false"));
        $(".js__adCount", box).textContent = btns.filter((b) => !b.closest("[hidden]")).length + " vị trí";
        stage.dataset.device = device;
        screen.classList.add("is-wait");
        // tạo khung mới mỗi lần: không thêm vào lịch sử trình duyệt, không kích hoạt hiệu ứng chuyển trang
        const next = frame.cloneNode();
        next.src = "./" + page + ".html?demo=quang-cao";
        next.onload = () => {
          screen.classList.remove("is-wait");
          send();
        };
        frame.replaceWith(next);
        frame = next;
        fit();
      };

      pages.forEach((b) => (b.onclick = () => ((page = b.dataset.page), load())));
      devices.forEach((b) => (b.onclick = () => ((device = b.dataset.device), load())));
      $$(".js__adGo", box).forEach((b) => {
        b.onclick = () => {
          $$(".js__adGo", box).forEach((x) => x.setAttribute("aria-pressed", x === b));
          zone = b.dataset.zone;
          send();
        };
      });
      window.addEventListener("resize", fit);
      load();
    },

    // trang này đang được mở trong khung demo: ghi tên từng vị trí, khóa mọi thao tác khác
    showAdZones: function () {
      document.documentElement.classList.add("is-ad-demo");
      $$(".ad").forEach((ad) => {
        const body = $(".ad__body", ad);
        const size = body.dataset.size.split("x");
        ad.dataset.label = "Vị trí " + body.id.split("-").pop() + ": " + size.join(" × ");
        if (!$("img, iframe, video, ins, .ad__hold", body)) {
          body.innerHTML = '<span class="ad__hold" style="width:' + size[0] + "px;height:" + size[1] + 'px">Còn trống</span>';
        }
      });
      ["click", "submit"].forEach((type) =>
        document.addEventListener(
          type,
          (e) => {
            e.preventDefault();
            e.stopPropagation();
          },
          true
        )
      );
      window.addEventListener("message", (e) => {
        if (e.source !== window.parent || !e.data || !e.data.adZone) return;
        $$(".ad").forEach((ad) => {
          const on = $(".ad__body", ad).id.split("-").pop() === String(e.data.adZone);
          ad.classList.remove("is-focus");
          if (!on) return;
          void ad.offsetWidth;
          ad.classList.add("is-focus");
          ad.scrollIntoView({ block: "center", behavior: motion.off.matches ? "auto" : "smooth" });
        });
      });
    },

    start: function () {
      if (window.parent !== window && new URLSearchParams(location.search).get("demo") === "quang-cao") {
        this.showAdZones();
        this.updateNow();
        return;
      }
      this.handleEvent();
      this.handleTrip();
      player.init();
      this.handleSlide();
      this.handleFilter();
      this.handleContinue();
      this.updateNow();
      setInterval(() => this.updateNow(), 30000);
      this.handleRadio();
      this.handleVideo();
      this.handleSearch();
      this.handleAdDemo();
      motion.reveal();
    },
  };

  app.start();
});
