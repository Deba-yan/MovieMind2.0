(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------- storage (safe) ----------
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} },
  };
  let token = store.get("mm_token");
  let user = null;
  let trending = [];
  let latest = [];
  let classics = [];
  let searchCache = [];
  let watchlist = [];
  let activeTrailerItem = null;

  const allMovies = () => [...trending, ...latest, ...classics];
  const findMovie = (id) =>
    allMovies().find((m) => String(m.id) === String(id)) ||
    searchCache.find((m) => String(m.id) === String(id));

  // ---------- API ----------
  async function api(path, { method = "GET", body } = {}) {
    const res = await fetch("/api" + path, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = {};
    try { data = await res.json(); } catch {}
    if (!res.ok) { const e = new Error(data.error || "Request failed"); e.status = res.status; throw e; }
    return data;
  }

  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove("show"), 2800);
  }

  // ---------- i18n ----------
  const I18N = {
    en: {
      h1: "Unlimited movies, shows, and more",
      h2: "Starts at ₹149. Cancel at any time.",
      h3: "Ready to watch? Enter your email to create or restart your membership.",
      cta: "Get Started",
      trending: "Trending Now",
      latest: "Latest Movies (2026)",
      classics: "Classic & Old Movies",
      reasons: "More reasons to join",
      faq: "Frequently Asked Questions",
      tapHint: "Tap any movie to watch trailer",
      searchBtn: "Search",
      clearBtn: "Clear",
    },
    hi: {
      h1: "अनलिमिटेड फ़िल्में, शो और बहुत कुछ",
      h2: "₹149 से शुरू। कभी भी रद्द करें।",
      h3: "देखने के लिए तैयार हैं? अपनी सदस्यता बनाने या फिर से शुरू करने के लिए अपना ईमेल दर्ज करें।",
      cta: "शुरू करें",
      trending: "अभी ट्रेंडिंग",
      latest: "नवीनतम फ़िल्में (2026)",
      classics: "क्लासिक और पुरानी फ़िल्में",
      reasons: "जुड़ने के और कारण",
      faq: "अक्सर पूछे जाने वाले प्रश्न",
      tapHint: "ट्रेलर देखने के लिए फ़िल्म पर टैप करें",
      searchBtn: "खोजें",
      clearBtn: "साफ़ करें",
    },
  };
  function setLang(lang) {
    const d = I18N[lang] || I18N.en;
    $$("[data-i18n]").forEach((el) => { if (d[el.dataset.i18n]) el.textContent = d[el.dataset.i18n]; });
    $$(".lang-select").forEach((s) => (s.value = lang));
    document.documentElement.lang = lang;
    store.set("mm_lang", lang);
  }
  $$(".lang-select").forEach((s) => s.addEventListener("change", () => setLang(s.value)));
  setLang(store.get("mm_lang") || "en");

  // ---------- trailer player modal ----------
  const trailerModal = $("#trailerModal");
  const trailerFrame = $("#trailerFrame");
  const trailerWatchlistBtn = $("#trailerWatchlistBtn");

  function syncTrailerWatchlistBtn() {
    if (!user || !activeTrailerItem) {
      trailerWatchlistBtn.hidden = true;
      return;
    }
    const onList = watchlist.includes(String(activeTrailerItem.id));
    trailerWatchlistBtn.hidden = false;
    trailerWatchlistBtn.textContent = onList ? "✓ In My List" : "+ My List";
    trailerWatchlistBtn.classList.toggle("on", onList);
  }

  function openTrailer(movie) {
    if (!movie || !movie.trailerId) return;
    activeTrailerItem = movie;
    $("#trailerTitle").textContent = movie.title;
    $("#trailerMeta").textContent = `${movie.title} · ${movie.genre} · ${movie.year}`;
    $("#trailerDesc").textContent = movie.description || "";
    $("#trailerExternal").href = movie.trailerUrl || `https://www.youtube.com/watch?v=${movie.trailerId}`;
    trailerFrame.src = `https://www.youtube.com/embed/${encodeURIComponent(movie.trailerId)}?autoplay=1&rel=0`;
    syncTrailerWatchlistBtn();
    trailerModal.hidden = false;
    toast(`▶ Now playing trailer: ${movie.title} (${movie.year})`);
  }

  function closeTrailer() {
    if (trailerModal.hidden) return;
    trailerModal.hidden = true;
    trailerFrame.src = "";
    activeTrailerItem = null;
  }

  $("#trailerClose").addEventListener("click", closeTrailer);
  trailerModal.addEventListener("click", (e) => { if (e.target === trailerModal) closeTrailer(); });

  trailerWatchlistBtn.addEventListener("click", async () => {
    if (!activeTrailerItem) return;
    await toggleWatchlist(activeTrailerItem.id);
    syncTrailerWatchlistBtn();
  });

  // ---------- landing content from the backend ----------
  function renderWideCard(m) {
    return `
      <div class="latest-card" data-id="${esc(m.id)}" role="button" tabindex="0" aria-label="Watch trailer for ${esc(m.title)}" title="${esc(m.title)} — Watch Trailer">
        <img src="${esc(m.image)}" alt="${esc(m.title)}">
        <span class="latest-badge">${esc(m.releaseTag || m.year)}</span>
        <span class="play-pill">&#9654; Trailer</span>
        <div class="latest-meta">
          <b>${esc(m.title)}</b>
          <span>${esc(m.genre)} · ${m.year}</span>
        </div>
      </div>`;
  }

  async function loadContent() {
    try {
      const [tr, lt, cl, feats, faq] = await Promise.all([
        api("/trending"),
        api("/latest"),
        api("/classics"),
        api("/features"),
        api("/faq"),
      ]);
      trending = tr;
      latest = lt;
      classics = cl;

      $("#slider").innerHTML = tr.map((m) => `
        <div class="card" data-id="${esc(m.id)}" role="button" tabindex="0" aria-label="Watch trailer for ${esc(m.title)}" title="${esc(m.title)} — Watch Trailer">
          <img src="${esc(m.image)}" alt="${esc(m.title)}">
          <span class="play-pill">&#9654; Trailer</span>
          <div class="number">${m.rank}</div>
        </div>`).join("");

      $("#latestSlider").innerHTML = lt.map(renderWideCard).join("");
      $("#classicsSlider").innerHTML = cl.map(renderWideCard).join("");

      $("#features").innerHTML = feats.map((f) => `
        <div class="card2">
          <h3>${esc(f.title)}</h3>
          <p>${esc(f.text)}</p>
          <img class="smallimage" src="${esc(f.icon)}" alt="" height="45" width="45">
        </div>`).join("");

      $("#faqList").innerHTML = faq.map((f, i) => `
        <div class="questionbox">
          <button class="q" aria-expanded="false" aria-controls="ans${i}">${esc(f.q)}<img src="assets/plus.svg" alt=""></button>
          <div class="a" id="ans${i}" role="region">${esc(f.a)}</div>
        </div>`).join("");
    } catch (e) {
      toast("Could not load content. Is the server running?");
    }
  }

  function bindTrailerClicks(containerSelector, itemSelector) {
    const el = $(containerSelector);
    if (!el) return;
    el.addEventListener("click", (e) => {
      if (e.target.closest(".fav")) return;
      const card = e.target.closest(itemSelector);
      if (!card) return;
      const movie = findMovie(card.dataset.id);
      if (movie) openTrailer(movie);
    });
    el.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      if (e.target.closest(".fav")) return;
      const card = e.target.closest(itemSelector);
      if (!card) return;
      e.preventDefault();
      const movie = findMovie(card.dataset.id);
      if (movie) openTrailer(movie);
    });
  }

  bindTrailerClicks("#slider", ".card");
  bindTrailerClicks("#latestSlider", ".latest-card");
  bindTrailerClicks("#classicsSlider", ".latest-card");
  bindTrailerClicks("#landingSearchGrid", ".tile");

  // ---------- movie & trailer search ----------
  function renderSearchItem(m, withFav) {
    const id = String(m.id);
    const wide = id.startsWith("latest-") || id.startsWith("classic-");
    const onList = withFav && watchlist.includes(id);
    return `
      <div class="tile ${wide ? "wide" : ""}" data-id="${esc(id)}" role="button" tabindex="0" aria-label="Watch trailer for ${esc(m.title)}">
        <img src="${esc(m.image)}" alt="${esc(m.title)}">
        <span class="play-pill">&#9654; Trailer</span>
        ${m.matchKind === "related" ? '<span class="match-badge">Related</span>' : ""}
        ${withFav ? `<button class="fav ${onList ? "on" : ""}" data-id="${esc(id)}" aria-label="${onList ? "Remove from" : "Add to"} My List" title="${onList ? "Remove from" : "Add to"} My List">${onList ? "✓" : "+"}</button>` : ""}
        <div class="meta"><b>${esc(m.title)}</b>${esc(m.genre)} · ${m.year}</div>
      </div>`;
  }

  function setupSearch({ form, input, clearBtn, box, heading, grid, withFav }) {
    let timer = null;
    let lastQuery = "";

    async function runSearch(query) {
      const q = query.trim();
      clearBtn.hidden = !q;
      if (!q) {
        box.hidden = true;
        grid.innerHTML = "";
        lastQuery = "";
        return;
      }
      lastQuery = q;
      let results = [];
      try {
        results = await api("/search?q=" + encodeURIComponent(q));
      } catch {
        const ql = q.toLowerCase();
        results = allMovies().filter(
          (m) =>
            m.title.toLowerCase().includes(ql) ||
            m.genre.toLowerCase().includes(ql) ||
            String(m.year).includes(ql)
        );
      }
      if (input.value.trim() !== lastQuery) return;
      searchCache = results;
      heading.textContent = `Search & Related Trailers (${results.length}) for "${q}"`;
      if (results.length) {
        grid.innerHTML = results.map((m) => renderSearchItem(m, withFav)).join("");
      } else {
        const ytSearch = `https://www.youtube.com/results?search_query=${encodeURIComponent(q + " official trailer")}`;
        grid.innerHTML = `
          <div class="search-empty">
            <span>No titles matched "${esc(q)}" in the catalogue.</span>
            <a class="btn red" href="${ytSearch}" target="_blank" rel="noopener noreferrer">Search "${esc(q)}" Trailer on YouTube &#8599;</a>
          </div>`;
      }
      box.hidden = false;
    }

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      clearTimeout(timer);
      runSearch(input.value);
    });
    input.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(() => runSearch(input.value), 160);
    });
    clearBtn.addEventListener("click", () => {
      input.value = "";
      runSearch("");
      input.focus();
    });

    return () => {
      if (input.value.trim()) runSearch(input.value);
    };
  }

  setupSearch({
    form: $("#landingSearchForm"),
    input: $("#landingSearchInput"),
    clearBtn: $("#landingSearchClear"),
    box: $("#landingSearchResults"),
    heading: $("#landingSearchHeading"),
    grid: $("#landingSearchGrid"),
    withFav: false,
  });

  const refreshAppSearch = setupSearch({
    form: $("#appSearchForm"),
    input: $("#appSearchInput"),
    clearBtn: $("#appSearchClear"),
    box: $("#appSearchResults"),
    heading: $("#appSearchHeading"),
    grid: $("#appSearchGrid"),
    withFav: true,
  });

  // FAQ accordion (one open at a time)
  $("#faqList").addEventListener("click", (e) => {
    const btn = e.target.closest(".q");
    if (!btn) return;
    const box = btn.parentElement;
    const willOpen = !box.classList.contains("open");
    $$("#faqList .questionbox").forEach((b) => { b.classList.remove("open"); $(".q", b).setAttribute("aria-expanded", "false"); });
    if (willOpen) { box.classList.add("open"); btn.setAttribute("aria-expanded", "true"); }
  });

  // ---------- auth modal ----------
  let mode = "login"; // or "register"
  const modal = $("#authModal");
  function setMode(m, email) {
    mode = m;
    const login = m === "login";
    $("#authTitle").textContent = login ? "Sign In" : "Create your account";
    $("#authSubmit").textContent = login ? "Sign In" : "Sign Up";
    $("#authSwitchText").textContent = login ? "New to MovieMind2.0?" : "Already have an account?";
    $("#authSwitch").textContent = login ? "Sign up now" : "Sign in";
    $("#authPassword").autocomplete = login ? "current-password" : "new-password";
    $("#authPassword").placeholder = login ? "Password" : "Password (min. 6 characters)";
    $("#authError").textContent = "";
    if (email !== undefined) $("#authEmail").value = email;
  }
  function openModal(m, email) {
    setMode(m, email);
    $("#authPassword").value = "";
    modal.hidden = false;
    ($("#authEmail").value ? $("#authPassword") : $("#authEmail")).focus();
  }
  const closeModal = () => (modal.hidden = true);
  $("#signInBtn").addEventListener("click", () => openModal("login", ""));
  $("#authClose").addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeTrailer();
      closeModal();
    }
  });
  $("#authSwitch").addEventListener("click", (e) => { e.preventDefault(); setMode(mode === "login" ? "register" : "login"); });

  $("#authForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#authSubmit");
    const err = $("#authError");
    err.textContent = "";
    btn.disabled = true;
    try {
      const data = await api(mode === "login" ? "/auth/login" : "/auth/register", {
        method: "POST",
        body: { email: $("#authEmail").value, password: $("#authPassword").value },
      });
      token = data.token;
      store.set("mm_token", token);
      closeModal();
      await showApp(data.user);
      toast(mode === "login" ? "Welcome back!" : "Account created. Welcome to MovieMind2.0!");
    } catch (ex) {
      err.textContent = ex.message;
    } finally {
      btn.disabled = false;
    }
  });

  // ---------- "Get Started" forms ----------
  $$(".email-form").forEach((form) => {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const err = form.nextElementSibling;
      const input = $("input", form);
      err.textContent = "";
      const btn = $("button", form);
      btn.disabled = true;
      try {
        const { email, exists } = await api("/auth/check-email", { method: "POST", body: { email: input.value } });
        openModal(exists ? "login" : "register", email);
      } catch (ex) {
        err.textContent = ex.message;
      } finally {
        btn.disabled = false;
      }
    });
  });

  // ---------- signed-in app ----------
  function tile(m, onList, wide = false) {
    const id = String(m.id);
    return `
      <div class="tile ${wide ? "wide" : ""}" data-id="${esc(id)}" role="button" tabindex="0" aria-label="Watch trailer for ${esc(m.title)}">
        <img src="${esc(m.image)}" alt="${esc(m.title)}">
        <span class="play-pill">&#9654; Trailer</span>
        <button class="fav ${onList ? "on" : ""}" data-id="${esc(id)}" aria-label="${onList ? "Remove from" : "Add to"} My List" title="${onList ? "Remove from" : "Add to"} My List">${onList ? "✓" : "+"}</button>
        <div class="meta"><b>${esc(m.title)}</b>${esc(m.genre)} · ${m.year}</div>
      </div>`;
  }

  function renderApp() {
    $("#appLatestGrid").innerHTML = latest.map((m) => tile(m, watchlist.includes(String(m.id)), true)).join("");
    $("#appGrid").innerHTML = trending.map((m) => tile(m, watchlist.includes(String(m.id)))).join("");
    $("#appClassicsGrid").innerHTML = classics.map((m) => tile(m, watchlist.includes(String(m.id)), true)).join("");
    const mine = allMovies().filter((m) => watchlist.includes(String(m.id)));
    $("#myList").innerHTML = mine.length
      ? mine.map((m) => tile(m, true, String(m.id).startsWith("latest-") || String(m.id).startsWith("classic-"))).join("")
      : '<p class="empty">Nothing here yet. Tap + on a title to add it.</p>';
    refreshAppSearch();
  }

  async function toggleWatchlist(id) {
    try {
      const r = await api("/watchlist/" + encodeURIComponent(id), { method: "POST" });
      watchlist = (r.watchlist || []).map(String);
      renderApp();
      toast(r.inList ? "Added to My List" : "Removed from My List");
    } catch (ex) {
      toast(ex.message);
    }
  }

  async function showApp(u) {
    user = u;
    if (!trending.length) trending = await api("/trending");
    if (!latest.length) latest = await api("/latest");
    if (!classics.length) classics = await api("/classics");
    watchlist = (await api("/watchlist")).map((m) => String(m.id));
    $("#whoami").textContent = u.email;
    $("#welcome").textContent = "Welcome, " + u.email.split("@")[0];
    renderApp();
    $("#app").hidden = false;
    document.body.style.overflow = "hidden";
  }

  function signOut() {
    token = null; user = null;
    store.del("mm_token");
    $("#app").hidden = true;
    document.body.style.overflow = "";
    toast("Signed out");
  }
  $("#signOutBtn").addEventListener("click", signOut);

  $("#app").addEventListener("click", async (e) => {
    const b = e.target.closest(".fav");
    if (b) {
      e.stopPropagation();
      await toggleWatchlist(b.dataset.id);
      return;
    }
    const card = e.target.closest(".tile");
    if (card) {
      const movie = findMovie(card.dataset.id);
      if (movie) openTrailer(movie);
    }
  });

  $("#app").addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    if (e.target.closest(".fav")) return;
    const card = e.target.closest(".tile");
    if (!card) return;
    e.preventDefault();
    const movie = findMovie(card.dataset.id);
    if (movie) openTrailer(movie);
  });

  // ---------- boot ----------
  loadContent();
  if (token) {
    api("/auth/me").then((r) => showApp(r.user)).catch(() => { token = null; store.del("mm_token"); });
  }
})();
