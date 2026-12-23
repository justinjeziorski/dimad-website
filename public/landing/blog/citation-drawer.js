(function (global) {
  "use strict";

  function CitationDrawer(options) {
    this.root = (options && options.root) || document.getElementById("citation-drawer");
    this.panel = this.root ? this.root.querySelector("[data-citation-panel]") : null;
    this.publicationEl = this.root ? this.root.querySelector("[data-citation-publication]") : null;
    this.titleEl = this.root ? this.root.querySelector("[data-citation-title]") : null;
    this.dateEl = this.root ? this.root.querySelector("[data-citation-date]") : null;
    this.excerptEl = this.root ? this.root.querySelector("[data-citation-excerpt]") : null;
    this.sourceEl = this.root ? this.root.querySelector("[data-citation-source]") : null;
    this.lastFocus = null;
    this.isOpen = false;
    this.bind();
  }

  CitationDrawer.prototype.bind = function () {
    if (!this.root) return;
    const self = this;
    this.root.addEventListener("click", function (event) {
      if (event.target === self.root || event.target.closest("[data-citation-close]")) {
        self.close();
      }
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && self.isOpen) {
        event.preventDefault();
        self.close();
      }
    });
  };

  CitationDrawer.prototype.open = function (citation) {
    if (!this.root || !citation) return;
    this.lastFocus = document.activeElement;
    if (this.publicationEl) this.publicationEl.textContent = citation.publication || "Original source";
    if (this.titleEl) this.titleEl.textContent = citation.title || "Cited source";
    if (this.dateEl) this.dateEl.textContent = citation.published || "Date not listed";
    if (this.excerptEl) this.excerptEl.textContent = citation.excerpt || "";
    if (this.sourceEl) {
      this.sourceEl.href = citation.url || "#";
      this.sourceEl.hidden = !citation.url;
    }
    this.root.classList.add("is-open");
    this.root.setAttribute("aria-hidden", "false");
    document.body.classList.add("citation-drawer-open");
    this.isOpen = true;
    const closeBtn = this.root.querySelector("[data-citation-close]");
    if (closeBtn) closeBtn.focus();
  };

  CitationDrawer.prototype.close = function () {
    if (!this.root || !this.isOpen) return;
    this.root.classList.remove("is-open");
    this.root.setAttribute("aria-hidden", "true");
    document.body.classList.remove("citation-drawer-open");
    this.isOpen = false;
    if (this.lastFocus && typeof this.lastFocus.focus === "function") {
      this.lastFocus.focus();
    }
  };

  CitationDrawer.bindLinks = function (drawer, scope) {
    const root = scope || document;
    root.querySelectorAll("[data-cite-url]").forEach(function (link) {
      link.addEventListener("click", function (event) {
        event.preventDefault();
        event.stopPropagation();
        const url = link.getAttribute("data-cite-url") || "";
        const text = link.getAttribute("data-cite-text") || link.textContent || "";
        const citation = typeof global.DIMAD_FIND_CITATION === "function"
          ? global.DIMAD_FIND_CITATION(url, text)
          : { url: url, title: text, publication: "Original source", published: "", excerpt: text };
        drawer.open(citation);
      });
    });
  };

  global.CitationDrawer = CitationDrawer;
})(window);
