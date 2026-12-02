/* sidestorewasm — view layer + session/idle manager.
 *
 * No build step, no dependencies: this runs as the page BariStore's
 * WebAssembly program serves, and equally well from a plain static server.
 *
 * Host bridge: the host can listen for postMessage / CustomEvent
 * "sidestorewasm:session.keepalive" (and session.idle / session.end) instead
 * of applying its own fixed 3-minute quit. See README.md.
 */
(function () {
  "use strict";

  var D = window.SIDESTORE_DATA;
  var PREFIX = "sidestorewasm.";

  /* ---------------- storage ------------------------------------------- */

  var store = {
    get: function (key, fallback) {
      try {
        var raw = localStorage.getItem(PREFIX + key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) {
        return fallback;
      }
    },
    set: function (key, value) {
      try {
        localStorage.setItem(PREFIX + key, JSON.stringify(value));
      } catch (e) {
        /* private mode: keep going in memory */
      }
    }
  };

  /* ---------------- small helpers ------------------------------------- */

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }
  function $$(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }
  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[c];
    });
  }
  function clamp(n, lo, hi) {
    return Math.min(hi, Math.max(lo, n));
  }
  function hexToRgb(hex) {
    var h = String(hex || "").replace("#", "");
    if (h.length === 3) {
      h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    }
    var n = parseInt(h, 16);
    if (isNaN(n)) {
      return { r: 107, g: 114, b: 128 };
    }
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function shade(hex, amount) {
    var c = hexToRgb(hex);
    var step = Math.round(2.55 * amount);
    function mix(v) {
      return clamp(v + step, 0, 255).toString(16).padStart(2, "0");
    }
    return "#" + mix(c.r) + mix(c.g) + mix(c.b);
  }
  function alpha(hex, a) {
    var c = hexToRgb(hex);
    return "rgba(" + c.r + "," + c.g + "," + c.b + "," + a + ")";
  }
  function byId(id) {
    for (var i = 0; i < D.apps.length; i++) {
      if (D.apps[i].id === id) {
        return D.apps[i];
      }
    }
    return null;
  }

  /* ---------------- state --------------------------------------------- */

  var DAY = 86400000;

  var state = {
    screen: "news",
    query: "",
    theme: store.get("theme", "auto"),
    idle: store.get("idleTimeout", "30m"),
    wake: store.get("keepAwake", false),
    silence: store.get("keepaliveAudio", false),
    installed: store.get("installed", null)
  };

  if (!state.installed || typeof state.installed !== "object") {
    state.installed = {};
    var now = Date.now();
    D.apps.forEach(function (app) {
      if (app.installed) {
        state.installed[app.id] = now + (app.expiresInDays || 7) * DAY;
      }
    });
    store.set("installed", state.installed);
  }

  function savedInstalled() {
    store.set("installed", state.installed);
  }
  function isActive(app) {
    return (state.installed[app.id] || 0) > Date.now();
  }
  function expiresAt(app) {
    return state.installed[app.id] || 0;
  }

  /* ---------------- chrome: theme, toast, tabs ------------------------- */

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    var light =
      theme === "light" ||
      (theme === "auto" &&
        window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: light)").matches);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", light ? "#f6f6f8" : "#101012");
    }
  }

  var toastTimer = null;
  function toast(message) {
    var node = $("#toast");
    if (!node) {
      return;
    }
    node.textContent = message;
    node.classList.add("is-shown");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      node.classList.remove("is-shown");
    }, 2400);
  }

  function setScreen(name) {
    state.screen = name;
    $$(".screen").forEach(function (screen) {
      screen.classList.toggle(
        "is-active",
        screen.dataset.screen === name
      );
    });
    $$(".tab").forEach(function (tab) {
      var active = tab.dataset.tab === name;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });
    var screen = $("#screen-" + name);
    if (screen) {
      screen.scrollTop = 0;
    }
  }

  /* ---------------- rendering ----------------------------------------- */

  function icon(app, extra) {
    var iconUrl = app.iconURL || null;
    var useGlyph = !iconUrl;
    var iconHtml = useGlyph
      ? '<span class="icon ' + (extra || "") + '" style="--icon-tint:' + esc(app.tint) + '" aria-hidden="true">' + esc(app.glyph) + "</span>"
      : '<img class="icon ' + (extra || "") + '" style="--icon-tint:' + esc(app.tint) + '" src="' + iconUrl + '" alt="" aria-hidden="true" width="52" height="52" loading="lazy" onerror="this.style.display=\'none\';var s=document.createElement(\'span\');s.className=\'icon\';s.classList.add(\'icon-fallback\');s.textContent=\'' + esc(app.glyph) + '\';this.parentNode.insertBefore(s,this.nextSibling);"/>';
    return iconHtml;
  }

  function shot(tint, extra) {
    return (
      '<div class="shot ' +
      (extra || "") +
      '" aria-hidden="true">' +
      '<div class="shot-art" style="--shot-a:' +
      shade(tint, 8) +
      ";--shot-b:" +
      shade(tint, -68) +
      '"></div>' +
      '<div class="shot-ui"><i></i><i></i><i></i><i></i><i></i></div>' +
      "</div>"
    );
  }

  function shots(tint, count, extra) {
    var out = "";
    for (var i = 0; i < count; i++) {
      out += shot(tint, extra);
    }
    return out;
  }

  function renderNews() {
    var list = $("#news-list");
    list.innerHTML = D.news
      .map(function (item) {
        return (
          '<button class="news-card" data-news="' +
          esc(item.id) +
          '" style="--news-tint:' +
          esc(item.tint) +
          ";--news-art:" +
          esc(item.imageTint) +
          '">' +
          '<div class="news-head">' +
          '<div class="news-title">' +
          esc(item.title) +
          "</div>" +
          '<p class="news-body">' +
          esc(item.body) +
          "</p>" +
          "</div>" +
          '<div class="news-art"></div>' +
          '<div class="news-date">' +
          esc(item.date) +
          "</div>" +
          "</button>"
        );
      })
      .join("");
  }

  function renderBrowse() {
    var featuredApp = byId(D.featured.appId);
    $("#featured").innerHTML =
      '<button class="featured" data-app="' +
      esc(featuredApp.id) +
      '">' +
      icon(featuredApp, "featured-icon") +
      '<span class="featured-text">' +
      '<span class="featured-name">' +
      esc(featuredApp.name) +
      "</span>" +
      '<span class="featured-dev">' +
      esc(featuredApp.developer) +
      "</span>" +
      "</span>" +
      '<span class="badge-free">Free</span>' +
      "</button>";

    $("#browse-caption").textContent = D.featured.headline;
    $("#browse-shots").innerHTML = shots(
      featuredApp.tint,
      Math.min(featuredApp.screenshots || 2, 3)
    );

    var q = state.query.trim().toLowerCase();
    var matches = D.apps.filter(function (app) {
      if (!q) {
        return true;
      }
      return (
        app.name.toLowerCase().indexOf(q) !== -1 ||
        app.developer.toLowerCase().indexOf(q) !== -1 ||
        app.category.toLowerCase().indexOf(q) !== -1
      );
    });

    var list = $("#browse-list");
    if (!matches.length) {
      list.innerHTML = '<p class="empty">No apps match “' + esc(state.query) + "”.</p>";
      return;
    }

    list.innerHTML = matches
      .map(function (app) {
        return (
          '<div style="padding:0 16px">' +
          '<button class="banner" data-app="' +
          esc(app.id) +
          '">' +
          icon(app) +
          '<span class="banner-text">' +
          '<span class="banner-name">' +
          esc(app.name) +
          "</span>" +
          '<span class="banner-dev">' +
          esc(app.developer) +
          "</span>" +
          (app.beta ? '<span class="badge-beta">Beta</span>' : "") +
          "</span>" +
          '<span class="pill-free">Free</span>' +
          "</button>" +
          '<p class="caption">' +
          esc(app.subtitle) +
          "</p>" +
          "</div>"
        );
      })
      .join("");
  }

  function expiryLabel(app) {
    var ms = expiresAt(app) - Date.now();
    var days = Math.ceil(ms / DAY);
    if (days >= 1) {
      return { text: days + " " + (days === 1 ? "day" : "days"), cls: "" };
    }
    var hours = Math.max(0, Math.ceil(ms / 3600000));
    return {
      text: hours + " " + (hours === 1 ? "hour" : "hours"),
      cls: hours <= 6 ? " is-critical" : " is-low"
    };
  }

  function renderMyApps() {
    var active = D.apps.filter(isActive);
    var inactive = D.apps.filter(function (app) {
      return !isActive(app);
    });

    $("#active-list").innerHTML = active.length
      ? active
          .map(function (app) {
            var expiry = expiryLabel(app);
            return (
              '<button class="app-row" data-app="' +
              esc(app.id) +
              '">' +
              icon(app) +
              '<span class="app-row-text">' +
              '<span class="app-row-name">' +
              esc(app.name) +
              "</span>" +
              '<span class="app-row-dev">' +
              esc(app.developer) +
              "</span>" +
              "</span>" +
              '<span class="app-row-expiry"><span>Expires in</span>' +
              '<span class="expiry' +
              expiry.cls +
              '">' +
              esc(expiry.text) +
              "</span></span>" +
              "</button>"
            );
          })
          .join("")
      : '<p class="empty">Nothing installed yet. Browse a source and install an app.</p>';

    $("#inactive-list").innerHTML = inactive.length
      ? inactive
          .map(function (app) {
            return (
              '<div class="app-row app-row--inactive">' +
              icon(app) +
              '<span class="app-row-text">' +
              '<span class="app-row-name">' +
              esc(app.name) +
              "</span>" +
              '<span class="app-row-dev">' +
              (expiresAt(app) ? "Expired" : "Not installed") +
              "</span>" +
              "</span>" +
              '<button class="btn-activate" data-activate="' +
              esc(app.id) +
              '">Activate</button>' +
              "</div>"
            );
          })
          .join("")
      : '<p class="empty">Every app in your sources is installed.</p>';
  }

  /* ---------------- sheets -------------------------------------------- */

  var lastFocused = null;

  function openSheet(title, html, plainHeader) {
    lastFocused = document.activeElement;
    $("#sheet-title").textContent = title;
    $("#sheet").classList.toggle("sheet--plain", !!plainHeader);
    $("#sheet-body").innerHTML = html;
    $("#sheet-body").scrollTop = 0;
    var layer = $("#sheet-layer");
    layer.classList.add("is-open");
    layer.setAttribute("aria-hidden", "false");
    $("#sheet-close").focus({ preventScroll: true });
  }

  function closeSheet() {
    var layer = $("#sheet-layer");
    layer.classList.remove("is-open");
    layer.setAttribute("aria-hidden", "true");
    if (lastFocused && lastFocused.focus) {
      lastFocused.focus({ preventScroll: true });
    }
  }

  function openAppDetail(app) {
    var active = isActive(app);
    var actionLabel = active ? "Open" : "Install";
    var expiryLine = active
      ? "Expires in " + expiryLabel(app).text
      : "Free · 7-day profile";

    openSheet(
      app.name,
      '<div class="detail-head">' +
        icon(app) +
        "<div>" +
        '<div class="detail-name">' +
        esc(app.name) +
        "</div>" +
        '<div class="detail-dev">' +
        esc(app.developer) +
        "</div>" +
        '<div class="detail-sub">' +
        esc(app.subtitle) +
        "</div>" +
        "</div>" +
        "</div>" +
        '<div class="detail-actions">' +
        '<button class="btn-primary" data-action="install" data-id="' +
        esc(app.id) +
        '">' +
        actionLabel +
        "</button>" +
        '<button class="btn-ghost" data-action="options" aria-label="Options">⋯</button>' +
        "</div>" +
        '<p class="group-foot" style="padding:0 20px">' +
        esc(expiryLine) +
        "</p>" +
        '<div class="detail-shots">' +
        shots(app.tint, app.screenshots || 2, "detail-shot") +
        "</div>" +
        '<div class="detail-block"><h3>Description</h3>' +
        '<p class="detail-desc">' +
        esc(app.description) +
        "</p></div>" +
        '<div class="info-grid">' +
        '<div class="info-row"><span>Version</span><span>' +
        esc(app.version) +
        "</span></div>" +
        '<div class="info-row"><span>Size</span><span>' +
        esc(app.size) +
        "</span></div>" +
        '<div class="info-row"><span>Category</span><span>' +
        esc(app.category) +
        "</span></div>" +
        '<div class="info-row"><span>Bundle ID</span><span>' +
        esc(app.bundleId) +
        "</span></div>" +
        '<div class="info-row"><span>Requires</span><span>iOS 16 or later</span></div>' +
        "</div>" +
        (app.changelog && app.changelog.length
          ? '<div class="detail-block"><h3>What’s new in ' +
            esc(app.version) +
            "</h3><ul class=\"changelog\">" +
            app.changelog
              .map(function (line) {
                return "<li>" + esc(line) + "</li>";
              })
              .join("") +
            "</ul></div>"
          : ""),
      true
    );
  }

  function openSources() {
    var rows = D.sources
      .map(function (source) {
        return (
          '<button class="source-row" data-source="' +
          esc(source.id) +
          '">' +
          (source.iconURL
            ? '<img class="icon icon--sm" style="--icon-tint:' +
              esc(source.iconTint) +
              '" src="' +
              esc(source.iconURL) +
              '" alt="" aria-hidden="true" width="38" height="38" loading="lazy" />'
            : '<span class="icon icon--sm" style="--icon-tint:' +
              esc(source.iconTint) +
              '">' +
              esc(source.name.charAt(0)) +
              "</span>") +
          '<span class="source-text">' +
          '<span class="source-name">' +
          esc(source.name) +
          "</span>" +
          '<span class="source-url">' +
          esc(source.url) +
          "</span>" +
          "</span>" +
          (source.installed
            ? '<span class="source-check" aria-label="Enabled">✓</span>'
            : "") +
          "</button>"
        );
      })
      .join("");

    openSheet(
      "Sources",
      rows +
        '<p class="group-foot" style="padding:16px 16px 6px">' +
        "Sources come from the host. Tap one to enable or remove it; BariStore " +
        "stores the list in the WASM side, not on a server." +
        "</p>"
    );
  }

  /* ---------------- BariStore's own idle contract ----------------------
   * Copied from BariStore v1.2.4, src/web.rs:
   *
   *   const IDLE: Duration = Duration::from_secs(180);
   *   // A tap or a key on the page (sent at most every 20 s): in use.
   *   ("POST", "/api/use") => { used(); ... }
   *
   * quit_when_idle() wakes every 5 s, treats a running task as use, and ends
   * the store once LAST_USE is 180 s old. So the page keeps the store alive by
   * POSTing /api/use — nothing else resets that timer. On a host that does not
   * answer (a plain static server), it switches itself off after one try.
   * -------------------------------------------------------------------- */

  var Use = (function () {
    var MIN_GAP = 20000;
    var last = 0;
    var available = true;

    function endpoint() {
      try {
        return new URL("api/use", location.href).href;
      } catch (e) {
        return "api/use";
      }
    }

    function post() {
      if (!available) {
        return;
      }
      var now = Date.now();
      if (now - last < MIN_GAP) {
        return;
      }
      last = now;
      try {
        fetch(endpoint(), {
          method: "POST",
          cache: "no-store",
          keepalive: true
        })
          .then(function (response) {
            if (!response.ok) {
              available = false;
            }
          })
          .catch(function () {
            available = false;
          });
      } catch (e) {
        available = false;
      }
    }

    return { post: post, endpoint: endpoint };
  })();

  /* ---------------- siboot's keepalive -------------------------------
   * Copied from FrizzleM/siboot, minis/src/keepalive.rs: PAIRING_SECONDS is
   * 16 minutes of silence, an 8 kHz 8-bit unsigned mono PCM WAV whose samples
   * are 0x80. siboot plays it through the host's background audio so iOS does
   * not suspend Open Minis behind Settings. The same WAV is generated here and
   * looped; it only helps where the host keeps background audio (rootshell
   * uses Location Diary Mode instead, so there it is optional and off).
   * ------------------------------------------------------------------ */

  var Silence = (function () {
    var SECONDS = 16 * 60;
    var RATE = 8000;
    var audio = null;
    var blobUrl = null;

    function silentWav() {
      var data = RATE * SECONDS;
      var buffer = new ArrayBuffer(44 + data);
      var view = new DataView(buffer);
      function tag(offset, text) {
        for (var i = 0; i < text.length; i++) {
          view.setUint8(offset + i, text.charCodeAt(i));
        }
      }
      tag(0, "RIFF");
      view.setUint32(4, 36 + data, true);
      tag(8, "WAVE");
      tag(12, "fmt ");
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, RATE, true);
      view.setUint32(28, RATE, true);
      view.setUint16(32, 1, true);
      view.setUint16(34, 8, true);
      tag(36, "data");
      view.setUint32(40, data, true);
      new Uint8Array(buffer, 44).fill(0x80);
      return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
    }

    function play() {
      if (!state.silence) {
        return;
      }
      if (!audio) {
        blobUrl = blobUrl || silentWav();
        audio = new Audio(blobUrl);
        audio.loop = true;
        audio.hidden = true;
        audio.setAttribute("playsinline", "");
        document.body.appendChild(audio);
      }
      var started = audio.play();
      if (started && started.catch) {
        started.catch(function () {});
      }
    }

    function stop() {
      if (audio) {
        audio.pause();
        audio = null;
      }
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
        blobUrl = null;
      }
    }

    function set(on) {
      state.silence = !!on;
      store.set("keepaliveAudio", state.silence);
      if (state.silence) {
        play();
        toast("siboot keepalive on: 16 minutes of silence");
      } else {
        stop();
        toast("siboot keepalive off");
      }
    }

    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) {
        play();
      }
    });

    return { set: set, play: play, stop: stop };
  })();

  /* ---------------- session / idle ------------------------------------
   * BariStore's host quits after 3 minutes without a tap on its page or a
   * task. SideStore's boot is not a fixed window either, so this keeps the
   * page alive for a configurable time and tells the host.
   *
   * Consumption is kept low on purpose:
   *   · one setTimeout, re-armed on activity — never a ticking loop;
   *   · the timer is dropped while the page is hidden, and the elapsed
   *     time is worked out from a single timestamp when it comes back;
   *   · the 30 s HUD repaint only runs while the page is visible.
   * -------------------------------------------------------------------- */

  var Session = (function () {
    var LIMITS = {
      "3m": 3 * 60000,
      "15m": 15 * 60000,
      "30m": 30 * 60000,
      "1h": 60 * 60000,
      never: 0
    };
    var LABELS = {
      "3m": "3 minutes",
      "15m": "15 minutes",
      "30m": "30 minutes",
      "1h": "1 hour",
      never: "Never"
    };

    var key = state.idle in LIMITS ? state.idle : "30m";
    var last = Date.now();
    var timer = null;
    var hud = null;
    var heart = null;
    var ended = false;
    var wakeLock = null;

    function limit() {
      return LIMITS[key] || 0;
    }
    function remaining() {
      if (!limit()) {
        return Infinity;
      }
      return Math.max(0, limit() - (Date.now() - last));
    }

    function fmt(ms) {
      var total = Math.ceil(ms / 1000);
      var m = Math.floor(total / 60);
      var s = total % 60;
      if (m >= 60) {
        return Math.floor(m / 60) + "h " + String(m % 60).padStart(2, "0") + "m";
      }
      return m + ":" + String(s).padStart(2, "0");
    }

    function notify(type, extra) {
      var message = { source: "sidestorewasm", type: type, idleMs: limit() };
      Object.keys(extra || {}).forEach(function (k) {
        message[k] = extra[k];
      });
      try {
        if (window.parent && window.parent !== window) {
          window.parent.postMessage(message, "*");
        }
      } catch (e) {}
      try {
        if (window.BariStore && typeof window.BariStore.session === "function") {
          window.BariStore.session(message);
        }
      } catch (e) {}
      try {
        window.dispatchEvent(
          new CustomEvent("sidestorewasm:" + type, { detail: message })
        );
      } catch (e) {}
    }

    function paint() {
      var chip = $("#session-value");
      var foot = $("#session-foot");
      var label;
      var cls = "";

      if (ended) {
        label = "Ended";
        cls = "is-off";
      } else if (!limit()) {
        label = "Stays open";
      } else {
        var left = remaining();
        label = fmt(left) + " left";
        if (left < 60000) {
          cls = "is-warn";
        }
      }

      if (chip) {
        chip.innerHTML =
          '<span class="session-chip ' + cls + '"><b></b>' + esc(label) + "</span>";
      }
      if (foot) {
        foot.innerHTML =
          '<span class="session-chip ' +
          cls +
          '"><b></b>Session ' +
          esc(ended ? "ended" : "awake") +
          " · " +
          esc(label) +
          "</span><br />" +
          (limit()
            ? "POST /api/use every 20 s holds BariStore open for " +
              esc(LABELS[key]) +
              "."
            : "No idle quit: /api/use keeps the host up while this page is open.") +
          "<br />One timer, no polling; both stop while the page is hidden.";
      }
    }

    function arm() {
      clearTimeout(timer);
      if (!limit() || ended) {
        return;
      }
      timer = setTimeout(check, remaining() + 40);
    }

    function check() {
      if (!limit() || ended) {
        return;
      }
      if (remaining() > 0) {
        arm();
        return;
      }
      end("idle");
    }

    /* A window longer than BariStore's own 3 minutes can only hold the host
       open by keeping /api/use fresh, so the 3-minute quit never lands. */
    function holdOpen() {
      return limit() === 0 || limit() > 180000;
    }

    function startHeart() {
      stopHeart();
      if (document.hidden || ended || !holdOpen()) {
        return;
      }
      Use.post();
      heart = setInterval(Use.post, 20000);
    }

    function stopHeart() {
      if (heart) {
        clearInterval(heart);
        heart = null;
      }
    }

    function startHud() {
      stopHud();
      if (document.hidden) {
        return;
      }
      hud = setInterval(paint, 30000);
      startHeart();
    }

    function stopHud() {
      stopHeart();
      if (hud) {
        clearInterval(hud);
        hud = null;
      }
    }

    function expireOverlay(text) {
      $("#idle-text").textContent = text;
      $("#idle-overlay").classList.add("is-shown");
      $("#idle-overlay").setAttribute("aria-hidden", "false");
    }

    function hideOverlay() {
      $("#idle-overlay").classList.remove("is-shown");
      $("#idle-overlay").setAttribute("aria-hidden", "true");
    }

    function end(reason) {
      ended = true;
      clearTimeout(timer);
      stopHud();
      if (reason === "idle") {
        expireOverlay(
          "Idle for " +
            LABELS[key] +
            ". BariStore's default quit is 3 minutes; this page held the session " +
            "until now so a long task would not be cut off."
        );
        notify("session.idle", { idleFor: limit() });
      }
      paint();
    }

    function resume() {
      last = Date.now();
      ended = false;
      hideOverlay();
      arm();
      startHud();
      paint();
      notify("session.keepalive", { reason: "resume" });
      toast("Session resumed");
    }

    function touch() {
      /* BariStore's page posts /api/use on a tap or key, at most every 20 s;
         Use.post keeps that throttle, so this can fire on every event. */
      Use.post();
      var now = Date.now();
      if (now - last < 4000) {
        return;
      }
      last = now;
      if (ended) {
        return;
      }
      arm();
      paint();
    }

    function setLimit(nextKey) {
      if (!(nextKey in LIMITS)) {
        return;
      }
      key = nextKey;
      state.idle = nextKey;
      store.set("idleTimeout", nextKey);
      last = Date.now();
      ended = false;
      hideOverlay();
      arm();
      startHeart();
      paint();
      notify("session.keepalive", { reason: "timeout", idleMs: limit() });
      toast("Idle timeout: " + LABELS[key]);
    }

    function quit() {
      clearTimeout(timer);
      stopHud();
      ended = true;
      hideOverlay();
      paint();
      notify("session.end");
      toast("Session ended — the host may quit BariStore");
    }

    function requestWake() {
      if (!state.wake || !navigator.wakeLock || document.hidden) {
        return;
      }
      navigator.wakeLock
        .request("screen")
        .then(function (lock) {
          wakeLock = lock;
          lock.addEventListener("release", function () {
            wakeLock = null;
          });
        })
        .catch(function () {
          toast("Screen lock was refused by the browser");
        });
    }

    function releaseWake() {
      if (wakeLock) {
        wakeLock.release().catch(function () {});
        wakeLock = null;
      }
    }

    function setWake(on) {
      state.wake = !!on;
      store.set("keepAwake", state.wake);
      if (state.wake) {
        requestWake();
        toast("Screen stays awake while the store is open");
      } else {
        releaseWake();
        toast("Screen may sleep again");
      }
      paint();
    }

    function bind() {
      var events = ["pointerdown", "keydown", "wheel", "touchstart"];
      events.forEach(function (name) {
        document.addEventListener(name, touch, { passive: true });
      });

      document.addEventListener("visibilitychange", function () {
        if (document.hidden) {
          clearTimeout(timer);
          stopHud();
        } else {
          if (limit() && remaining() <= 0) {
            end("idle");
          } else {
            arm();
            startHud();
            paint();
          }
          requestWake();
        }
      });

      window.addEventListener("pagehide", function () {
        clearTimeout(timer);
        stopHud();
      });

      window.addEventListener("pageshow", function () {
        if (!ended) {
          last = Date.now();
          arm();
          startHud();
          paint();
        }
      });
    }

    function boot() {
      arm();
      startHud();
      paint();
      bind();
      if (state.wake) {
        requestWake();
      }
      /* Tell the host how long this page intends to idle for. The host should
         use idleMs instead of its own 3-minute constant. */
      notify("session.keepalive", { reason: "boot", idleMs: limit() });
    }

    return {
      boot: boot,
      paint: paint,
      setLimit: setLimit,
      setWake: setWake,
      resume: resume,
      quit: quit,
      key: function () {
        return key;
      },
      limit: limit
    };
  })();

  /* ---------------- actions ------------------------------------------- */

  function install(id) {
    var app = byId(id);
    if (!app) {
      return;
    }
    state.installed[app.id] = Date.now() + 7 * DAY;
    savedInstalled();
    renderMyApps();
    Session.paint();
    toast(app.name + " installed — expires in 7 days");
    if ($("#sheet-layer").classList.contains("is-open")) {
      openAppDetail(app);
    }
  }

  function activate(id) {
    install(id);
  }

  function refreshAll() {
    var now = Date.now();
    var count = 0;
    D.apps.forEach(function (app) {
      if (isActive(app)) {
        state.installed[app.id] = now + 7 * DAY;
        count++;
      }
    });
    savedInstalled();
    renderMyApps();
    Session.paint();
    toast(
      count
        ? "Renewed " + count + " profile" + (count === 1 ? "" : "s") + " — nothing re-signed"
        : "Nothing to refresh"
    );
  }

  /* ---------------- events -------------------------------------------- */

  function bindEvents() {
    $$(".tab").forEach(function (tab) {
      tab.addEventListener("click", function () {
        setScreen(tab.dataset.tab);
      });
    });

    document.addEventListener("click", function (event) {
      var target = event.target.closest(
        "[data-app],[data-toast],[data-open-sources],[data-activate],[data-action],[data-source],[data-news]"
      );
      if (!target) {
        return;
      }

      if (target.hasAttribute("data-open-sources")) {
        openSources();
        return;
      }
      if (target.hasAttribute("data-activate")) {
        event.stopPropagation();
        activate(target.getAttribute("data-activate"));
        return;
      }
      if (target.hasAttribute("data-toast")) {
        toast(target.getAttribute("data-toast"));
        return;
      }
      if (target.hasAttribute("data-news")) {
        toast("News opens in Safari from the host app");
        return;
      }
      if (target.hasAttribute("data-source")) {
        var source = D.sources.filter(function (s) {
          return s.id === target.getAttribute("data-source");
        })[0];
        if (source) {
          source.installed = !source.installed;
          var count = $("#sources-count");
          if (count) {
            count.textContent = String(
              D.sources.filter(function (s) {
                return s.installed;
              }).length
            );
          }
          toast(source.name + (source.installed ? " enabled" : " removed"));
          openSources();
        }
        return;
      }
      if (target.hasAttribute("data-app")) {
        var app = byId(target.getAttribute("data-app"));
        if (app) {
          openAppDetail(app);
        }
        return;
      }
      if (target.hasAttribute("data-action")) {
        var action = target.getAttribute("data-action");
        if (action === "install") {
          var targetApp = byId(target.getAttribute("data-id"));
          if (!targetApp) {
            return;
          }
          if (isActive(targetApp)) {
            toast("Opening " + targetApp.name + "…");
          } else {
            install(targetApp.id);
          }
        } else if (action === "options") {
          toast("Icon, App ID and memory limit are set here after install");
        }
      }
    });

    $("#sheet-close").addEventListener("click", closeSheet);
    $("#scrim").addEventListener("click", closeSheet);
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        closeSheet();
      }
    });

    var searchToggle = $("#search-toggle");
    searchToggle.addEventListener("click", function () {
      var bar = $("#searchbar");
      var open = bar.classList.toggle("hidden") === false;
      searchToggle.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) {
        $("#search-input").focus();
      }
    });

    $("#search-input").addEventListener("input", function (event) {
      state.query = event.target.value;
      renderBrowse();
    });

    $("#refresh-all").addEventListener("click", refreshAll);

    $("#import-ipa").addEventListener("click", function () {
      toast("Pick an IPA in Files — the host signs it on this device");
    });

    $("#inactive-help").addEventListener("click", function () {
      toast("Inactive apps are signed out or expired; Activate signs them again");
    });

    $("#theme-select").addEventListener("change", function (event) {
      state.theme = event.target.value;
      store.set("theme", state.theme);
      applyTheme(state.theme);
    });

    $("#idle-select").addEventListener("change", function (event) {
      Session.setLimit(event.target.value);
    });

    $("#wake-switch").addEventListener("click", function () {
      var next = this.getAttribute("aria-checked") !== "true";
      this.setAttribute("aria-checked", next ? "true" : "false");
      Session.setWake(next);
    });

    $("#silence-switch").addEventListener("click", function () {
      var next = this.getAttribute("aria-checked") !== "true";
      this.setAttribute("aria-checked", next ? "true" : "false");
      Silence.set(next);
    });

    $("#idle-resume").addEventListener("click", Session.resume);
    $("#quit-session").addEventListener("click", Session.quit);

    $("#updates-pill").addEventListener("click", function () {
      toast("All apps are up to date");
    });

    if (window.matchMedia) {
      var query = window.matchMedia("(prefers-color-scheme: light)");
      var onChange = function () {
        if (state.theme === "auto") {
          applyTheme("auto");
        }
      };
      if (query.addEventListener) {
        query.addEventListener("change", onChange);
      }
    }
  }

  /* ---------------- boot ---------------------------------------------- */

  function boot() {
    applyTheme(state.theme);

    var themeSelect = $("#theme-select");
    if (themeSelect) {
      themeSelect.value = state.theme;
    }
    var idleSelect = $("#idle-select");
    if (idleSelect) {
      idleSelect.value = Session.key();
    }
    var wakeSwitch = $("#wake-switch");
    if (wakeSwitch) {
      wakeSwitch.setAttribute("aria-checked", state.wake ? "true" : "false");
    }
    var silenceSwitch = $("#silence-switch");
    if (silenceSwitch) {
      silenceSwitch.setAttribute(
        "aria-checked",
        state.silence ? "true" : "false"
      );
    }
    if (state.silence) {
      /* Autoplay needs a gesture: resume the silence on the first tap. */
      var resumeSilence = function () {
        document.removeEventListener("pointerdown", resumeSilence);
        Silence.play();
      };
      document.addEventListener("pointerdown", resumeSilence, { once: true });
    }
    var sourcesCount = $("#sources-count");
    if (sourcesCount) {
      sourcesCount.textContent = String(
        D.sources.filter(function (s) {
          return s.installed;
        }).length
      );
    }

    renderNews();
    renderBrowse();
    renderMyApps();
    bindEvents();
    setScreen("news");
    Session.boot();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
