// ── js/org-switcher.js ─────────────────────────────────────────
// Lee datos desde archivos JSON locales definidos en orgs.js.
// ───────────────────────────────────────────────────────────────

let _orgLoading = false;

// ── Caché de datasets en memoria — cada org se fetcha una sola vez
const _orgCache = {};

function cacheOrgDataset(orgId, data) {
  _orgCache[orgId] = data;
}

function getCachedDataset(orgId) {
  return _orgCache[orgId] || null;
}

// ── Fetch desde archivo JSON local ─────────────────────────────
async function fetchOrgData(org) {
  const res = await fetch(org.dataFile);
  if (!res.ok) throw new Error(`No se pudo leer ${org.dataFile} (HTTP ${res.status})`);
  return await res.json();
}

// ── Aplicar acento visual de la org activa ─────────────────────
function applyOrgAccent(org) {
  document.documentElement.style.setProperty('--accent', org.color);

  document.querySelectorAll('.org-item').forEach(el => {
    el.classList.toggle('active', el.dataset.orgId === org.id);
  });

  const eyebrow = document.getElementById('dash-eyebrow');
  const title   = document.getElementById('dash-title');
  if (eyebrow) eyebrow.textContent = org.sublabel;
  if (title)   title.textContent   = `Dashboard Financiero · ${org.label}`;
}

// ── Cambiar de org ─────────────────────────────────────────────
async function switchOrg(orgId) {
  if (_orgLoading || orgId === activeOrgId) return;
  _orgLoading = true;

  // Cerrar drawer de servicios si estaba abierto
  const detalle = document.getElementById('detalle-servicios');
  if (detalle && !detalle.classList.contains('hidden')) {
    detalle.classList.add('hidden');
    document.body.classList.remove('drawer-open');
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });

  // ── Caso especial: overview global/forecast ──────────────────────────
  if (orgId === 'overview') {
    activeOrgId = 'overview';
    setAllOrgItemsActive('overview');
    showOverviewPanel();
    _orgLoading = false;
    return;
  }
  if (orgId === 'forecast') {
    activeOrgId = 'forecast';
    setAllOrgItemsActive('forecast');
    showForecastPanel();
    if (typeof renderForecast === 'function') {
        renderForecast();
    }
    _orgLoading = false;
    return;
}

  const org = ORGS.find(o => o.id === orgId);
  if (!org) { _orgLoading = false; return; }

  setOrgLoadingState(true, orgId);

  try {
    activeOrgId = orgId;
    applyOrgAccent(org);
    showMainPanel();

    // Usar caché si ya se fetcheó esta org
    const cached = getCachedDataset(orgId);
    if (cached) {
      dataset = cached;
    } else {
      dataset = await fetchOrgData(org);
      cacheOrgDataset(orgId, dataset);
    }

    if (typeof reRender === 'function') reRender();

  } catch (err) {
    console.error('switchOrg error:', err);
    showOrgError(org.label, org.dataFile || org.endpoint || orgId);
  } finally {
    _orgLoading = false;
    setOrgLoadingState(false, orgId);
  }
}

// ── Loading dot ────────────────────────────────────────────────
function setOrgLoadingState(loading, orgId) {
  const item = document.querySelector(`.org-item[data-org-id="${orgId}"]`);
  if (!item) return;
  item.querySelector('.org-dot')?.classList.toggle('pulsing', loading);
}

// ── Toast de error ─────────────────────────────────────────────
function showOrgError(label, file) {
  let toast = document.getElementById('org-error-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'org-error-toast';
    toast.style.cssText = `
      position:fixed; bottom:24px; left:50%; transform:translateX(-50%);
      background:#2a1a1a; border:1px solid #5c2020; color:#e87171;
      font-family:var(--font-mono); font-size:11px; padding:10px 20px;
      border-radius:6px; z-index:9999; letter-spacing:0.04em;
      box-shadow: 0 4px 20px rgba(0,0,0,0.4);
    `;
    document.body.appendChild(toast);
  }
  toast.textContent = `Error: no se pudo leer ${file}. ¿Existe el archivo?`;
  toast.style.display = 'block';
  setTimeout(() => { toast.style.display = 'none'; }, 5000);
}

// ── Toggle entre panel principal, overview y forecast ────────────────────
function showMainPanel() {
  document.getElementById('overview-area')?.classList.add('hidden');
  document.querySelector('.content-area')?.classList.remove('hidden');
  document.querySelector('.top-bar')?.classList.remove('hidden');
  document.getElementById('forecast-view')?.classList.add('hidden');
  document.getElementById('granularity-toggle')?.classList.remove('hidden');
  document.getElementById('btn-csv-cuentas')?.classList.remove('hidden');
  document.getElementById('currency-toggle')?.classList.remove('hidden');  // mostrar toggle de moneda
  // Esconder overlay por si quedó visible de una carga anterior
  const overlay = document.getElementById('loading-overlay');
  if (overlay) overlay.style.display = 'none';
}

function showOverviewPanel() {

  const overlay = document.getElementById('loading-overlay');
  if (overlay) overlay.style.display = 'none';

  document.querySelector('.content-area')?.classList.add('hidden');

  document.querySelector('.top-bar')?.classList.remove('hidden');

  document.getElementById('overview-area')?.classList.remove('hidden');

  document.getElementById('granularity-toggle')?.classList.add('hidden');

  document.getElementById('btn-csv-cuentas')?.classList.add('hidden');

  document.getElementById('forecast-view')?.classList.add('hidden');

  // MOSTRAR TOGGLE DE MONEDA
  document.getElementById('currency-toggle')?.classList.remove('hidden');

  // ── TITULOS OVERVIEW ─────────────────────
  const eyebrow = document.getElementById('dash-eyebrow');
  const title   = document.getElementById('dash-title');

  if (eyebrow) {
    eyebrow.textContent =
      'AWS Organizations · Consolidado';
  }

  if (title) {
    title.textContent =
      'Dashboard Financiero Global';
  }

  if (typeof renderOverview === 'function') {
    renderOverview();
  }
}
function showForecastPanel() {
    // ocultar otras vistas
    document.querySelector('.content-area')?.classList.add('hidden');
    document.getElementById('overview-area')?.classList.add('hidden');
    // mostrar forecast
    document.getElementById('forecast-view')?.classList.remove('hidden');
    // topbar
    document.querySelector('.top-bar')?.classList.remove('hidden');
    // ocultar controles no compatibles
    document.getElementById('granularity-toggle')?.classList.add('hidden');
    document.getElementById('btn-csv-cuentas')?.classList.add('hidden');
    document.getElementById('currency-toggle')?.classList.add('hidden');  // ocultar toggle de moneda
    // títulos
    const eyebrow = document.getElementById('dash-eyebrow');
    const title   = document.getElementById('dash-title');
    if (eyebrow) {
        eyebrow.textContent =
            'AWS Cost Forecasting';
    }
    if (title) {
        title.textContent =
            'Forecast Financiero';
    }
}
// ── Marcar item activo en ambas listas del sidebar ──────────────
function setAllOrgItemsActive(orgId) {
  document.querySelectorAll('.org-item').forEach(el => {
    el.classList.toggle('active', el.dataset.orgId === orgId);
  });
}

// ── Construir sidebar ──────────────────────────────────────────
function buildSidebar() {
  // Listener del item overview (ya existe en el HTML)
  const overviewItem = document.getElementById('overview-item');
  if (overviewItem) {
    overviewItem.addEventListener('click', () => switchOrg('overview'));
  }

  const container = document.getElementById('org-list');
  if (!container) return;
  container.innerHTML = '';

  ORGS.forEach(org => {
    const item = document.createElement('div');
    item.className = `org-item${org.id === activeOrgId ? ' active' : ''}`;
    item.dataset.orgId = org.id;
    item.innerHTML = `
      <div class="org-dot"></div>
      <div class="org-info">
        <span class="org-name">${org.label}</span>
        <span class="org-sub">${org.dataFile || org.id}</span>
      </div>
    `;
    item.addEventListener('click', () => switchOrg(org.id));
    container.appendChild(item);
  });

  applyOrgAccent(getActiveOrg());
}

document.addEventListener('DOMContentLoaded', buildSidebar);