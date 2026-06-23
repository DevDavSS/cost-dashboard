// ── js/app.js — SIN COGNITO ───────────────────────────────────

let dataset      = null;
let granularidad = 'monthly';

// ── Render central ─────────────────────────────────────────────
function reRender() {
  if (!dataset) return;

  const overlay = document.getElementById('loading-overlay');
  if (overlay) overlay.style.display = 'none';

  renderData(dataset[granularidad], dataset.kpi[granularidad]);
  renderKPI(dataset[granularidad], dataset.kpi[granularidad]);
  renderKPICuentas(dataset.kpi[granularidad]);

  if (typeof window.refreshHistoricoDrawer === 'function') {
    window.refreshHistoricoDrawer();
  }
}

// ── fetchOrgData ───────────────────────────────────────────────
async function fetchOrgData(org) {

  const response = await fetch(org.endpoint);

  if (!response.ok) {
    throw new Error(
      `Error ${response.status} al cargar datos de ${org.label}`
    );
  }

  return await response.json();
}

// ── Init ───────────────────────────────────────────────────────
(async function init() {

  document.body.style.display = 'block';

  const datasets = {};

  try {

    const results = await Promise.allSettled(
      ORGS.map(async (org) => {

        const data = await fetchOrgData(org);

        if (!data || !data.monthly || !data.kpi) {
          throw new Error(`Dataset inválido en ${org.label}`);
        }

        if (typeof cacheOrgDataset === 'function') {
          cacheOrgDataset(org.id, data);
        }

        return {
          id: org.id,
          data
        };
      })
    );

    // ── Procesar resultados sin romper todo ─────────────────────
    results.forEach(result => {

      if (result.status === 'fulfilled') {
        datasets[result.value.id] = result.value.data;
      } else {
        console.error(
          'Error cargando org:',
          result.reason
        );
      }

    });

    console.log(
      'DATASETS CARGADOS:',
      Object.keys(datasets)
    );

    fetchFxRate().catch(() => {});

  } catch (err) {

    console.error(
      'Error general al cargar datasets:',
      err
    );

    const overlay =
      document.getElementById('loading-overlay');

    if (overlay) {

      overlay.innerHTML = `
        <div style="text-align:center; padding:20px;">
          <div style="font-size:13px; color:var(--text-2); margin-bottom:10px;">
            No se pudieron cargar los datos.
          </div>
          <div style="font-size:11px; font-family:var(--font-mono); color:var(--text-3);">
            Intenta recargar la página.
          </div>
        </div>
      `;
    }

    return;
  }

  // ── Estado inicial: OVERVIEW ─────────────────────────────────
  activeOrgId = 'overview';

  if (typeof setAllOrgItemsActive === 'function') {
    setAllOrgItemsActive('overview');
  }

  if (typeof showOverviewPanel === 'function') {
    showOverviewPanel();
  }

  // ── Selector de granularidad ─────────────────────────────────
  const selector =
    document.getElementById(
      'selector-granularidad'
    );

  if (selector) {

    selector.addEventListener(
      'change',
      (e) => {

        granularidad = e.target.value;

        if (dataset) {
          reRender();
        }

        if (
          activeOrgId === 'overview' &&
          typeof showOverviewPanel === 'function'
        ) {
          showOverviewPanel();
        }

      }
    );
  }

})();