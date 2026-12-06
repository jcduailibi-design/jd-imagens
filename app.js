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
  "oficina": "auto repair workshop",
  "mecanico": "mechanic",
  "mecânico": "mechanic",
  "carro": "car",
  "carros": "cars",
  "tecnologia": "technology",
  "natureza": "nature",
  "lua": "moon",
  "noite": "night",
  "casa": "house",
  "espaco": "space",
  "espaço": "space",
  "planeta": "planet",
  "ferramentas": "tools",
  "computador": "computer"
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
  let count = 3; // Wikimedia + Openverse + NASA sem chave
  if (keys.pexels) count++;
  if (keys.pixabay) count++;
  if (keys.unsplash) count++;
  apiCountSpan.textContent = `${count} fontes ativas`;
}

function buildSafeFilename(item) {
  return `${item.source.toLowerCase()}-${(item.title || "imagem")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 35) || "foto"}.jpg`;
}

function matchesOrientation(width, height, orientation) {
  if (!orientation || !width || !height) return true;
  const ratio = width / height;
  if (orientation === "landscape") return ratio > 1.15;
  if (orientation === "portrait") return ratio < 0.87;
  if (orientation === "square") return ratio >= 0.87 && ratio <= 1.15;
  return true;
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

// 1. Wikimedia Commons (Sem chave)
async function fetchWikimedia(query, page, orientation) {
  const limit = 15;
  const offset = (page - 1) * limit;
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrnamespace=6&gsrlimit=${limit}&gsroffset=${offset}&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=700&format=json&origin=*`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Wikimedia HTTP ${res.status}`);
  const data = await res.json();
  const pages = data?.query?.pages;
  if (!pages) return [];

  return Object.values(pages)
    .map((p) => {
      const info = p.imageinfo?.[0];
      const mime = info?.mime || "";
      if (!info || !mime.startsWith("image/") || mime === "image/svg+xml") return null;
      if (!matchesOrientation(info.width, info.height, orientation)) return null;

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

// 2. Openverse (Sem chave - Creative Commons / Domínio Público)
async function fetchOpenverse(query, page, orientation) {
  let url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page=${page}&page_size=15`;
  if (orientation === "landscape") url += "&aspect_ratio=wide";
  if (orientation === "portrait") url += "&aspect_ratio=tall";
  if (orientation === "square") url += "&aspect_ratio=square";

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Openverse HTTP ${res.status}`);
  const data = await res.json();

  return (data.results || [])
    .filter((item) => item.thumbnail || item.url)
    .map((item) => ({
      id: `openverse-${item.id}`,
      source: "Openverse",
      title: item.title || (item.creator ? `Por ${item.creator}` : "Imagem Openverse"),
      thumb: item.thumbnail || item.url,
      fullUrl: item.url || item.thumbnail,
      pageUrl: item.foreign_landing_url || item.url,
      width: item.width,
      height: item.height
    }));
}

// 3. NASA Image and Video Library (Sem chave)
async function fetchNasa(query, page, orientation) {
  const url = `https://images-api.nasa.gov/search?q=${encodeURIComponent(query)}&media_type=image&page=${page}&page_size=12`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`NASA HTTP ${res.status}`);
  const data = await res.json();
  const items = data?.collection?.items || [];

  return items
    .map((entry, idx) => {
      const meta = entry.data?.[0];
      const thumb = entry.links?.find((l) => l.render === "image")?.href || entry.links?.[0]?.href;
      if (!meta || !thumb) return null;

      return {
        id: `nasa-${meta.nasa_id || idx}-${page}`,
        source: "NASA",
        title: meta.title || "Acervo NASA",
        thumb,
        fullUrl: thumb,
        pageUrl: `https://images.nasa.gov/details/${encodeURIComponent(meta.nasa_id || "")}`,
        width: null,
        height: null
      };
    })
    .filter(Boolean);
}

// 4. Pexels (Chave opcional)
async function fetchPexels(query, page, orientation, apiKey) {
  if (!apiKey) return [];
  let url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=15&page=${page}`;
  if (orientation) url += `&orientation=${orientation}`;

  const res = await fetch(url, { headers: { Authorization: apiKey } });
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

// 5. Pixabay (Chave opcional)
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

// 6. Unsplash (Chave opcional)
async function fetchUnsplash(query, page, orientation, apiKey) {
  if (!apiKey) return [];
  const oriMap = { landscape: "landscape", portrait: "portrait", square: "squarish" };
  let url = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=15&page=${page}`;
  if (oriMap[orientation]) url += `&orientation=${oriMap[orientation]}`;

  const res = await fetch(url, { headers: { Authorization: `Client-ID ${apiKey}` } });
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
      statusBar.textContent = "Buscando imagens em alta resolução em múltiplas fontes...";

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
      fetchOpenverse(q, state.page, state.orientation),
      fetchWikimedia(q, state.page, state.orientation),
      fetchNasa(q, state.page, state.orientation)
    ]);

    const errors = results
      .filter((r) => r.status === "rejected")
      .map((r) => r.reason?.message || "Erro na fonte");

    const fulfilledLists = results
      .filter((r) => r.status === "fulfilled" && Array.isArray(r.value) && r.value.length > 0)
      .map((r) => r.value);

    const breakdown = {};
    fulfilledLists.forEach((list) => {
      list.forEach((item) => {
        breakdown[item.source] = (breakdown[item.source] || 0) + 1;
      });
    });

    const merged = [];
    const maxLen = Math.max(0, ...fulfilledLists.map((p) => p.length));
    for (let i = 0; i < maxLen; i++) {
      for (const pool of fulfilledLists) {
        if (pool[i]) merged.push(pool[i]);
      }
    }

    renderCards(merged, append);

    const infoTraducao =
      state.translatedQuery.toLowerCase() !== state.query.toLowerCase()
        ? ` • Termo: "${state.query}" → "${state.translatedQuery}"`
        : ` • Termo: "${state.translatedQuery}"`;

    const fontesResumo = Object.entries(breakdown)
      .map(([src, qtd]) => `${src}: ${qtd}`)
      .join(" • ");

    if (gallery.children.length === 0) {
      const extraErr = errors.length ? ` (${errors.join(" | ")})` : "";
      statusBar.textContent = `Nenhuma imagem encontrada para "${state.query}".${infoTraducao}${extraErr}`;
      loadMoreWrap.classList.add("hidden");
    } else {
      const extraFontes = fontesResumo ? ` [${fontesResumo}]` : "";
      statusBar.textContent = `Exibindo ${gallery.children.length} imagens livres de direitos${extraFontes}${infoTraducao}.`;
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
