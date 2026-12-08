/* The docs: the rail on a phone, the search box, and the section you are on. */
(function () {
  "use strict";

  var body = document.body;
  var menu = document.querySelector("[data-menu]");
  var side = document.querySelector("[data-side]");
  var input = document.querySelector("[data-filter]");
  var links = Array.prototype.slice.call(document.querySelectorAll("[data-side] .dnav a"));
  var empty = document.querySelector("[data-empty]");

  if (menu && side) {
    var menuLabel = menu.querySelector("span");
    var setMenu = function (open) {
      body.classList.toggle("menu-open", open);
      menu.setAttribute("aria-expanded", open ? "true" : "false");
      if (menuLabel) menuLabel.textContent = open ? "Close" : "Docs menu";
      if (open && input) input.focus();
    };
    menu.addEventListener("click", function () {
      setMenu(!body.classList.contains("menu-open"));
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && body.classList.contains("menu-open")) {
        setMenu(false);
        menu.focus();
      }
    });
    /* A link inside the sheet should close it, or the page stays covered. */
    Array.prototype.forEach.call(side.querySelectorAll("a"), function (link) {
      link.addEventListener("click", function () {
        if (body.classList.contains("menu-open") && link.getAttribute("href") !== location.hash) setMenu(false);
      });
    });
  }

  if (input) {
    var filter = function () {
      var query = input.value.trim().toLowerCase();
      var shown = 0;
      links.forEach(function (link) {
        var text = (link.getAttribute("data-text") || link.textContent).toLowerCase();
        var hit = !query || text.indexOf(query) !== -1;
        link.classList.toggle("is-hidden", !hit);
        if (hit) shown += 1;
      });
      document.querySelectorAll("[data-side] .dnav p").forEach(function (label) {
        label.hidden = !!query;
      });
      if (empty) empty.hidden = shown > 0 || !query;
    };
    input.addEventListener("input", filter);
    document.addEventListener("keydown", function (event) {
      var typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
      if (event.key === "/" && !typing) {
        event.preventDefault();
        if (window.matchMedia("(max-width: 860px)").matches && menu) {
          body.classList.add("menu-open");
          menu.setAttribute("aria-expanded", "true");
        }
        input.focus();
        input.select();
      }
    });
    document.querySelectorAll("[data-find]").forEach(function (button) {
      button.addEventListener("click", function () {
        if (window.matchMedia("(max-width: 860px)").matches && menu) {
          body.classList.add("menu-open");
          menu.setAttribute("aria-expanded", "true");
        }
        input.focus();
      });
    });
  }

  /* The commands are worth copying: the line is long, and a phone keyboard
     has no place for it. Falls back to selecting the text. */
  function copyText(text) {
    return new Promise(function (resolve, reject) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(resolve, function () {
          legacy(text) ? resolve() : reject();
        });
      } else {
        legacy(text) ? resolve() : reject();
      }
    });
  }

  function legacy(text) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (error) { ok = false; }
    document.body.removeChild(area);
    return ok;
  }

  function selectNode(node) {
    var selection = window.getSelection();
    if (!selection) return;
    var range = document.createRange();
    range.selectNodeContents(node);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  Array.prototype.forEach.call(document.querySelectorAll(".dbody pre"), function (block) {
    var code = block.querySelector("code");
    if (!code) return;
    var button = document.createElement("button");
    button.type = "button";
    button.className = "dcopy";
    button.textContent = "Copy";
    button.setAttribute("aria-label", "Copy this command");
    var timer;
    button.addEventListener("click", function () {
      var text = code.textContent.replace(/\n+$/, "");
      var done = function () {
        button.textContent = "Copied";
        window.clearTimeout(timer);
        timer = window.setTimeout(function () { button.textContent = "Copy"; }, 1600);
      };
      copyText(text).then(done, function () { selectNode(code); });
    });
    block.appendChild(button);
  });

  var toc = Array.prototype.slice.call(document.querySelectorAll("[data-toc] a"));
  if (toc.length && "IntersectionObserver" in window) {
    var headings = toc
      .map(function (link) {
        var id = decodeURIComponent(link.hash.slice(1));
        return document.getElementById(id);
      })
      .filter(Boolean);

    var mark = function (id) {
      toc.forEach(function (link) {
        link.classList.toggle("is-active", decodeURIComponent(link.hash.slice(1)) === id);
      });
    };

    var seen = new Map();
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          seen.set(entry.target.id, entry.isIntersecting ? entry.boundingClientRect.top : null);
        });
        var current = headings.filter(function (heading) {
          return seen.get(heading.id) !== null && seen.get(heading.id) !== undefined;
        })[0];
        if (current) {
          mark(current.id);
        } else {
          var passed = headings.filter(function (heading) {
            return heading.getBoundingClientRect().top < 120;
          });
          if (passed.length) mark(passed[passed.length - 1].id);
        }
      },
      { rootMargin: "-80px 0px -65% 0px", threshold: [0, 1] }
    );

    headings.forEach(function (heading) {
      observer.observe(heading);
    });
  }
})();
