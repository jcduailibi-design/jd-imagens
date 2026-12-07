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
const previewLicense = document.getElementById("preview-license");
const previewAuthor = document.getElementById("preview-author");
const previewCopyBtn = document.getElementById("preview-copy-btn");

/* ---------- Utilitários ---------- */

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

// Só aceita http(s) em links vindos de APIs externas
function safeUrl(url) {
  if (!url || typeof url !== "string") return "#";
  const fixed = url.startsWith("http://") ? "https://" + url.slice(7) : url;
  return /^https:\/\//i.test(fixed) ? fixed : "#";
}

function stripHtml(html) {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(String(html), "text/html");
  return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
}

function guessExtension(url, mime) {
  const mimeMap = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/tiff": "tif" };
  if (mime && mimeMap[mime]) return mimeMap[mime];
  try {
    const path = new URL(url).pathname;
    const m = path.match(/\.([a-zA-Z0-9]{3,4})$/);
    if (m) return m[1].toLowerCase() === "jpeg" ? "jpg" : m[1].toLowerCase();
  } catch {
    /* ignora */
  }
  return "jpg";
}

function buildSafeFilename(item, ext = "jpg") {
  const slug =
    (item.title || "imagem")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 35) || "foto";
  return `${item.source.toLowerCase()}-${slug}.${ext}`;
}

function matchesOrientation(width, height, orientation) {
  if (!orientation || !width || !height) return true;
  const ratio = width / height;
  if (orientation === "landscape") return ratio > 1.15;
  if (orientation === "portrait") return ratio < 0.87;
  if (orientation === "square") return ratio >= 0.87 && ratio <= 1.15;
  return true;
}

function requiresAttribution(item) {
  const lic = (item.license || "").toUpperCase();
  return lic.includes("BY") || lic.includes("ATTRIBUTION");
}

function buildAttribution(item) {
  const parts = [`"${item.title || "Imagem"}"`];
  if (item.author) parts.push(`por ${item.author}`);
  if (item.license) parts.push(`licença ${item.license}${item.licenseUrl && item.licenseUrl !== "#" ? ` (${item.licenseUrl})` : ""}`);
  parts.push(`Fonte: ${item.source} - ${item.pageUrl}`);
  return parts.join(", ");
}

async function copyText(text, btn) {
  const original = btn.textContent;
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = "Copiado ✓";
  } catch {
    window.prompt("Copie o crédito:", text);
  }
  setTimeout(() => (btn.textContent = original), 1800);
}

/* ---------- Preview ---------- */

function openPreviewModal(item) {
  const resText = item.width && item.height ? ` • ${item.width} × ${item.height} px` : "";
  previewMeta.textContent = `${item.source.toUpperCase()}${resText}`;
  previewTitle.textContent = item.title || "Imagem sem título";
  previewImg.src = item.thumb;
  previewImg.alt = item.title || "";
  previewSourceLink.href = safeUrl(item.pageUrl);

  // Licença e autor
  previewLicense.textContent = "";
  const licText = item.license || "Licença não identificada";
  if (item.licenseUrl && item.licenseUrl !== "#") {
    const a = document.createElement("a");
    a.href = item.licenseUrl;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = licText;
    previewLicense.append("Licença: ", a);
  } else {
    previewLicense.textContent = `Licença: ${licText}`;
  }
  if (requiresAttribution(item)) {
    previewLicense.append(" • exige atribuição ao autor");
  }
  previewAuthor.textContent = item.author ? `Autor: ${item.author}` : "Autor não informado";

  previewCopyBtn.textContent = "Copiar crédito";
  previewCopyBtn.onclick = () => copyText(buildAttribution(item), previewCopyBtn);

  previewDownloadBtn.textContent = "Baixar HD";
  previewDownloadBtn.disabled = false;
  previewDownloadBtn.onclick = () => downloadImage(item, previewDownloadBtn);

  previewModal.classList.remove("hidden");
}

/* ---------- Tradução ---------- */

async function translateToEnglish(text) {
  const clean = text.trim().toLowerCase();
  if (PT_EN_DICT[clean]) {
    return PT_EN_DICT[clean];
  }

  // Tradução palavra a palavra quando todas estão no dicionário
  const words = clean.split(/\s+/);
  if (words.length > 1 && words.every((w) => PT_EN_DICT[w])) {
    return words.map((w) => PT_EN_DICT[w]).join(" ");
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

/* ---------- Fontes de imagem ---------- */

// 1. Wikimedia Commons (sem chave) — com licença/autor e filtro de restrições
async function fetchWikimedia(query, page, orientation) {
  const limit = 15;
  const offset = (page - 1) * limit;
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
    `&gsrsearch=${encodeURIComponent(query)}&gsrnamespace=6&gsrlimit=${limit}&gsroffset=${offset}` +
    `&prop=imageinfo&iiprop=url|size|mime|extmetadata` +
    `&iiextmetadatafilter=LicenseShortName|LicenseUrl|Artist|NonFree|Restrictions` +
    `&iiurlwidth=700&format=json&origin=*`;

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

      const meta = info.extmetadata || {};
      // Exclui uso não livre e imagens com restrições (marcas, pessoas identificáveis etc.)
      if (meta.NonFree?.value === "true") return null;
      if (meta.Restrictions?.value) return null;

      const license = meta.LicenseShortName?.value || "";
      if (!license) return null; // sem licença identificada = não arriscar
      if (/\b(NC|ND)\b|-NC|-ND/i.test(license)) return null;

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
        height: info.height,
        license,
        licenseUrl: safeUrl(meta.LicenseUrl?.value),
        author: stripHtml(meta.Artist?.value)
      };
    })
    .filter(Boolean);
}

function openverseLicenseLabel(item) {
  const code = (item.license || "").toLowerCase();
  if (code === "cc0") return "CC0 (Domínio Público)";
  if (code === "pdm") return "Domínio Público";
  const ver = item.license_version ? ` ${item.license_version}` : "";
  return `CC ${code.toUpperCase()}${ver}`.trim();
}

// 2. Openverse (sem chave) — só licenças que permitem uso comercial e modificação
async function fetchOpenverse(query, page, orientation) {
  let url =
    `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}` +
    `&page=${page}&page_size=15&license_type=commercial,modification`;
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
      height: item.height,
      license: openverseLicenseLabel(item),
      licenseUrl: safeUrl(item.license_url),
      author: item.creator || ""
    }));
}

// 3. NASA Image and Video Library (sem chave)
async function fetchNasa(query, page) {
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
        thumb: safeUrl(thumb),
        fullUrl: safeUrl(thumb),
        nasaId: meta.nasa_id || "",
        pageUrl: `https://images.nasa.gov/details/${encodeURIComponent(meta.nasa_id || "")}`,
        width: null,
        height: null,
        license: "Uso geral NASA (sem endosso)",
        licenseUrl: "https://www.nasa.gov/nasa-brand-center/images-and-media/",
        author: meta.photographer || meta.secondary_creator || meta.center || "NASA"
      };
    })
    .filter(Boolean);
}

// Busca o arquivo original de uma imagem da NASA
async function resolveNasaOriginal(item) {
  if (!item.nasaId) return item.fullUrl;
  try {
    const res = await fetch(`https://images-api.nasa.gov/asset/${encodeURIComponent(item.nasaId)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const hrefs = (data?.collection?.items || []).map((i) => i.href).filter(Boolean);
    const pick =
      hrefs.find((h) => /~orig\.(jpe?g|png)$/i.test(h)) ||
      hrefs.find((h) => /~large\.(jpe?g|png)$/i.test(h)) ||
      hrefs.find((h) => /\.(jpe?g|png)$/i.test(h) && !/~(thumb|small|medium)/i.test(h));
    return pick ? safeUrl(pick) : item.fullUrl;
  } catch (e) {
    console.warn("NASA: não foi possível obter o original, usando miniatura.", e);
    return item.fullUrl;
  }
}

// 4. Pexels (chave opcional)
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
    height: photo.height,
    license: "Licença Pexels",
    licenseUrl: "https://www.pexels.com/license/",
    author: photo.photographer || ""
  }));
}

// 5. Pixabay (chave opcional)
async function fetchPixabay(query, page, orientation, apiKey) {
  if (!apiKey) return [];
  const oriMap = { landscape: "horizontal", portrait: "vertical" };
  let url = `https://pixabay.com/api/?key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(query)}&image_type=photo&per_page=15&page=${page}&safesearch=true`;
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
    height: hit.imageHeight,
    license: "Licença Pixabay",
    licenseUrl: "https://pixabay.com/service/license-summary/",
    author: hit.user || ""
  }));
}

// 6. Unsplash (chave opcional)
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
    height: item.height,
    license: "Licença Unsplash",
    licenseUrl: "https://unsplash.com/license",
    author: item.user?.name || ""
  }));
}

/* ---------- Download ---------- */

async function downloadImage(item, btn) {
  const originalText = btn.textContent;
  btn.textContent = "Baixando...";
  btn.disabled = true;

  let url = item.fullUrl;

  try {
    if (item.source === "NASA") url = await resolveNasaOriginal(item);

    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();
    const ext = guessExtension(url, blob.type);
    const blobUrl = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = buildSafeFilename(item, ext);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
  } catch (err) {
    // Algumas fontes bloqueiam download direto (CORS): abre a imagem em nova aba
    window.open(url, "_blank", "noopener");
    statusBar.textContent =
      `A fonte ${item.source} não permite download direto pelo navegador. A imagem foi aberta em nova aba: use "Salvar imagem como...".`;
  } finally {
    btn.textContent = originalText;
    btn.disabled = false;
  }
}

/* ---------- Renderização (sem innerHTML com dados externos) ---------- */

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  Object.entries(props).forEach(([k, v]) => {
    if (k === "className") node.className = v;
    else if (k === "text") node.textContent = v;
    else node.setAttribute(k, v);
  });
  children.forEach((c) => c && node.appendChild(c));
  return node;
}

function renderCards(items, append = false) {
  if (!append) gallery.innerHTML = "";

  items.forEach((item) => {
    const imgWrap = el("div", { className: "card-img-wrap", title: "Clique para ampliar" }, [
      el("img", { src: safeUrl(item.thumb), alt: item.title || "", loading: "lazy" }),
      el("span", { className: "badge-source", text: item.source }),
      item.width && item.height
        ? el("span", { className: "badge-res", text: `${item.width} × ${item.height}` })
        : null
    ]);

    const titleEl = el("div", { className: "card-title", title: item.title || "", text: item.title || "Sem título" });

    const licenseLine = el("div", { className: "card-license" }, [
      el("span", { className: "license-chip", text: item.license || "Licença não identificada" }),
      item.author ? el("span", { className: "card-author", text: `por ${item.author}`, title: item.author }) : null
    ]);

    const dlBtn = el("button", { type: "button", className: "btn-download", text: "Baixar HD" });
    const srcLink = el("a", {
      href: safeUrl(item.pageUrl),
      target: "_blank",
      rel: "noopener",
      className: "btn-view",
      text: "Fonte"
    });
    const actions = el("div", { className: "card-actions" }, [dlBtn, srcLink]);

    const body = el("div", { className: "card-body" }, [titleEl, licenseLine, actions]);
    const card = el("article", { className: "card" }, [imgWrap, body]);

    imgWrap.addEventListener("click", () => openPreviewModal(item));
    titleEl.addEventListener("click", () => openPreviewModal(item));
    dlBtn.addEventListener("click", () => downloadImage(item, dlBtn));

    gallery.appendChild(card);
  });
}

/* ---------- Busca ---------- */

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
      fetchNasa(q, state.page)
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
      statusBar.textContent =
        `Exibindo ${gallery.children.length} imagens com licença de uso livre${extraFontes}${infoTraducao}. ` +
        `Confira a licença de cada imagem e dê o crédito quando exigido.`;
      loadMoreWrap.classList.remove("hidden");
    }
  } catch (err) {
    console.error("Erro na busca:", err);
    statusBar.textContent = `Erro ao executar a busca: ${err.message || err}`;
  } finally {
    state.isLoading = false;
  }
}

/* ---------- Eventos ---------- */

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
