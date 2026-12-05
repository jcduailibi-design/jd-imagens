const STORAGE_KEY = "jd_imagens_api_keys";

const PT_EN_DICT = {
  "lobo": "wolf",
  "lobos": "wolves",
  "cachorro": "dog",
  "cachorros": "dogs",
  "cao": "dog",
  "cão": "dog",
  "gato": "cat",
  "gatos": "cats",
  "aranha": "spider",
  "carneiro": "ram",
  "ovelha": "sheep",
  "cavalo": "horse",
  "passaro": "bird",
  "pássaro": "bird",
  "floresta": "forest",
  "praia": "beach",
  "montanha": "mountain",
  "cidade": "city",
  "escritorio": "office",
  "escritório": "office",
  "oficina": "mechanic workshop",
  "carro": "car",
  "tecnologia": "technology",
  "natureza": "nature",
  "lua": "moon",
  "noite": "night",
  "casa": "house"
};

let state = {
  query: "",
  translatedQuery: "",
  orientation: "",
  page: 1,
  isLoading: false
};

const searchForm = document.getElementById("search-form");
const searchInput = document.getElementById("search-input");
const filterOrientation = document.getElementById("filter-orientation");
const autoTranslate = document.getElementById("auto-translate");
const statusBar = document.getElementById("status-bar");
const gallery = document.getElementById("gallery");
const loadMoreWrap = document.getElementById("load-more-wrap");
const btnLoadMore = document.getElementById("btn-load-more");

const configModal = document.getElementById("config-modal");
const btnConfig = document.getElementById("btn-config");
const closeModal = document.getElementById("close-modal");
const btnSaveKeys = document.getElementById("btn-save-keys");
const btnClearKeys = document.getElementById("btn-clear-keys");
const apiCountSpan = document.getElementById("api-count");

const previewModal = document.getElementById("preview-modal");
const closePreview = document.getElementById("close-preview");
const previewMeta = document.getElementById("preview-meta");
const previewTitle = document.getElementById("preview-title");
const previewImg = document.getElementById("preview-img");
const previewSourceLink = document.getElementById("preview-source-link");
const previewDownloadBtn = document.getElementById("preview-download-btn");

function getKeys() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}

function updateApiBadge() {
  if (!apiCountSpan) return;
  const keys = getKeys();
  let count = 1;
  if (keys.pexels) count++;
  if (keys.pixabay) count++;
  if (keys.unsplash) count++;
  apiCountSpan.textContent = `${count} ${count === 1 ? "fonte ativa" : "fontes ativas"}`;
}

function buildSafeFilename(item) {
  return `${item.source.toLowerCase()}-${(item.title || "imagem")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 35) || "foto"}.jpg`;
}

function openPreviewModal(item) {
  const resText = item.width && item.height ? ` • ${item.width} × ${item.height} px` : "";
  previewMeta.textContent = `${item.source.toUpperCase()}${resText}`;
  previewTitle.textContent = item.title || "Imagem sem título";
  previewImg.src = item.thumb;
  previewImg.alt = item.title || "";
  previewSourceLink.href = item.pageUrl;

  const safeName = buildSafeFilename(item);
  previewDownloadBtn.textContent = "Baixar HD";
  previewDownloadBtn.disabled = false;
  previewDownloadBtn.onclick = () => downloadImage(item.fullUrl, safeName, previewDownloadBtn);

  previewModal.classList.remove("hidden");
}

async function translateToEnglish(text) {
  const clean = text.trim().toLowerCase();
  if (PT_EN_DICT[clean]) {
    return PT_EN_DICT[clean];
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=pt|en`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    const data = await res.json();
    const translated = data?.responseData?.translatedText?.trim();

    if (
      translated &&
      !translated.toUpperCase().includes("MYMEMORY") &&
      !translated.toUpperCase().includes("QUERY LENGTH")
    ) {
      return translated.replace(/[.!?]+$/g, "").trim();
    }
  } catch (e) {
    console.warn("Tradução ignorada/timeout, usando termo original:", e);
  }

  return text.trim();
}

async function fetchWikimedia(query, page) {
  const limit = 15;
  const offset = (page - 1) * limit;
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrnamespace=6&gsrlimit=${limit}&gsroffset=${offset}&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=600&format=json&origin=*`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Wikimedia HTTP ${res.status}`);
  const data = await res.json();
  const pages = data?.query?.pages;
  if (!pages) return [];

  return Object.values(pages)
    .map((p) => {
      const info = p.imageinfo?.[0];
      const mime = info?.mime || "";
      if (!info || !mime.startsWith("image/")) return null;

      const preview = info.thumburl || info.url;
      if (!preview) return null;

      return {
        id: `wiki-${p.pageid}`,
        source: "Wikimedia",
        title: p.title.replace(/^File:/i, "").replace(/\.[^/.]+$/, "").replace(/_/g, " "),
        thumb: preview,
        fullUrl: info.url,
        pageUrl: info.descriptionurl,
        width: info.width,
        height: info.height
      };
    })
    .filter(Boolean);
}

async function fetchPexels(query, page, orientation, apiKey) {
  if (!apiKey) return [];
  let url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=15&page=${page}`;
  if (orientation) url += `&orientation=${orientation}`;

  const res = await fetch(url, {
    headers: { Authorization: apiKey }
  });
  if (!res.ok) throw new Error(`Pexels HTTP ${res.status}`);
  const data = await res.json();

  return (data.photos || []).map((photo) => ({
    id: `pexels-${photo.id}`,
    source: "Pexels",
    title: photo.alt || `Foto por ${photo.photographer}`,
    thumb: photo.src.large,
    fullUrl: photo.src.original,
    pageUrl: photo.url,
    width: photo.width,
    height: photo.height
  }));
}

async function fetchPixabay(query, page, orientation, apiKey) {
  if (!apiKey) return [];
  const oriMap = { landscape: "horizontal", portrait: "vertical" };
  let url = `https://pixabay.com/api/?key=${apiKey}&q=${encodeURIComponent(query)}&image_type=photo&per_page=15&page=${page}&safesearch=true`;
  if (oriMap[orientation]) url += `&orientation=${oriMap[orientation]}`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Pixabay HTTP ${res.status}`);
  const data = await res.json();

  return (data.hits || []).map((hit) => ({
    id: `pixabay-${hit.id}`,
    source: "Pixabay",
    title: hit.tags || "Imagem Pixabay",
    thumb: hit.webformatURL,
    fullUrl: hit.largeImageURL,
    pageUrl: hit.pageURL,
    width: hit.imageWidth,
    height: hit.imageHeight
  }));
}

async function fetchUnsplash(query, page, orientation, apiKey) {
  if (!apiKey) return [];
  const oriMap = { landscape: "landscape", portrait: "portrait", square: "squarish" };
  let url = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=15&page=${page}`;
  if (oriMap[orientation]) url += `&orientation=${oriMap[orientation]}`;

  const res = await fetch(url, {
    headers: { Authorization: `Client-ID ${apiKey}` }
  });
  if (!res.ok) throw new Error(`Unsplash HTTP ${res.status}`);
  const data = await res.json();

  return (data.results || []).map((item) => ({
    id: `unsplash-${item.id}`,
    source: "Unsplash",
    title: item.alt_description || item.description || `Foto por ${item.user.name}`,
    thumb: item.urls.regular,
    fullUrl: item.urls.full,
    pageUrl: item.links.html,
    width: item.width,
    height: item.height
  }));
}

async function downloadImage(url, filename, btn) {
  const originalText = btn.textContent;
  btn.textContent = "Baixando...";
  btn.disabled = true;

  try {
    const response = await fetch(url);
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
  } catch (err) {
    window.open(url, "_blank", "noopener");
  } finally {
    btn.textContent = originalText;
    btn.disabled = false;
  }
}

function renderCards(items, append = false) {
  if (!append) gallery.innerHTML = "";

  items.forEach((item) => {
    const card = document.createElement("article");
    card.className = "card";
    const safeName = buildSafeFilename(item);

    card.innerHTML = `
      <div class="card-img-wrap" title="Clique para ampliar">
        <img src="${item.thumb}" alt="${item.title}" loading="lazy" />
        <span class="badge-source">${item.source}</span>
        ${item.width && item.height ? `<span class="badge-res">${item.width} × ${item.height}</span>` : ""}
      </div>
      <div class="card-body">
        <div class="card-title" title="${item.title}">${item.title}</div>
        <div class="card-actions">
          <button type="button" class="btn-download">Baixar HD</button>
          <a href="${item.pageUrl}" target="_blank" rel="noopener" class="btn-view">Fonte</a>
        </div>
      </div>
    `;

    card.querySelector(".card-img-wrap").addEventListener("click", () => openPreviewModal(item));
    card.querySelector(".card-title").addEventListener("click", () => openPreviewModal(item));

    const dlBtn = card.querySelector(".btn-download");
    dlBtn.addEventListener("click", () => downloadImage(item.fullUrl, safeName, dlBtn));

    gallery.appendChild(card);
  });
}

async function executeSearch(append = false) {
  if (state.isLoading) return;
  state.isLoading = true;

  try {
    if (!append) {
      state.page = 1;
      gallery.innerHTML = "";
      loadMoreWrap.classList.add("hidden");
      statusBar.textContent = "Buscando imagens em alta resolução...";

      if (autoTranslate && autoTranslate.checked) {
        state.translatedQuery = await translateToEnglish(state.query);
      } else {
        state.translatedQuery = state.query;
      }
    }

    const keys = getKeys();
    const q = state.translatedQuery;

    const results = await Promise.allSettled([
      fetchPexels(q, state.page, state.orientation, keys.pexels),
      fetchPixabay(q, state.page, state.orientation, keys.pixabay),
      fetchUnsplash(q, state.page, state.orientation, keys.unsplash),
      fetchWikimedia(q, state.page)
    ]);

    const errors = results
      .filter((r) => r.status === "rejected")
      .map((r) => r.reason?.message || "Erro na fonte");

    const pools = results
      .filter((r) => r.status === "fulfilled" && Array.isArray(r.value) && r.value.length > 0)
      .map((r) => r.value);

    const merged = [];
    const maxLen = Math.max(0, ...pools.map((p) => p.length));
    for (let i = 0; i < maxLen; i++) {
      for (const pool of pools) {
        if (pool[i]) merged.push(pool[i]);
      }
    }

    renderCards(merged, append);

    const infoTraducao =
      state.translatedQuery.toLowerCase() !== state.query.toLowerCase()
        ? ` • Traduzido: "${state.query}" → "${state.translatedQuery}"`
        : ` • Termo: "${state.translatedQuery}"`;

    if (gallery.children.length === 0) {
      const extraErr = errors.length ? ` (${errors.join(" | ")})` : "";
      statusBar.textContent = `Nenhuma imagem encontrada para "${state.query}".${infoTraducao}${extraErr}`;
      loadMoreWrap.classList.add("hidden");
    } else {
      statusBar.textContent = `Exibindo ${gallery.children.length} imagens livres de direitos${infoTraducao}.`;
      loadMoreWrap.classList.remove("hidden");
    }
  } catch (err) {
    console.error("Erro na busca:", err);
    statusBar.textContent = `Erro ao executar a busca: ${err.message || err}`;
  } finally {
    state.isLoading = false;
  }
}

if (searchForm) {
  searchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = searchInput.value.trim();
    if (!val) return;
    state.query = val;
    state.orientation = filterOrientation.value;
    executeSearch(false);
  });
}

if (btnLoadMore) {
  btnLoadMore.addEventListener("click", () => {
    state.page++;
    executeSearch(true);
  });
}

if (closePreview) {
  closePreview.addEventListener("click", () => previewModal.classList.add("hidden"));
}

if (previewModal) {
  previewModal.addEventListener("click", (e) => {
    if (e.target === previewModal) previewModal.classList.add("hidden");
  });
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    previewModal?.classList.add("hidden");
    configModal?.classList.add("hidden");
  }
});

if (btnConfig) {
  btnConfig.addEventListener("click", () => {
    const keys = getKeys();
    document.getElementById("key-pexels").value = keys.pexels || "";
    document.getElementById("key-pixabay").value = keys.pixabay || "";
    document.getElementById("key-unsplash").value = keys.unsplash || "";
    configModal.classList.remove("hidden");
  });
}

if (closeModal) {
  closeModal.addEventListener("click", () => configModal.classList.add("hidden"));
}

if (btnSaveKeys) {
  btnSaveKeys.addEventListener("click", () => {
    const keys = {
      pexels: document.getElementById("key-pexels").value.trim(),
      pixabay: document.getElementById("key-pixabay").value.trim(),
      unsplash: document.getElementById("key-unsplash").value.trim()
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
    updateApiBadge();
    configModal.classList.add("hidden");
    if (state.query) executeSearch(false);
  });
}

if (btnClearKeys) {
  btnClearKeys.addEventListener("click", () => {
    localStorage.removeItem(STORAGE_KEY);
    document.getElementById("key-pexels").value = "";
    document.getElementById("key-pixabay").value = "";
    document.getElementById("key-unsplash").value = "";
    updateApiBadge();
  });
}

updateApiBadge();
