/* sidestorewasm — the small amount of JavaScript the page needs.
   Everything here is an enhancement: the page reads and installs fine
   without it. */

(function () {
  "use strict";

  var doc = document.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var head = document.getElementById("site-head");
  var scrollbar = document.getElementById("scrollbar");

  doc.classList.remove("no-js");
  doc.classList.add("js");

  /* ---------- Install command: public and beta ---------------------- */

  var installLine = document.getElementById("installline");
  var installLine2 = document.getElementById("installline2");
  var segButtons = Array.prototype.slice.call(document.querySelectorAll(".seg-btn"));
  var rawHost = "https://raw.githubusercontent.com/";

  function withBreaks(text) {
    var frag = document.createDocumentFragment();
    text.split("/").forEach(function (part, index, parts) {
      frag.appendChild(document.createTextNode(part));
      if (index < parts.length - 1) {
        frag.appendChild(document.createTextNode("/"));
        frag.appendChild(document.createElement("wbr"));
      }
    });
    return frag;
  }

  function fillInstall(line, branch) {
    if (!line) return;
    line.textContent = "";
    var first = document.createElement("span");
    first.appendChild(withBreaks("curl -fsSL " + rawHost));
    var rest = document.createElement("span");
    rest.className = "cmd-break";
    rest.appendChild(withBreaks("prsevend/sidestorewasm/"));
    var tail = document.createElement("span");
    tail.className = "cmd-nowrap";
    tail.textContent = branch + "/install.sh | sh";
    rest.appendChild(tail);
    line.appendChild(first);
    line.appendChild(rest);
  }

  function setChannel(button) {
    var branch = button.getAttribute("data-channel") || "main";
    segButtons.forEach(function (other) {
      var on = other === button;
      other.classList.toggle("is-on", on);
      other.setAttribute("aria-pressed", on ? "true" : "false");
    });
    fillInstall(installLine, branch);
    fillInstall(installLine2, branch);
    var box = installLine && installLine.closest(".cmdbox");
    if (box) {
      box.classList.add("flash");
      window.setTimeout(function () { box.classList.remove("flash"); }, 420);
    }
  }

  segButtons.forEach(function (button) {
    button.addEventListener("click", function () { setChannel(button); });
  });

  /* ---------- Copy buttons ------------------------------------------ */

  function selectNode(node) {
    var range = document.createRange();
    range.selectNodeContents(node);
    var selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  /* Older browsers, and Safari when the clipboard permission is refused. */
  function legacyCopy(text) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    document.body.appendChild(area);
    area.select();
    var copied = false;
    try { copied = document.execCommand("copy"); } catch (error) { copied = false; }
    document.body.removeChild(area);
    return copied;
  }

  Array.prototype.forEach.call(document.querySelectorAll("[data-copy]"), function (button) {
    var label = button.querySelector("span");
    var previousLabel = button.getAttribute("aria-label");
    var timer;
    button.addEventListener("click", function () {
      var source = document.querySelector(button.getAttribute("data-copy"));
      if (!source) return;
      var text = source.textContent.trim();
      var done = function () {
        button.classList.add("done");
        button.setAttribute("aria-label", "Copied to the clipboard");
        if (label) label.textContent = "Copied";
        window.clearTimeout(timer);
        timer = window.setTimeout(function () {
          button.classList.remove("done");
          button.setAttribute("aria-label", previousLabel || "Copy the install command");
          if (label) label.textContent = "Copy";
        }, 1600);
      };
      var fallback = function () {
        if (legacyCopy(text)) done();
        else selectNode(source);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else {
        fallback();
      }
    });
  });

  /* ---------- The store screens ------------------------------------- */

  var tabs = Array.prototype.slice.call(document.querySelectorAll(".screen-tab"));
  var panels = Array.prototype.slice.call(document.querySelectorAll(".panel"));

  function showScreen(tab) {
    tabs.forEach(function (other) {
      var on = other === tab;
      other.setAttribute("aria-selected", on ? "true" : "false");
      other.tabIndex = on ? 0 : -1;
    });
    var target = tab.getAttribute("aria-controls");
    panels.forEach(function (panel) { panel.hidden = panel.id !== target; });
  }

  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () { showScreen(tab); });
  });

  if (tabs.length) {
    var tablist = tabs[0].parentNode;
    tablist.addEventListener("keydown", function (event) {
      var index = tabs.indexOf(document.activeElement);
      if (index < 0) return;
      var next = null;
      if (event.key === "ArrowDown" || event.key === "ArrowRight") next = (index + 1) % tabs.length;
      if (event.key === "ArrowUp" || event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
      if (event.key === "Home") next = 0;
      if (event.key === "End") next = tabs.length - 1;
      if (next === null) return;
      event.preventDefault();
      tabs[next].focus();
      showScreen(tabs[next]);
    });
  }

  /* ---------- Header, progress and the menu ------------------------- */

  var sweep = null;

  function paint() {
    if (head) head.classList.toggle("scrolled", window.scrollY > 6);
    if (scrollbar) {
      var room = document.documentElement.scrollHeight - window.innerHeight;
      var value = room > 0 ? Math.min(window.scrollY / room, 1) : 0;
      scrollbar.style.transform = "scaleX(" + value + ")";
    }
    if (sweep) sweep();
  }

  var queued = false;
  function onScroll() {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(function () { queued = false; paint(); });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", paint);
  paint();

  var menuButton = document.querySelector(".menu-btn");
  var mobileNav = document.getElementById("mobile-nav");

  function setMenu(open) {
    if (!head || !menuButton) return;
    head.classList.toggle("menu-open", open);
    menuButton.setAttribute("aria-expanded", open ? "true" : "false");
    menuButton.setAttribute("aria-label", open ? "Close the menu" : "Open the menu");
  }

  if (menuButton && mobileNav) {
    menuButton.addEventListener("click", function () {
      setMenu(!head.classList.contains("menu-open"));
    });
    Array.prototype.forEach.call(mobileNav.querySelectorAll("a"), function (link) {
      link.addEventListener("click", function () { setMenu(false); });
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") setMenu(false);
    });
    document.addEventListener("click", function (event) {
      if (head.classList.contains("menu-open") && !head.contains(event.target)) setMenu(false);
    });
  }

  /* ---------- Which section am I in? -------------------------------- */

  var navLinks = Array.prototype.slice.call(document.querySelectorAll(".nav a[href^='#']"));
  if ("IntersectionObserver" in window && navLinks.length) {
    var byId = {};
    navLinks.forEach(function (link) { byId[link.getAttribute("href").slice(1)] = link; });
    var watched = Object.keys(byId)
      .map(function (id) { return document.getElementById(id); })
      .filter(Boolean);
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting || window.scrollY < 90) return;
        navLinks.forEach(function (link) { link.removeAttribute("aria-current"); });
        if (byId[entry.target.id]) byId[entry.target.id].setAttribute("aria-current", "true");
      });
    }, { rootMargin: "-42% 0px -52% 0px", threshold: 0 });
    watched.forEach(function (section) { spy.observe(section); });

    var clearAtTop = function () {
      if (window.scrollY >= 90) return;
      navLinks.forEach(function (link) { link.removeAttribute("aria-current"); });
    };
    clearAtTop();
    window.addEventListener("scroll", clearAtTop, { passive: true });
  }

  /* ---------- Reveal on scroll -------------------------------------- */

  var reveals = Array.prototype.slice.call(document.querySelectorAll(".reveal"));
  if ("IntersectionObserver" in window && !reduceMotion.matches) {
    var revealer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("in");
        revealer.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.04 });
    reveals.forEach(function (element) { revealer.observe(element); });
  } else {
    reveals.forEach(function (element) { element.classList.add("in"); });
  }

  /* ---------- The idea, one line at a time -------------------------- */

  var statement = document.querySelector(".statement-text");
  if (statement && !reduceMotion.matches) {
    statement.classList.add("can-sweep");
    sweep = function () {
      var rect = statement.getBoundingClientRect();
      var view = window.innerHeight || 800;
      var start = view * 0.94;
      var end = view * 0.38;
      var progress = (start - rect.top) / (start - end);
      progress = Math.max(0, Math.min(1, progress));
      statement.style.setProperty("--p", progress.toFixed(3));
    };
    sweep();
  }

  /* ---------- Numbers that arrive with you -------------------------- */

  var statNumbers = Array.prototype.slice.call(document.querySelectorAll(".stat b[data-count]"));
  if (statNumbers.length && "IntersectionObserver" in window && !reduceMotion.matches) {
    var countTo = function (number) {
      var target = parseInt(number.getAttribute("data-count"), 10);
      var began = null;
      var frame = function (now) {
        if (began === null) began = now;
        var progress = Math.min((now - began) / 900, 1);
        var eased = 1 - Math.pow(1 - progress, 3);
        number.textContent = String(Math.round(target * eased));
        if (progress < 1) window.requestAnimationFrame(frame);
        else number.textContent = String(target);
      };
      window.requestAnimationFrame(frame);
    };
    var counter = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        counter.unobserve(entry.target);
        countTo(entry.target);
      });
    }, { threshold: 0.55 });
    statNumbers.forEach(function (number) {
      number.textContent = "0";
      counter.observe(number);
    });
  }

  /* ---------- A little depth under the pointer ---------------------- */

  var heroArt = document.querySelector(".hero-art");
  var stack = document.querySelector(".stack");
  if (heroArt && stack && window.matchMedia("(hover: hover) and (pointer: fine)").matches && !reduceMotion.matches) {
    heroArt.addEventListener("pointermove", function (event) {
      var rect = heroArt.getBoundingClientRect();
      var x = (event.clientX - rect.left) / rect.width - 0.5;
      var y = (event.clientY - rect.top) / rect.height - 0.5;
      stack.style.setProperty("--mx", (x * 13).toFixed(1) + "px");
      stack.style.setProperty("--my", (y * 11).toFixed(1) + "px");
    });
    heroArt.addEventListener("pointerleave", function () {
      stack.style.setProperty("--mx", "0px");
      stack.style.setProperty("--my", "0px");
    });
  }

  /* ---------- A little light under the cursor ----------------------- */

  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    Array.prototype.forEach.call(document.querySelectorAll(".b-card"), function (card) {
      card.addEventListener("pointermove", function (event) {
        var rect = card.getBoundingClientRect();
        card.style.setProperty("--mx", (event.clientX - rect.left) + "px");
        card.style.setProperty("--my", (event.clientY - rect.top) + "px");
      });
    });
  }

  /* ---------- One question at a time -------------------------------- */

  var questions = Array.prototype.slice.call(document.querySelectorAll(".faq details"));
  questions.forEach(function (question) {
    question.addEventListener("toggle", function () {
      if (!question.open) return;
      questions.forEach(function (other) { if (other !== question) other.open = false; });
    });
  });
})();