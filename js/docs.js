/* The docs: the rail on a phone, the filter, the copy buttons, and the
   section you are on. Nothing here is required to read a page. */
(function () {
  "use strict";

  var body = document.body;
  var menu = document.querySelector("[data-menu]");
  var side = document.querySelector("[data-side]");
  var main = document.querySelector(".dmain");
  var foot = document.querySelector(".dfoot");
  var input = document.querySelector("[data-filter]");
  var links = Array.prototype.slice.call(document.querySelectorAll("[data-side] .dnav a"));
  var empty = document.querySelector("[data-empty]");
  var status = document.querySelector("[data-status]");

  if (menu && side) {
    var menuLabel = menu.querySelector("span");
    /* The sheet covers the page, so the page behind it is taken out of the
       tree: no Tab into content nobody can see, and no reader wandering off. */
    var setMenu = function (open) {
      body.classList.toggle("menu-open", open);
      menu.setAttribute("aria-expanded", open ? "true" : "false");
      if (menuLabel) menuLabel.textContent = open ? "Close" : "Docs menu";
      [main, foot].forEach(function (node) {
        if (!node) return;
        if (open) node.setAttribute("inert", "");
        else node.removeAttribute("inert");
      });
      if (open && input) input.focus();
    };
    window.setMenuOpen = setMenu;
    menu.addEventListener("click", function () {
      setMenu(!body.classList.contains("menu-open"));
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && body.classList.contains("menu-open")) {
        setMenu(false);
        menu.focus();
      }
    });
    /* The scrim is a pseudo-element and cannot be a click target, so the
       page behind it is asked instead. */
    document.addEventListener("click", function (event) {
      if (!body.classList.contains("menu-open")) return;
      if (side.contains(event.target) || menu.contains(event.target)) return;
      setMenu(false);
    });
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
      Array.prototype.forEach.call(document.querySelectorAll("[data-side] .dnav p"), function (label) {
        label.hidden = !!query;
      });
      if (empty) empty.hidden = shown > 0 || !query;
      /* Sighted readers see the pages disappear; everyone else hears this. */
      if (status) {
        status.textContent = !query ? "" : shown === 0
          ? "No page matches that."
          : (shown === 1 ? "One page matches." : shown + " pages match.");
      }
    };
    input.addEventListener("input", filter);

    var openFilter = function () {
      if (window.matchMedia("(max-width: 860px)").matches && menu && window.setMenuOpen) {
        window.setMenuOpen(true);
      }
    };
    document.addEventListener("keydown", function (event) {
      var typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
      if (event.key === "/" && !typing) {
        event.preventDefault();
        openFilter();
        input.focus();
        input.select();
      }
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-find]"), function (button) {
      button.addEventListener("click", function () {
        openFilter();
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

  /* Every block gets a button in its wrapper, so scrolling a long line does
     not take the button with it. */
  Array.prototype.forEach.call(document.querySelectorAll(".dbody .dcode"), function (block) {
    var code = block.querySelector("code");
    if (!code) return;
    var button = document.createElement("button");
    button.type = "button";
    button.className = "dcopy";
    button.textContent = "Copy";
    button.setAttribute("aria-label", "Copy this text");
    var timer;
    button.addEventListener("click", function () {
      var text = code.textContent.replace(/\n+$/, "");
      var done = function () {
        button.textContent = "Copied";
        button.setAttribute("aria-label", "Copied to the clipboard");
        window.clearTimeout(timer);
        timer = window.setTimeout(function () {
          button.textContent = "Copy";
          button.setAttribute("aria-label", "Copy this text");
        }, 1600);
      };
      copyText(text).then(done, function () {
        selectNode(code);
        button.textContent = "Selected";
        button.setAttribute("aria-label", "Selected: press Command C to copy");
        window.clearTimeout(timer);
        timer = window.setTimeout(function () {
          button.textContent = "Copy";
          button.setAttribute("aria-label", "Copy this text");
        }, 1600);
      });
    });
    block.appendChild(button);
  });

  /* A block that scrolls sideways has to be reachable from the keyboard,
     and only then: a tab stop on every code block would be noise. */
  var scrolling = Array.prototype.slice.call(document.querySelectorAll(".dbody pre"));
  var markScrollable = function () {
    scrolling.forEach(function (block) {
      if (block.scrollWidth > block.clientWidth + 2) {
        block.setAttribute("tabindex", "0");
        block.setAttribute("role", "region");
        block.setAttribute("aria-label", "Code, scrolls sideways");
      } else {
        block.removeAttribute("tabindex");
        block.removeAttribute("role");
        block.removeAttribute("aria-label");
      }
    });
  };
  markScrollable();
  window.addEventListener("resize", markScrollable);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(markScrollable);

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
        var here = decodeURIComponent(link.hash.slice(1)) === id;
        link.classList.toggle("is-active", here);
        if (here) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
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
