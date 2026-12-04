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

  /* ---------------- the store's own API --------------------------------
   * The page sidestore serves answers a few local routes under its own
   * random path, so they are relative to this page (web.py):
   *
   *   GET  api/state   → app.snapshot(): the apps the store installed (with
   *                      their expiry), the device's own app list, updates,
   *                      setup and settings
   *   POST api/action  → "check" (pairs and loads the device's app list),
   *                      "refresh", "refresh_all", "clear_cache" …
   *
   * From a plain static server none of them answers, and the page keeps the
   * bundled demo data in js/data.js.
   * -------------------------------------------------------------------- */

  var STORE_SIGNER = "Apple iPhone OS Application Signing";

  var Host = (function () {
    var snap = null;
    var loaded = false;
    var asked = false;
    var catalog = {};

    function url(path) {
      try {
        return new URL(path, location.href).href;
      } catch (e) {
        return path;
      }
    }

    function json(path, init, ms) {
      var options = init || {};
      var timer = null;
      if (typeof AbortController === "function") {
        var controller = new AbortController();
        options.signal = controller.signal;
        timer = setTimeout(function () {
          controller.abort();
        }, ms || 4000);
      }
      return fetch(url(path), options).then(
        function (response) {
          clearTimeout(timer);
          if (!response.ok) {
            throw new Error("HTTP " + response.status);
          }
          return response.json();
        },
        function (error) {
          clearTimeout(timer);
          throw error;
        }
      );
    }

    function state(ms) {
      return json("api/state", { cache: "no-store" }, ms).then(function (value) {
        if (!value || !Array.isArray(value.installed)) {
          throw new Error("not the store's page");
        }
        snap = value;
        loaded = true;
        return snap;
      });
    }

    /* The sources' catalog has an icon URL for every app it lists; a device
       app the store did not install gets its icon from there, through the
       store's own icon route. */
    function loadCatalog() {
      return json("api/catalog", { cache: "no-store" }, 6000)
        .then(function (value) {
          var apps = (value && value.apps) || [];
          apps.forEach(function (app) {
            if (app && app.bundle_id && app.icon) {
              catalog[app.bundle_id] = app.icon;
            }
          });
        })
        .catch(function () {});
    }

    /* The device's id carries its team (com.kdt.livecontainer.59H8P962S8);
       the catalog's is the app's own (com.kdt.livecontainer). */
    function catalogIcon(bundleId) {
      if (!bundleId) {
        return "";
      }
      if (catalog[bundleId]) {
        return catalog[bundleId];
      }
      var keys = Object.keys(catalog);
      for (var i = 0; i < keys.length; i++) {
        if (bundleId.indexOf(keys[i] + ".") === 0) {
          return catalog[keys[i]];
        }
      }
      return "";
    }

    /* The device's app list is filled by the store's own check (web.py:
       action "check" → app.load_device_apps). Ask once, when paired and the
       list has not been loaded yet. */
    function load() {
      return state(4000)
        .then(function () {
          return loadCatalog();
        })
        .then(
          function () {
            var setup = snap.setup || {};
            var seen =
              Array.isArray(snap.device_apps) && snap.device_apps.length;
            if (!asked && setup.paired && !seen) {
              asked = true;
              return action("check", {}, 15000)
                .then(function () {
                  return again(700);
                })
                .then(
                  function () {
                    return snap;
                  },
                  function () {
                    return snap;
                  }
                );
            }
            return snap;
          },
          function () {
            return null;
          }
        );
    }

    function action(name, extra, ms) {
      var body = { action: name };
      Object.keys(extra || {}).forEach(function (key) {
        body[key] = extra[key];
      });
      return json(
        "api/action",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          cache: "no-store"
        },
        ms || 120000
      );
    }

    function again(delay) {
      return new Promise(function (resolve) {
        setTimeout(resolve, delay || 900);
      })
        .then(function () {
          return state(4000);
        })
        .catch(function () {
          return snap;
        });
    }

    function ready() {
      return loaded;
    }

    function installed() {
      return loaded ? snap.installed : [];
    }

    /* The device's own apps that are not the store's: every other app on the
       device that was installed with a profile (App Store apps are on every
       device and none is one to renew), as page.html's detectedApps() finds
       them. BariStore, siboot and anything else sideloaded show up here. */
    function detected() {
      if (!loaded) {
        return [];
      }
      var mine = {};
      snap.installed.forEach(function (entry) {
        mine[entry.bundle_id] = true;
        Object.keys(entry.ids || {}).forEach(function (dir) {
          mine[entry.ids[dir]] = true;
        });
      });
      return (snap.device_apps || [])
        .filter(function (app) {
          return (
            app.bundle_id &&
            app.name &&
            !mine[app.bundle_id] &&
            app.signer !== STORE_SIGNER
          );
        })
        .map(function (app) {
          return {
            bundle_id: app.bundle_id,
            name: app.name,
            version: app.version,
            signer: app.signer,
            icon_url: app.icon_url || catalogIcon(app.bundle_id)
          };
        })
        .sort(byName);
    }

    function updates() {
      return (snap && snap.updates) || [];
    }

    function selfUpdate() {
      return !!(snap && snap.self_update);
    }

    function info() {
      return {
        app: (snap && snap.app_name) || "",
        version: (snap && snap.version) || ""
      };
    }

    function iconUrl(value) {
      return value ? "icon?u=" + encodeURIComponent(value) : "";
    }

    return {
      load: load,
      again: again,
      action: action,
      ready: ready,
      installed: installed,
      detected: detected,
      updates: updates,
      selfUpdate: selfUpdate,
      info: info,
      iconUrl: iconUrl,
      catalogIcon: catalogIcon
    };
  })();

  function byName(a, b) {
    return String(a.name || "").localeCompare(String(b.name || ""));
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
    $$("[data-collapse]").forEach(function (header) {
      header.classList.remove("is-scrolled");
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

  function hostExpiry(entry) {
    if (!entry.expires) {
      return null;
    }
    var ms = entry.expires * 1000 - Date.now();
    var days = Math.ceil(ms / DAY);
    if (days >= 1) {
      return { text: days + " " + (days === 1 ? "day" : "days"), cls: "" };
    }
    if (days === 0) {
      return { text: "Today", cls: " is-critical" };
    }
    return { text: "Expired", cls: " is-critical" };
  }

  /* An app with no icon anywhere gets a tile built from its name: two
     initials over a colour of the name's own, never a bare letter. */
  function initials(name) {
    var words = String(name || "").trim().split(/\s+/);
    var first = (words[0] || "?").charAt(0);
    var second = words.length > 1 ? words[1].charAt(0) : words[0].charAt(1) || "";
    return (first + second).toUpperCase();
  }

  function tintFor(name) {
    var text = String(name || "");
    var hue = 0;
    for (var i = 0; i < text.length; i++) {
      hue = (hue * 31 + text.charCodeAt(i)) % 360;
    }
    return "hsl(" + hue + " 62% 46%)";
  }

  function hostIcon(entry, extra) {
    var url = Host.iconUrl(
      entry.icon_url || Host.catalogIcon(entry.bundle_id)
    );
    var cls = "icon" + (extra ? " " + extra : "");
    var tint = tintFor(entry.name);
    var mark = initials(entry.name);
    if (!url) {
      return (
        '<span class="' +
        cls +
        '" style="--icon-tint:' +
        tint +
        '" aria-hidden="true">' +
        esc(mark) +
        "</span>"
      );
    }
    return (
      '<img class="' +
      cls +
      '" style="--icon-tint:' +
      tint +
      '" src="' +
      esc(url) +
      '" alt="" aria-hidden="true" width="61" height="61" loading="lazy" ' +
      "onerror=\"this.style.display='none';var s=document.createElement('span');s.className='" +
      cls +
      "';s.style.setProperty('--icon-tint','" +
      tint +
      "');s.textContent='" +
      mark +
      "';this.parentNode.insertBefore(s,this.nextSibling);\" />"
    );
  }

  function hostCard(entry) {
    var expiry = hostExpiry(entry);
    return (
      '<button class="app-card" data-host-app="' +
      esc(entry.bundle_id) +
      '">' +
      hostIcon(entry) +
      '<span class="app-card-text">' +
      '<span class="app-card-name">' +
      esc(entry.name || entry.bundle_id) +
      "</span>" +
      '<span class="app-card-dev">' +
      esc(entry.version || "") +
      "</span>" +
      "</span>" +
      (expiry
        ? '<span class="app-card-expiry"><span class="label">Expires in</span>' +
          '<span class="expiry' +
          expiry.cls +
          '">' +
          esc(expiry.text) +
          "</span></span>"
        : "<span></span>") +
      "</button>"
    );
  }

  function foundCard(app, attribute) {
    return (
      '<button class="app-card app-card--found" ' +
      (attribute || "data-host-found") +
      '="' +
      esc(app.bundle_id) +
      '">' +
      hostIcon(app) +
      '<span class="app-card-text">' +
      '<span class="app-card-name">' +
      esc(app.name) +
      "</span>" +
      '<span class="app-card-dev">' +
      esc(app.version || app.bundle_id) +
      "</span>" +
      "</span>" +
      '<span class="app-card-tag">Not SideStore’s</span>' +
      "</button>"
    );
  }

  function renderHostApps() {
    var list = Host.installed().slice().sort(byName);
    var found = Host.detected();
    var info = Host.info();
    var count = Host.updates().length + (Host.selfUpdate() ? 1 : 0);

    $("#installed-list").innerHTML = list.length
      ? list
          .map(function (entry) {
            return hostCard(entry);
          })
          .join("")
      : '<p class="empty">Apps you install from the store appear here.</p>';

    $("#detected-section").classList.toggle("hidden", !found.length);
    $("#detected-list").innerHTML = found
      .map(function (app) {
        return foundCard(app);
      })
      .join("");

    var pill = $("#updates-pill");
    pill.textContent = count
      ? String(count) + " Update" + (count === 1 ? "" : "s") + " Available"
      : "No Updates Available";
    pill.classList.toggle("has-updates", count > 0);

    var foot = $("#myapps-foot");
    foot.innerHTML =
      '<span class="session-chip is-off"><b></b>' +
      esc(info.app || "host") +
      " · " +
      esc(info.version || "") +
      "</span><br />" +
      esc(
        list.length +
          " app" +
          (list.length === 1 ? "" : "s") +
          " signed · " +
          found.length +
          " on this device"
      );

  }

  function renderMyApps() {
    if (Host.ready()) {
      renderHostApps();
      return;
    }
    var active = D.apps.filter(isActive);

    $("#installed-list").innerHTML = active.length
      ? active
          .map(function (app) {
            var expiry = expiryLabel(app);
            return (
              '<button class="app-card" data-app="' +
              esc(app.id) +
              '">' +
              icon(app) +
              '<span class="app-card-text">' +
              '<span class="app-card-name">' +
              esc(app.name) +
              "</span>" +
              '<span class="app-card-dev">' +
              esc(app.developer) +
              "</span>" +
              "</span>" +
              '<span class="app-card-expiry"><span class="label">Expires in</span>' +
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

    /* No store behind this page: the bundled stand-ins for the device's own
       apps, so the section is there to see. */
    var found = D.detected || [];
    $("#detected-section").classList.toggle("hidden", !found.length);
    $("#detected-list").innerHTML = found
      .map(function (app) {
        return foundCard(app, "data-demo-found");
      })
      .join("");

  }

  function renderSources() {
    $("#sources-list").innerHTML = D.sources
      .map(function (source) {
        var mark = source.installed
          ? '<span class="source-item-state" aria-label="Enabled">✓</span>'
          : '<span class="source-item-state is-off" aria-label="Off">+</span>';
        var art = source.iconURL
          ? '<img class="icon icon--sm" style="--icon-tint:' +
            esc(source.iconTint) +
            '" src="' +
            esc(source.iconURL) +
            '" alt="" aria-hidden="true" width="38" height="38" loading="lazy" />'
          : '<span class="icon icon--sm" style="--icon-tint:' +
            esc(source.iconTint) +
            '">' +
            esc(source.name.charAt(0)) +
            "</span>";
        return (
          '<button class="source-item" data-source="' +
          esc(source.id) +
          '">' +
          art +
          '<span class="source-item-text">' +
          '<span class="source-item-name">' +
          esc(source.name) +
          "</span>" +
          '<span class="source-item-url">' +
          esc(source.url) +
          "</span>" +
          "</span>" +
          mark +
          "</button>"
        );
      })
      .join("");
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

  function openHostApp(entry, found) {
    var rows = "";
    function row(label, value) {
      rows +=
        '<div class="info-row"><span>' +
        esc(label) +
        "</span><span>" +
        esc(value) +
        "</span></div>";
    }
    row("Version", entry.version || "—");
    row("Bundle ID", entry.bundle_id);
    if (found) {
      row("Signer", entry.signer || "—");
    } else {
      row("Team", entry.team || "—");
      row(
        "Expires",
        entry.expires ? new Date(entry.expires * 1000).toLocaleString() : "—"
      );
      if (typeof entry.ipa === "boolean") {
        row("IPA kept", entry.ipa ? "Yes" : "No");
      }
    }

    openSheet(
      entry.name || entry.bundle_id,
      '<div class="detail-head">' +
        hostIcon(entry) +
        "<div>" +
        '<div class="detail-name">' +
        esc(entry.name || entry.bundle_id) +
        "</div>" +
        '<div class="detail-sub">' +
        esc(found ? "On this device" : "Signed by the store") +
        "</div>" +
        "</div>" +
        "</div>" +
        (found
          ? ""
          : '<div class="detail-actions"><button class="btn-primary" data-host-refresh="' +
            esc(entry.bundle_id) +
            '">Refresh</button></div>') +
        (found
          ? '<p class="sheet-copy">Already installed on this device, and not by the store: it has no profile here to renew.</p>'
          : "") +
        '<div class="info-grid">' +
        rows +
        "</div>",
      true
    );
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
        '<p class="sheet-copy" style="padding:10px 20px 0">' +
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

  /* SideStore's Settings rows that open their own page; each one is a sheet
     here, in the same grouped card style as the list it came from. */

  function openSettingsSheet(name) {
    if (name === "icons") {
      openSheet(
        "Change App Icon",
        '<p class="sheet-copy">Personalize your SideStore experience by choosing an alternate app icon.</p>' +
          '<div class="icon-grid">' +
          '<button class="icon-choice is-selected" data-icon-choice aria-label="Default icon">SS</button>' +
          '<button class="icon-choice" data-icon-choice aria-label="Dark icon">▦</button>' +
          '<button class="icon-choice" data-icon-choice aria-label="Light icon">◆</button>' +
          "</div>"
      );
      return;
    }

    if (name === "health") {
      openSheet(
        "Health Check",
        '<div class="check-list">' +
          '<div class="check-row"><span>Pairing record</span><span class="ok">✓</span></div>' +
          '<div class="check-row"><span>Signing certificate</span><span class="ok">✓</span></div>' +
          '<div class="check-row"><span>App ID</span><span class="ok">✓</span></div>' +
          '<div class="check-row"><span>Developer portal</span><span class="ok">✓</span></div>' +
          '<div class="check-row"><span>Tunnel</span><span class="no">—</span></div>' +
          "</div>" +
          '<p class="sheet-copy">The tunnel only runs while a refresh or an install is in flight. It is opened from the pairing record on this device.</p>'
      );
      return;
    }

    if (name === "log") {
      openSheet(
        "Error Log",
        '<pre class="log-view">12:04:11  page served on 127.0.0.1\n12:04:11  POST /api/use · 200\n12:06:02  refresh · 3 profiles renewed\n12:06:02  no errors</pre>' +
          '<p class="sheet-copy">The log holds no passwords or keys. Long runs scroll back further in the host\u2019s own log.</p>'
      );
      return;
    }

    if (name === "attempts") {
      openSheet(
        "Refresh Attempts",
        '<div class="check-list">' +
          '<div class="check-row"><span>SideStore</span><span class="ok">renewed</span></div>' +
          '<div class="check-row"><span>LiveContainer</span><span class="ok">renewed</span></div>' +
          '<div class="check-row"><span>Provenance EMU</span><span class="ok">renewed</span></div>' +
          '<div class="check-row"><span>DolphinOS</span><span class="no">not installed</span></div>' +
          "</div>" +
          '<p class="sheet-copy">A refresh renews the provisioning profile only. Nothing is downloaded, signed or uploaded again.</p>'
      );
      return;
    }

    if (name === "licenses") {
      openSheet(
        "Licenses",
        '<p class="sheet-copy"><strong>BariStore</strong> — MIT, by barismd. The store this page is built on.</p>' +
          '<p class="sheet-copy"><strong>SideStore</strong> — AGPL-3.0, by the SideStore Team. Interface, icons and assets.</p>' +
          '<p class="sheet-copy"><strong>siboot</strong> — by FrizzleM. The silent-audio keepalive.</p>' +
          '<p class="sheet-copy">Not affiliated with Apple, BariStore, SideStore or siboot.</p>'
      );
      return;
    }

    if (name === "how") {
      openSheet(
        "How it works",
        '<p class="sheet-copy">SideStore signs apps with <strong>your own free Apple ID</strong>. A free account\u2019s certificate lasts seven days, so an app stops launching when its profile runs out.</p>' +
          '<p class="sheet-copy">A refresh renews the profile; the app and its data stay where they are. Background Refresh does that automatically when the device is on Wi-Fi.</p>' +
          '<p class="sheet-copy">This page keeps the store open by sending <strong>POST /api/use</strong> at most every 20 seconds. One timer, no polling: with a 3-minute timeout asked for, the page stops sending and the host is free to quit.</p>'
      );
    }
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

    /* The large title folds into the bar once a screen scrolls, as in
       SideStore's own screenshots. */
    $$("[data-collapse]").forEach(function (header) {
      var screen = header.parentElement;
      if (!screen) {
        return;
      }
      screen.addEventListener(
        "scroll",
        function () {
          header.classList.toggle("is-scrolled", screen.scrollTop > 26);
        },
        { passive: true }
      );
    });

    document.addEventListener("click", function (event) {
      var target = event.target.closest(
        "[data-app],[data-toast],[data-sheet],[data-goto],[data-activate],[data-action],[data-source],[data-news],[data-icon-choice],[data-host-app],[data-host-found],[data-host-refresh],[data-demo-found]"
      );
      if (!target) {
        return;
      }

      if (target.hasAttribute("data-goto")) {
        setScreen(target.getAttribute("data-goto"));
        return;
      }
      if (target.hasAttribute("data-icon-choice")) {
        closeSheet();
        toast("App icon changed");
        return;
      }
      if (target.hasAttribute("data-host-refresh")) {
        var refreshId = target.getAttribute("data-host-refresh");
        toast("Refreshing…");
        Host.action("refresh", { bundle_id: refreshId })
          .then(function (answer) {
            toast(answer && answer.message ? answer.message : "Refresh started");
            return Host.again(1500);
          })
          .then(function () {
            if (Host.ready()) {
              renderHostApps();
            }
          })
          .catch(function () {
            toast("The store did not answer");
          });
        return;
      }
      if (target.hasAttribute("data-demo-found")) {
        var demoOne = (D.detected || []).filter(function (d) {
          return d.bundle_id === target.getAttribute("data-demo-found");
        })[0];
        if (demoOne) {
          openHostApp(demoOne, true);
        }
        return;
      }
      if (target.hasAttribute("data-host-found")) {
        var foundOne = Host.detected().filter(function (d) {
          return d.bundle_id === target.getAttribute("data-host-found");
        })[0];
        if (foundOne) {
          openHostApp(foundOne, true);
        }
        return;
      }
      if (target.hasAttribute("data-host-app")) {
        var hostOne = Host.installed().filter(function (d) {
          return d.bundle_id === target.getAttribute("data-host-app");
        })[0];
        if (hostOne) {
          openHostApp(hostOne, false);
        }
        return;
      }
      if (target.hasAttribute("data-activate")) {
        event.stopPropagation();
        activate(target.getAttribute("data-activate"));
        return;
      }
      if (target.hasAttribute("data-source")) {
        var source = D.sources.filter(function (s) {
          return s.id === target.getAttribute("data-source");
        })[0];
        if (source) {
          source.installed = !source.installed;
          renderSources();
          toast(source.name + (source.installed ? " enabled" : " removed"));
        }
        return;
      }
      if (target.hasAttribute("data-news")) {
        toast("News opens in Safari from the host app");
        return;
      }
      if (target.hasAttribute("data-sheet")) {
        openSettingsSheet(target.getAttribute("data-sheet"));
        return;
      }
      if (target.hasAttribute("data-toast")) {
        toast(target.getAttribute("data-toast"));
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
        } else if (action === "clear-cache") {
          if (Host.ready()) {
            Host.action("clear_cache")
              .then(function (answer) {
                toast(answer && answer.message ? answer.message : "Cache cleared");
              })
              .catch(function () {
                toast("The store did not answer");
              });
            return;
          }
          var cleared = 0;
          try {
            Object.keys(localStorage).forEach(function (key) {
              if (key.indexOf(PREFIX) === 0 && key !== PREFIX + "installed") {
                localStorage.removeItem(key);
                cleared++;
              }
            });
          } catch (e) {}
          toast(cleared ? "Cache cleared" : "Nothing cached to clear");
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

    $("#refresh-all").addEventListener("click", function () {
      if (!Host.ready()) {
        refreshAll();
        return;
      }
      toast("Refreshing all apps…");
      Host.action("refresh_all")
        .then(function (answer) {
          toast(answer && answer.message ? answer.message : "Refresh started");
          return Host.again(1500);
        })
        .then(function () {
          if (Host.ready()) {
            renderHostApps();
          }
        })
        .catch(function () {
          toast("The store did not answer");
        });
    });

    $("#import-ipa").addEventListener("click", function () {
      toast("Pick an IPA in Files — the host signs it on this device");
    });

    $("#add-source").addEventListener("click", function () {
      toast("Paste a source URL in the host app to add it");
    });

    $("#beta-switch").addEventListener("click", function () {
      var next = this.getAttribute("aria-checked") !== "true";
      this.setAttribute("aria-checked", next ? "true" : "false");
      store.set("beta", next);
      toast(next ? "Beta updates on" : "Beta updates off");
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

    var betaSwitch = $("#beta-switch");
    if (betaSwitch) {
      betaSwitch.setAttribute(
        "aria-checked",
        store.get("beta", false) ? "true" : "false"
      );
    }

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
    renderSources();
    bindEvents();

    /* Served by the store, My Apps switches to what it really has installed:
       the apps it signed, and everything else the device lists. */
    Host.load().then(function () {
      if (Host.ready()) {
        renderMyApps();
      }
    });
    setScreen("news");
    Session.boot();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
