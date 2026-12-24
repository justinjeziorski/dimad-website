(function () {
  "use strict";

  let posts = Array.isArray(window.DIMAD_BLOG_POSTS) ? window.DIMAD_BLOG_POSTS.slice() : [];
  let postsReady = null;
  const embedRoot = document.getElementById("view-nomad-guides");
  const isEmbed = !!embedRoot;
  let indexReady = false;
  let newsletterReady = false;
  let clicksCache = null;

  function formatDate(iso) {
    const date = new Date(iso + "T00:00:00");
    if (Number.isNaN(date.getTime())) return iso;
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  function postBySlug(slug) {
    return posts.find((post) => post.slug === slug) || null;
  }

  async function loadPosts() {
    if (postsReady) return postsReady;
    postsReady = (async () => {
      try {
        const res = await fetch("/api/blog/posts", { cache: "no-store" });
        const data = await res.json();
        if (data && Array.isArray(data.posts) && data.posts.length) {
          posts = data.posts;
        }
      } catch (err) {
        console.warn("Blog posts unavailable, using local catalog", err);
      }
      return posts;
    })();
    return postsReady;
  }

  async function refreshPosts() {
    postsReady = null;
    return loadPosts();
  }

  function embedSlug() {
    const hash = String(window.location.hash || "").replace(/^#/, "");
    const match = hash.match(/^nomad-guides\/([a-z0-9-]+)$/i);
    return match ? match[1] : "";
  }

  function currentSlug() {
    if (isEmbed) return embedSlug();
    const path = window.location.pathname.replace(/\/+$/, "");
    const match = path.match(/\/blog\/([a-z0-9-]+)$/i);
    if (match) return match[1];
    const params = new URLSearchParams(window.location.search);
    return params.get("slug") || "";
  }

  function postHref(slug) {
    return isEmbed
      ? "#nomad-guides/" + encodeURIComponent(slug)
      : "/blog/" + encodeURIComponent(slug);
  }

  function indexHref() {
    return isEmbed ? "#nomad-guides" : "/blog";
  }

  async function fetchClicks() {
    try {
      const res = await fetch("/api/blog/clicks", { cache: "no-store" });
      const data = await res.json();
      clicksCache = data && data.clicks ? data.clicks : {};
      return clicksCache;
    } catch (err) {
      console.warn("Blog click counts unavailable", err);
      clicksCache = clicksCache || {};
      return clicksCache;
    }
  }

  async function recordClick(slug) {
    try {
      await fetch("/api/blog/click", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug })
      });
    } catch (err) {
      console.warn("Blog click was not recorded", err);
    }
  }

  function postContent(post) {
    if (!post) return "";
    if (post.bodyHtml) return String(post.bodyHtml);
    if (Array.isArray(post.body)) {
      return post.body.map((block) => {
        if (block && typeof block === "object") return String(block.text || "");
        return String(block || "");
      }).join(" ");
    }
    return String(post.bodyText || post.body || "");
  }

  function calculateReadTime(content) {
    const text = String(content || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/[#>*_~`]/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/&[a-z]+;/gi, " ")
      .replace(/&#\d+;/g, " ");
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    const minutes = Math.ceil(words / 200);
    return Math.max(1, minutes);
  }

  function metaHtml(post) {
    const minutes = calculateReadTime(postContent(post));
    return (
      '<div class="blog-meta">' +
      '<span class="blog-tag">' + escapeHtml(post.tag) + "</span>" +
      '<span class="blog-meta__rest">' +
      escapeHtml(formatDate(post.date)) +
      " · " + minutes + " min read" +
      "</span></div>"
    );
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function featureHtml(post) {
    return (
      '<a class="blog-feature" href="' + postHref(post.slug) + '">' +
      '<div class="blog-feature__media"><img src="' + escapeHtml(post.image) + '" alt="' + escapeHtml(post.imageAlt) + '" /></div>' +
      '<div class="blog-feature__body">' +
      metaHtml(post) +
      '<h2 class="blog-feature__title">' + escapeHtml(post.title) + "</h2>" +
      '<p class="blog-feature__dek">' + escapeHtml(post.dek) + "</p>" +
      "</div></a>"
    );
  }

  function cardHtml(post) {
    return (
      '<a class="blog-card" href="' + postHref(post.slug) + '">' +
      '<div class="blog-card__media"><img src="' + escapeHtml(post.image) + '" alt="' + escapeHtml(post.imageAlt) + '" loading="lazy" /></div>' +
      '<div class="blog-card__body">' +
      metaHtml(post) +
      '<h3 class="blog-card__title">' + escapeHtml(post.title) + "</h3>" +
      '<p class="blog-card__dek">' + escapeHtml(post.dek) + "</p>" +
      "</div></a>"
    );
  }

  function sortPosts(list, mode, clicks) {
    const copy = list.slice();
    if (mode === "popular") {
      copy.sort((a, b) => {
        const diff = (Number(clicks[b.slug]) || 0) - (Number(clicks[a.slug]) || 0);
        if (diff) return diff;
        return String(b.date).localeCompare(String(a.date));
      });
      return copy;
    }
    copy.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    return copy;
  }

  function renderIndex(mode, clicks) {
    const featuredMount = document.getElementById("blogFeatured");
    const gridMount = document.getElementById("blogGrid");
    if (!featuredMount || !gridMount) return;
    const sorted = sortPosts(posts, mode, clicks);
    if (!sorted.length) {
      featuredMount.innerHTML = '<div class="blog-empty">No posts yet.</div>';
      gridMount.innerHTML = "";
      return;
    }
    const [first, ...rest] = sorted;
    featuredMount.innerHTML = featureHtml(first);
    gridMount.innerHTML = rest.length
      ? '<div class="blog-grid">' + rest.map((post) => cardHtml(post)).join("") + "</div>"
      : "";
  }

  async function initIndex() {
    await loadPosts();
    const tabs = Array.from(document.querySelectorAll("[data-blog-tab]"));
    let mode = "recent";
    const clicks = await fetchClicks();

    function setMode(next) {
      mode = next;
      tabs.forEach((tab) => {
        const active = tab.getAttribute("data-blog-tab") === mode;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-selected", active ? "true" : "false");
      });
      renderIndex(mode, clicks);
    }

    if (!indexReady) {
      tabs.forEach((tab) => {
        tab.addEventListener("click", () => setMode(tab.getAttribute("data-blog-tab") || "recent"));
      });
      indexReady = true;
    }

    const activeTab = tabs.find((tab) => tab.classList.contains("is-active"));
    setMode((activeTab && activeTab.getAttribute("data-blog-tab")) || "recent");
  }

  function renderRichText(text) {
    const source = String(text || "");
    const re = /\[([^\]]+)\]\(([^)]+)\)/g;
    let html = "";
    let last = 0;
    let match;
    while ((match = re.exec(source))) {
      html += escapeHtml(source.slice(last, match.index));
      html +=
        '<a href="' + (isEmbed ? (window.location.hash || "#nomad-guides") : "#citation") + '" class="blog-cite" data-cite-url="' +
        escapeHtml(match[2]) +
        '" data-cite-text="' +
        escapeHtml(match[1]) +
        '">' +
        escapeHtml(match[1]) +
        "</a>";
      last = match.index + match[0].length;
    }
    html += escapeHtml(source.slice(last));
    return html;
  }

  function renderBody(body) {
    return (body || []).map((block) => {
      if (block && typeof block === "object") {
        if (block.type === "h2") return "<h2>" + escapeHtml(block.text) + "</h2>";
        if (block.type === "h3") return "<h3>" + escapeHtml(block.text) + "</h3>";
        return "<p>" + renderRichText(block.text) + "</p>";
      }
      return "<p>" + renderRichText(block) + "</p>";
    }).join("");
  }

  function citationHref() {
    return isEmbed ? (window.location.hash || "#nomad-guides") : "#citation";
  }

  function renderHtmlBody(html) {
    const wrap = document.createElement("div");
    wrap.innerHTML = String(html || "");
    wrap.querySelectorAll("script,style").forEach((node) => node.remove());
    wrap.querySelectorAll("p,h2,h3").forEach((node) => {
      if (!String(node.textContent || "").trim() && !node.querySelector("img")) node.remove();
    });
    const walker = document.createTreeWalker(wrap, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);
    textNodes.forEach((node) => {
      const source = String(node.nodeValue || "");
      if (!/\[[^\]]+\]\([^)]+\)/.test(source) || !node.parentNode || node.parentNode.closest("a")) return;
      const frag = document.createElement("span");
      let last = 0;
      const re = /\[([^\]]+)\]\(([^)]+)\)/g;
      let match;
      let html = "";
      while ((match = re.exec(source))) {
        html += escapeHtml(source.slice(last, match.index));
        html +=
          '<a href="' + citationHref() + '" class="blog-cite" data-cite-url="' +
          escapeHtml(match[2]) +
          '" data-cite-text="' +
          escapeHtml(match[1]) +
          '">' +
          escapeHtml(match[1]) +
          "</a>";
        last = match.index + match[0].length;
      }
      if (!last) return;
      html += escapeHtml(source.slice(last));
      frag.innerHTML = html;
      while (frag.firstChild) node.parentNode.insertBefore(frag.firstChild, node);
      node.parentNode.removeChild(node);
    });
    wrap.querySelectorAll("a[href]").forEach((link) => {
      const href = link.getAttribute("href") || "";
      if (!/^https?:\/\//i.test(href)) return;
      link.classList.add("blog-cite");
      link.setAttribute("data-cite-url", href);
      link.setAttribute("data-cite-text", link.textContent || href);
      link.setAttribute("href", citationHref());
    });
    return wrap.innerHTML;
  }

  function renderPostBody(post) {
    if (post && post.bodyHtml) return renderHtmlBody(post.bodyHtml);
    return renderBody(post && post.body);
  }

  function renderPost(post) {
    const root = document.getElementById("blogPost");
    if (!root) return;
    if (!isEmbed) document.title = post.title + " — AUTONOMOUS by dimad";
    const related = posts.filter((item) => item.slug !== post.slug).slice(0, 3);
    root.innerHTML =
      '<a class="blog-back" href="' + indexHref() + '">&larr; Back to AUTONOMOUS</a>' +
      metaHtml(post) +
      "<h1>" + escapeHtml(post.title) + "</h1>" +
      '<p class="blog-post__dek">' + escapeHtml(post.dek) + "</p>" +
      '<figure class="blog-post__hero"><img src="' + escapeHtml(post.image) + '" alt="' + escapeHtml(post.imageAlt) + '" /></figure>' +
      '<div class="blog-post__body">' + renderPostBody(post) + "</div>" +
      (isEmbed ? "" :
        '<div class="blog-post__subscribe">' +
        "<p>Get new posts, travel guides, and promotional offers from <span class=\"about-dimad\">dimad</span></p>" +
        '<form class="blog-post__subscribe-form" data-inline-newsletter>' +
        '<label class="sr-only" for="blog-subscribe-email">Email</label>' +
        '<input id="blog-subscribe-email" name="fields[email]" type="email" required autocomplete="email" placeholder="you@company.com" />' +
        '<input type="hidden" name="ml-submit" value="1">' +
        '<input type="hidden" name="anticsrf" value="true">' +
        '<button type="submit" class="gold-cta-glow">Subscribe</button>' +
        '<p class="blog-post__subscribe-error hidden" data-newsletter-error></p>' +
        '<p class="blog-post__subscribe-success hidden" data-newsletter-success>You\'re on the list. Watch your inbox.</p>' +
        "</form></div>") +
      '<section class="blog-related"><h2>More from AUTONOMOUS</h2><div class="blog-grid">' +
      related.map((item) => cardHtml(item)).join("") +
      "</div></section>";
    if (window.blogCitationDrawer && window.CitationDrawer) {
      window.CitationDrawer.bindLinks(window.blogCitationDrawer, root);
    }
    const inlineForm = root.querySelector("[data-inline-newsletter]");
    if (inlineForm) inlineForm.addEventListener("submit", submitNewsletter);
  }

  function showEmbedPane(which) {
    const indexPane = document.getElementById("dashBlogIndex");
    const postPane = document.getElementById("dashBlogPost");
    if (indexPane) indexPane.classList.toggle("hidden", which !== "index");
    if (postPane) postPane.classList.toggle("hidden", which !== "post");
    if (embedRoot) embedRoot.scrollTop = 0;
  }

  async function initPost() {
    await loadPosts();
    const slug = currentSlug();
    const post = postBySlug(slug);
    const missing = document.getElementById("blogMissing");
    const root = document.getElementById("blogPost");
    if (!post) {
      if (root) root.classList.add("hidden");
      if (missing) missing.classList.remove("hidden");
      if (!isEmbed) document.title = "Post not found — AUTONOMOUS by dimad";
      return;
    }
    if (root) root.classList.remove("hidden");
    if (missing) missing.classList.add("hidden");
    await recordClick(post.slug);
    renderPost(post);
  }

  const MAILERLITE_SUBSCRIBE =
    "https://assets.mailerlite.com/jsonp/2736426/forms/202608495558657187/subscribe";

  function openNewsletter() {
    const modal = document.getElementById("newsletter-modal");
    const error = document.getElementById("newsletter-form-error");
    const success = document.getElementById("newsletter-form-success");
    const email = document.getElementById("newsletter-email");
    if (!modal) return;
    if (error) {
      error.classList.add("hidden");
      error.textContent = "";
    }
    if (success) success.classList.add("hidden");
    modal.classList.remove("hidden");
    if (email) {
      email.focus();
    }
  }

  function closeNewsletter() {
    const modal = document.getElementById("newsletter-modal");
    if (modal) modal.classList.add("hidden");
  }

  async function submitNewsletter(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const emailInput = form.querySelector('input[type="email"]');
    const error = form.querySelector("[data-newsletter-error]") || document.getElementById("newsletter-form-error");
    const success = form.querySelector("[data-newsletter-success]") || document.getElementById("newsletter-form-success");
    const submitBtn = form.querySelector('button[type="submit"]');
    const email = emailInput ? emailInput.value.trim() : "";
    if (!email) return;
    if (error) {
      error.classList.add("hidden");
      error.textContent = "";
    }
    if (success) success.classList.add("hidden");
    if (submitBtn) submitBtn.disabled = true;
    try {
      await fetch(MAILERLITE_SUBSCRIBE, {
        method: "POST",
        body: new FormData(form),
        mode: "no-cors"
      });
      if (success) success.classList.remove("hidden");
      form.reset();
    } catch (err) {
      if (error) {
        error.textContent = "Could not subscribe just now. Try again.";
        error.classList.remove("hidden");
      }
    }
    if (submitBtn) submitBtn.disabled = false;
  }

  function initNewsletter() {
    if (newsletterReady) return;
    newsletterReady = true;
    document.querySelectorAll("[data-open-newsletter]").forEach((btn) => {
      btn.addEventListener("click", openNewsletter);
    });
    document.querySelectorAll("[data-close-newsletter]").forEach((btn) => {
      btn.addEventListener("click", closeNewsletter);
    });
    const modal = document.getElementById("newsletter-modal");
    if (modal) {
      modal.addEventListener("click", (event) => {
        if (event.target === modal) closeNewsletter();
      });
    }
    const form = document.getElementById("newsletterForm");
    if (form) form.addEventListener("submit", submitNewsletter);
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (window.blogCitationDrawer && window.blogCitationDrawer.isOpen) return;
      closeNewsletter();
    });
  }

  function ensureDrawer() {
    if (window.blogCitationDrawer) return;
    if (window.CitationDrawer && document.getElementById("citation-drawer")) {
      window.blogCitationDrawer = new window.CitationDrawer();
    }
  }

  async function mountEmbed() {
    ensureDrawer();
    initNewsletter();
    const slug = currentSlug();
    if (slug) {
      showEmbedPane("post");
      await initPost();
      return;
    }
    showEmbedPane("index");
    await initIndex();
  }

  window.DIMAD_BLOG = {
    mount: mountEmbed,
    refreshPosts: refreshPosts,
    isEmbed: isEmbed
  };

  if (isEmbed) {
    window.addEventListener("hashchange", () => {
      const hash = String(window.location.hash || "");
      if (hash.indexOf("#nomad-guides") !== 0) return;
      if (typeof window.switchTab === "function") window.switchTab("nomad-guides");
      else mountEmbed();
    });
    return;
  }

  ensureDrawer();
  initNewsletter();

  if (document.getElementById("blogFeatured")) {
    initIndex();
  } else if (document.getElementById("blogPost") || document.getElementById("blogMissing")) {
    initPost();
  }
})();
