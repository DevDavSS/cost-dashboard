// ══════════════════════════════════════════════════════════════
//  js/forecast.js
//  Render completo de la vista Forecast.
//
//  Estructura del JSON:
//    data.organizations[]  → cada item es una CUENTA AWS
//    data.global_year_forecast → total global
//
//  Las cuentas se agrupan por org usando el array ORGS global
//  (config/orgs.js), que tiene { id, label, color, dataFile }.
//  El mapeo cuenta → org se configura en ACCOUNT_ORG_MAP abajo.
//
//  Depende de: Chart.js (global), _currency, _fxRate, ORGS
// ══════════════════════════════════════════════════════════════

// ── Paleta de cuentas por org (tonos derivados del color de la org) ──
const FORECAST_ACCOUNT_PALETTES = {
  0: ['#ff8800', '#ff0000', '#33ff00', '#e0c990', '#4400ff',], // SOFOM  — dorados
  1: ['#fcdd52', '#8baebf', '#8ee28e', '#8171bb', '#f3a2c4'], // ION Banco — azules
  default: ['#fdf900', '#6fcf97', '#e87171', '#f2994a', '#56ccf2'],
};

// ── Estado Chart.js ───────────────────────────────────────────
let _fcastMainChart    = null;

// ── Toggle ───────────────────────────────────────────────────
let _fcastMode = 'consolidated'; // 'consolidated' | 'byaccount'

// ── Cache para re-render sin fetch ───────────────────────────
let _fcastData    = null;
let _fcastGrouped = null;
window.forecastCache = {
  data: null,
  groups: null
};
// ─────────────────────────────────────────────────────────────
//  Sidebar listener
// ─────────────────────────────────────────────────────────────
const _fcastSidebarBtn = document.getElementById('forecast-overview-item');
if (_fcastSidebarBtn) {
  _fcastSidebarBtn.addEventListener('click', () => switchOrg('forecast'));
}

// ═════════════════════════════════════════════════════════════
//  PUNTO DE ENTRADA PÚBLICO
// ═════════════════════════════════════════════════════════════
async function renderForecast() {
  let data;

  // 1. Cargar cache si no existe
  await ensureForecastLoaded();

  // 2. Pintar inmediatamente lo que ya está en cache
  if (window.forecastCache?.data && window.forecastCache?.groups) {
    _renderForecastWithData(
      window.forecastCache.data,
      window.forecastCache.groups
    );
  }

  try {
    // 3. Obtener datos frescos del API con el Bearer Token
    const token = sessionStorage.getItem("id_token");

    const results = await Promise.all(
      ORGS.map(org =>
        fetch(org.forecastEndpoint, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`
          }
        }).then(async r => {
          if (!r.ok) {
            throw new Error(`Forecast API error ${r.status}`);
          }
          return r.json();
        })
      )
    );

    // 4. Fusionar respuesta de todas las organizaciones
    data = {
      generated_at: results[0]?.generated_at,
      forecast_type: results[0]?.forecast_type,
      organizations: results.flatMap(r => r.organizations || []),
      global_year_forecast: results.reduce(
        (sum, r) => sum + (r.global_year_forecast || 0),
        0
      ),
    };

  } catch (e) {
    console.warn("forecast.js: error obteniendo forecast, usando cache.", e);

    // Si ya hay cache no destruirlo
    if (window.forecastCache?.data) {
      return;
    }

    // Último fallback: datos de ejemplo
    data = _fcastSampleData();
  }

  // 5. Actualizar estado interno
  _fcastData = data;
  _fcastGrouped = _groupAccountsByOrg(
    data.organizations || []
  );

  // 6. Actualizar cache global
  window.forecastCache = {
    data: _fcastData,
    groups: _fcastGrouped
  };

  // 7. Re-render con los datos más recientes
  _renderForecastWithData(
    _fcastData,
    _fcastGrouped
  );
}
function reRenderForecast() {
  if (_fcastData && _fcastGrouped) _renderForecastWithData(_fcastData, _fcastGrouped);

}
function reRenderForecast() {
  if (_fcastData && _fcastGrouped) _renderForecastWithData(_fcastData, _fcastGrouped);
}

async function ensureForecastLoaded() {

  if (window.forecastCache?.data) {
    return;
  }

  const token = sessionStorage.getItem("id_token");

  const results = await Promise.all(
    ORGS.map(org =>
      fetch(org.forecastEndpoint, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`
        }
      }).then(r => r.json())
    )
  );

  const data = {
    generated_at: results[0].generated_at,
    forecast_type: results[0].forecast_type,
    organizations: results.flatMap(
      r => r.organizations || []
    ),
    global_year_forecast: results.reduce(
      (sum, r) => sum + (r.global_year_forecast || 0),
      0
    )
  };

  _fcastData = data;
  _fcastGrouped = _groupAccountsByOrg(
    data.organizations || []
  );

  window.forecastCache = {
    data: _fcastData,
    groups: _fcastGrouped
  };
}
// ═════════════════════════════════════════════════════════════
//  PARSER: agrupa cuentas → orgs
// ═════════════════════════════════════════════════════════════

/**
 * ─── CONFIGURA AQUÍ tu mapeo cuenta → org ───────────────────
 * Clave  : nombre exacto de la cuenta en el JSON de forecast
 * Valor  : org.id del array ORGS (config/orgs.js)
 */
const ACCOUNT_ORG_MAP = {
  'ION':          'sofom',
  'ION-SandBox':  'sofom',
  'ION-Dev':      'sofom',
  'infinity-cert' : 'sofom',
  'ION-Master' : 'sofom',
  'ION-Seguridad' : 'sofom',
  'sandbox-infinity' : 'sofom',
  '043309360543': 'sofom',
  '346024978535': 'sofom',
  'ALMACENAMIENTO-IONBANCO': 'ion',
  'CONEXION-IONBANCO': 'ion',
  'DEV-IONBANCO': 'ion',
  'Master ionbanco': 'ion',
  'PROD-INFINITY': 'ion',
  'PROD-IONBANCO': 'ion',
  'PROD-TRANSACT': 'ion',
  'QA-IONBANCO': 'ion',
  'QA-TRANSACT': 'ion',
  'RESPALDOS-IONBANCO': 'ion',
  'SEGURIDAD-IONBANCO': 'ion',
};
function _groupAccountsByOrg(accounts) {
  // Sin ORGS → todo bajo un grupo único
  if (typeof ORGS === 'undefined' || !ORGS.length) {
    return [_buildOrgGroup('general', 'General', '#c8a96e', accounts, 0)];
  }

  // Asignar cada cuenta a una org
  const byOrg = {};     // orgId → [accounts]
  accounts.forEach(acc => {
    let orgId = ACCOUNT_ORG_MAP[acc.name];

    // Fallback: match por prefijo del label de la org
    if (!orgId) {
      const match = ORGS.find(o =>
        acc.name.toLowerCase().startsWith(o.label.toLowerCase().split(' ')[0])
      );
      orgId = match ? match.id : '__unassigned__';
    }

    (byOrg[orgId] = byOrg[orgId] || []).push(acc);
  });

  const groups = [];

  ORGS.forEach((org, idx) => {
    const accs = byOrg[org.id] || [];
    if (!accs.length) return;
    groups.push(_buildOrgGroup(org.id, org.label, org.color, accs, idx));
  });

  // Cuentas no asignadas
  const orphans = byOrg['__unassigned__'] || [];
  if (orphans.length) {
    groups.push(_buildOrgGroup('other', 'Otras', '#52586a', orphans, groups.length));
  }

  return groups;
}

function _buildOrgGroup(orgId, orgLabel, orgColor, accounts, orgIdx) {
  const allHistKeys  = _fcastMergedSortedKeys(accounts, 'historical');
  const allFcastKeys = _fcastMergedSortedKeys(accounts, 'forecast');

  const totalHistByKey = {};
  allHistKeys.forEach(k => {
    totalHistByKey[k] = accounts.reduce((s, a) => s + (a.historical?.[k] || 0), 0);
  });
  const totalFcastByKey = {};
  allFcastKeys.forEach(k => {
    totalFcastByKey[k] = accounts.reduce((s, a) => s + (a.forecast?.[k] || 0), 0);
  });

  const palette = FORECAST_ACCOUNT_PALETTES[orgIdx] || FORECAST_ACCOUNT_PALETTES.default;
  const accountsWithColor = accounts.map((a, i) => ({
    ...a, color: palette[i % palette.length],
  }));

  return {
    orgId, orgLabel, orgColor, orgIdx,
    accounts:       accountsWithColor,
    histKeys:       allHistKeys,
    fcastKeys:      allFcastKeys,
    totalHistByKey,
    totalFcastByKey,
    yearTotal: accounts.reduce((s, a) => s + (a.year_total_forecast || 0), 0),
  };
}

// ═════════════════════════════════════════════════════════════
//  RENDER PRINCIPAL
// ═════════════════════════════════════════════════════════════

function _renderForecastWithData(data, groups) {
  const rate = _fcastRate();
  const sym  = _fcastSym();

  const allHistKeys  = _fcastUnionKeys(groups, 'histKeys');
  const allFcastKeys = _fcastUnionKeys(groups, 'fcastKeys');
  const allKeys      = [...allHistKeys, ...allFcastKeys];

  // Total global por mes
  const globalByKey = {};
  allKeys.forEach(k => {
    globalByKey[k] = groups.reduce((s, g) =>
      s + (g.totalHistByKey[k] || 0) + (g.totalFcastByKey[k] || 0), 0);
  });

  const globalAnnual  = data.global_year_forecast
    || groups.reduce((s, g) => s + g.yearTotal, 0);

  const lastHistKey   = allHistKeys[allHistKeys.length - 1];
  const firstFcastKey = allFcastKeys[0];
  const lastFcastKey  = allFcastKeys[allFcastKeys.length - 1];

  const fcastVals = allFcastKeys.map(k => globalByKey[k]);
  const avgGrowth = fcastVals.length > 1
    ? ((fcastVals[fcastVals.length - 1] / fcastVals[0] - 1) / (fcastVals.length - 1) * 100)
    : 0;

  const peakKey = allFcastKeys.reduce((a, b) =>
    globalByKey[a] > globalByKey[b] ? a : b, allFcastKeys[0] || allHistKeys[0]);

  // Hero KPI
  _setText('forecast-total',      `${sym}${_fcastFmt(globalAnnual * rate)}`);
  _setText('forecast-period',     `${_fcastLabel(firstFcastKey)} – ${_fcastLabel(lastFcastKey)}`);
  _setText('forecast-avg-growth', `+${avgGrowth.toFixed(2)}% / mes`);
  _setText('forecast-peak-month', `${_fcastLabel(peakKey)}  ${sym}${_fcastFmt(globalByKey[peakKey] * rate)}`);
  _setText('forecast-last-hist',  `${_fcastLabel(lastHistKey)}  ${sym}${_fcastFmt(globalByKey[lastHistKey] * rate)}`);
  _setText('forecast-first-proj', `${_fcastLabel(firstFcastKey)}  ${sym}${_fcastFmt(globalByKey[firstFcastKey] * rate)}`);

  _renderOrgKpis(groups, rate, sym, lastHistKey, firstFcastKey);
  _renderMainChart(groups, allHistKeys, allFcastKeys, globalByKey, rate, sym);
  _renderOrgAccountCharts(groups, allHistKeys, allFcastKeys, rate, sym);
  _renderTable(groups, allHistKeys, allFcastKeys, rate, sym, globalAnnual);
  _initChartToggle(groups, allHistKeys, allFcastKeys, globalByKey, rate, sym);
}

// ═════════════════════════════════════════════════════════════
//  KPI CARDS por org (con lista de cuentas adentro)
// ═════════════════════════════════════════════════════════════

function _renderOrgKpis(groups, rate, sym, lastHistKey, firstFcastKey) {
  const container = document.getElementById('forecast-org-kpis');
  if (!container) return;

  container.innerHTML = groups.map(g => {
    const annual    = g.yearTotal * rate;
    const lastHist  = (g.totalHistByKey[lastHistKey]    || 0) * rate;
    const firstProj = (g.totalFcastByKey[firstFcastKey] || 0) * rate;
    const delta     = lastHist > 0 ? ((firstProj / lastHist - 1) * 100) : 0;
    const cls       = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
    const sign      = delta > 0 ? '+' : '';

    const accountLines = g.accounts.map(a => {
      const aAnnual = (a.year_total_forecast || 0) * rate;
      const pct     = annual > 0 ? ((aAnnual / annual) * 100).toFixed(0) : '0';
      return `
        <div class="forecast-kpi-account-row">
          <span class="forecast-kpi-account-dot" style="background:${a.color};"></span>
          <span class="forecast-kpi-account-name">${a.name}</span>
          <span class="forecast-kpi-account-pct">${pct}%</span>
        </div>
      `;
    }).join('');

    return `
      <div class="kpi-card forecast-kpi-card" style="--org-color:${g.orgColor};">
        <div class="forecast-kpi-org-dot" style="background:${g.orgColor};"></div>
        <div class="kpi-card-name">${g.orgLabel}</div>
        <div class="kpi-card-value">${sym}${_fcastFmt(annual)}</div>
        <div class="kpi-card-change ${cls}">${sign}${delta.toFixed(1)}% próx. mes</div>
        <div class="kpi-card-period">${g.accounts.length} cuenta${g.accounts.length > 1 ? 's' : ''} · forecast anual</div>
        <div class="forecast-kpi-accounts">${accountLines}</div>
        <div class="forecast-kpi-bar">
          <div class="forecast-kpi-bar-fill" style="background:${g.orgColor};"></div>
        </div>
      </div>
    `;
  }).join('');
}

// ═════════════════════════════════════════════════════════════
//  GRÁFICA PRINCIPAL
// ═════════════════════════════════════════════════════════════

function _renderMainChart(groups, histKeys, fcastKeys, globalByKey, rate, sym) {
  const canvas = document.getElementById('forecast-main-chart');
  if (!canvas) return;
  if (_fcastMainChart) { _fcastMainChart.destroy(); _fcastMainChart = null; }

  const allKeys  = [...histKeys, ...fcastKeys];
  const splitIdx = histKeys.length;

  const datasets = _fcastMode === 'consolidated'
    ? _buildConsolidatedDatasets(allKeys, histKeys, fcastKeys, globalByKey, rate)
    : _buildByOrgDatasets(groups, allKeys, histKeys, rate);

  _renderLegend(_fcastMode === 'consolidated'
    ? [{ label: 'Histórico', color: '#52586a', dashed: false },
       { label: 'Proyectado', color: '#c8a96e', dashed: true }]
    : groups.map(g => ({ label: g.orgLabel, color: g.orgColor, dashed: false }))
  );

  _fcastMainChart = new Chart(canvas.getContext('2d'), {
    type: 'line',
    data: { labels: allKeys.map(_fcastLabel), datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#181c22', borderColor: '#2c3140', borderWidth: 1,
          titleColor: '#8a909e', bodyColor: '#d8dde6', padding: 12,
          callbacks: {
            title: items => _fcastLabel(allKeys[items[0].dataIndex] || ''),
            label: ctx  => ` ${ctx.dataset.label}:  ${sym}${_fcastFmt(ctx.parsed.y)}`,
          }
        },
      },
      scales: {
        x: {
          grid:  { color: '#232730' },
          ticks: { color: '#52586a', font: { family: "'JetBrains Mono',monospace", size: 9 }, maxRotation: 35 }
        },
        y: {
          beginAtZero: false, grid: { color: '#232730' },
          ticks: {
            color: '#52586a', font: { family: "'JetBrains Mono',monospace", size: 10 },
            callback: v => sym + v.toLocaleString('en-US', { maximumFractionDigits: 0 })
          }
        }
      },
    },
    plugins: [{
      id: 'forecastDivider',
      afterDraw(chart) {
        if (splitIdx <= 0 || splitIdx >= allKeys.length) return;
        const { ctx, chartArea, scales } = chart;
        const x = scales.x.getPixelForValue(splitIdx - 0.5);
        ctx.save();
        ctx.beginPath(); ctx.setLineDash([4, 4]);
        ctx.strokeStyle = '#52586a'; ctx.lineWidth = 1;
        ctx.moveTo(x, chartArea.top); ctx.lineTo(x, chartArea.bottom); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#52586a';
        ctx.font = "9px 'JetBrains Mono',monospace";
        ctx.textAlign = 'left';
        ctx.fillText('PROYECCIÓN →', x + 6, chartArea.top + 14);
        ctx.restore();
      }
    }]
  });
}

function _buildConsolidatedDatasets(allKeys, histKeys, fcastKeys, globalByKey, rate) {
  const histData  = allKeys.map((k, i) => i < histKeys.length  ? globalByKey[k] * rate : null);
  const fcastData = allKeys.map((k, i) => i >= histKeys.length - 1 ? globalByKey[k] * rate : null);
  return [
    {
      label: 'Histórico', data: histData,
      borderColor: '#52586a', backgroundColor: 'rgba(82,88,106,0.08)',
      borderWidth: 2, pointRadius: 3, pointBackgroundColor: '#52586a',
      tension: 0.35, fill: true, spanGaps: false,
    },
    {
      label: 'Proyectado', data: fcastData,
      borderColor: '#c8a96e', backgroundColor: 'rgba(200,169,110,0.08)',
      borderWidth: 2, borderDash: [5, 3],
      pointRadius: 3, pointBackgroundColor: '#c8a96e',
      tension: 0.35, fill: true, spanGaps: false,
    },
  ];
}

/** Modo byorg: una línea por org usando sus totales histórico + forecast */
function _buildByOrgDatasets(groups, allKeys, histKeys, rate) {
  return groups.map(g => ({
    label:           g.orgLabel,
    data:            allKeys.map(k => {
      const v = (g.totalHistByKey[k] || 0) + (g.totalFcastByKey[k] || 0);
      return v > 0 ? v * rate : null;
    }),
    borderColor:          g.orgColor,
    backgroundColor:      g.orgColor + '14',
    borderWidth:          2,
    pointRadius:          3,
    pointBackgroundColor: g.orgColor,
    tension:              0.35,
    fill:                 false,
    spanGaps:             true,
  }));
}

// ═════════════════════════════════════════════════════════════
//  GRÁFICAS POR ORG (cuentas de cada org, una sección por org)
// ═════════════════════════════════════════════════════════════

const _fcastOrgCharts = {};   // orgId → Chart instance

function _renderOrgAccountCharts(groups, histKeys, fcastKeys, rate, sym) {
  const container = document.getElementById('forecast-org-charts');
  if (!container) return;

  // Destruir charts previos
  Object.values(_fcastOrgCharts).forEach(c => c.destroy());
  Object.keys(_fcastOrgCharts).forEach(k => delete _fcastOrgCharts[k]);

  const allKeys  = [...histKeys, ...fcastKeys];
  const splitIdx = histKeys.length;

  // Generar un bloque por org
  container.innerHTML = groups.map((g, gi) => `
    <div class="forecast-org-chart-block">
      <div class="forecast-org-chart-header">
        <span class="forecast-org-chart-dot" style="background:${g.orgColor};"></span>
        <span class="forecast-org-chart-title">${g.orgLabel}</span>
        <span class="forecast-org-chart-sub">${g.accounts.length} cuenta${g.accounts.length > 1 ? 's' : ''}</span>
        <div class="forecast-org-chart-legend" id="forecast-org-legend-${gi}"></div>
      </div>
      <div class="chart-card forecast-chart-card">
        <canvas id="forecast-org-canvas-${gi}"></canvas>
      </div>
    </div>
  `).join('');

  requestAnimationFrame(() => {
    groups.forEach((g, gi) => {
      const canvas = document.getElementById(`forecast-org-canvas-${gi}`);
      if (!canvas) return;

      // Una línea por cuenta, separando histórico (sólido) y forecast (punteado)
      const datasets = g.accounts.flatMap(a => {
        const histData  = allKeys.map((k, i) => i < splitIdx
          ? ((a.historical?.[k] ?? null) !== null ? a.historical[k] * rate : null) : null);
        const fcastData = allKeys.map((k, i) => i >= splitIdx - 1
          ? ((a.historical?.[k] ?? a.forecast?.[k] ?? null) !== null
              ? (a.historical?.[k] ?? a.forecast?.[k]) * rate : null) : null);
        return [
          {
            label:                `${a.name} hist.`,
            data:                 histData,
            borderColor:          a.color,
            backgroundColor:      a.color + '10',
            borderWidth:          2,
            pointRadius:          2.5,
            pointBackgroundColor: a.color,
            tension:              0.35,
            fill:                 false,
            spanGaps:             false,
          },
          {
            label:                `${a.name} proy.`,
            data:                 fcastData,
            borderColor:          a.color,
            backgroundColor:      a.color + '08',
            borderWidth:          2,
            borderDash:           [5, 3],
            pointRadius:          2.5,
            pointBackgroundColor: a.color,
            tension:              0.35,
            fill:                 false,
            spanGaps:             false,
          },
        ];
      });

      // Leyenda inline
      const legendEl = document.getElementById(`forecast-org-legend-${gi}`);
      if (legendEl) {
        legendEl.innerHTML = g.accounts.map(a => `
          <span class="forecast-legend-item">
            <span class="forecast-legend-line" style="background:${a.color}; border-top:2px solid ${a.color};"></span>
            <span class="forecast-legend-label">${a.name}</span>
          </span>
        `).join('');
      }

      _fcastOrgCharts[g.orgId] = new Chart(canvas.getContext('2d'), {
        type: 'line',
        data: { labels: allKeys.map(_fcastLabel), datasets },
        options: {
          responsive: true, maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: '#181c22', borderColor: '#2c3140', borderWidth: 1,
              titleColor: '#8a909e', bodyColor: '#d8dde6', padding: 12,
              callbacks: {
                title: items => _fcastLabel(allKeys[items[0].dataIndex] || ''),
                label: ctx  => ` ${ctx.dataset.label}:  ${sym}${_fcastFmt(ctx.parsed.y)}`,
              }
            },
          },
          scales: {
            x: {
              grid:  { color: '#232730' },
              ticks: { color: '#52586a', font: { family: "'JetBrains Mono',monospace", size: 9 }, maxRotation: 35 }
            },
            y: {
              beginAtZero: false, grid: { color: '#232730' },
              ticks: {
                color: '#52586a', font: { family: "'JetBrains Mono',monospace", size: 10 },
                callback: v => sym + v.toLocaleString('en-US', { maximumFractionDigits: 0 })
              }
            }
          },
        },
        plugins: [{
          id: `divider-${gi}`,
          afterDraw(chart) {
            if (splitIdx <= 0 || splitIdx >= allKeys.length) return;
            const { ctx, chartArea, scales } = chart;
            const x = scales.x.getPixelForValue(splitIdx - 0.5);
            ctx.save();
            ctx.beginPath(); ctx.setLineDash([4, 4]);
            ctx.strokeStyle = '#52586a'; ctx.lineWidth = 1;
            ctx.moveTo(x, chartArea.top); ctx.lineTo(x, chartArea.bottom); ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = '#52586a';
            ctx.font = "9px 'JetBrains Mono',monospace";
            ctx.textAlign = 'left';
            ctx.fillText('PROYECCIÓN →', x + 6, chartArea.top + 14);
            ctx.restore();
          }
        }]
      });
    });
  });
}

function _renderLegend(items) {
  const el = document.getElementById('forecast-legend');
  if (!el) return;
  el.innerHTML = items.map(item => `
    <div class="forecast-legend-item">
      <span class="forecast-legend-line"
        style="background:${item.color};
               border-top: 2px ${item.dashed ? 'dashed' : 'solid'} ${item.color};
               opacity: ${item.dashed ? 0.75 : 1};">
      </span>
      <span class="forecast-legend-label">${item.label}</span>
    </div>
  `).join('');
}

// ═════════════════════════════════════════════════════════════
//  TABLA (org → cuentas indentadas)
// ═════════════════════════════════════════════════════════════

function _renderTable(groups, histKeys, fcastKeys, rate, sym, globalAnnual) {
  const thead = document.getElementById('forecast-table-head');
  const tbody = document.getElementById('forecast-table-body');
  if (!thead || !tbody) return;

  thead.innerHTML = `
    <tr>
      <th style="min-width:180px;">Org / Cuenta</th>
      ${histKeys.map(k  => `<th class="th-hist">${_fcastLabel(k)}</th>`).join('')}
      ${fcastKeys.map(k => `<th class="th-proj">${_fcastLabel(k)}</th>`).join('')}
      <th style="text-align:right; min-width:120px;">Total Anual</th>
    </tr>
  `;

  const rows = [];

  groups.forEach(g => {
    // Fila subtotal org
    rows.push(`
      <tr class="forecast-org-row">
        <td>
          <span class="forecast-table-dot" style="background:${g.orgColor};"></span>
          <strong>${g.orgLabel}</strong>
          <span class="forecast-org-count">${g.accounts.length} cuentas</span>
        </td>
        ${histKeys.map(k  => `<td class="td-hist td-org-subtotal">${sym}${_fcastFmt((g.totalHistByKey[k]  || 0) * rate)}</td>`).join('')}
        ${fcastKeys.map(k => `<td class="td-proj td-org-subtotal">${sym}${_fcastFmt((g.totalFcastByKey[k] || 0) * rate)}</td>`).join('')}
        <td class="td-total">${sym}${_fcastFmt(g.yearTotal * rate)}</td>
      </tr>
    `);

    // Filas de cuentas indentadas
    g.accounts.forEach(a => {
      rows.push(`
        <tr class="forecast-account-row">
          <td class="forecast-account-cell">
            <span class="forecast-table-dot" style="background:${a.color}; opacity:.7;"></span>
            ${a.name}
          </td>
          ${histKeys.map(k  => `<td class="td-hist">${sym}${_fcastFmt((a.historical?.[k] || 0) * rate)}</td>`).join('')}
          ${fcastKeys.map(k => `<td class="td-proj">${sym}${_fcastFmt((a.forecast?.[k]   || 0) * rate)}</td>`).join('')}
          <td class="td-total">${sym}${_fcastFmt((a.year_total_forecast || 0) * rate)}</td>
        </tr>
      `);
    });
  });

  // Fila de total global
  rows.push(`
    <tr class="forecast-total-row">
      <td><strong>Total global</strong></td>
      ${histKeys.map(k => {
        const v = groups.reduce((s, g) => s + (g.totalHistByKey[k]  || 0), 0) * rate;
        return `<td class="td-hist td-total">${sym}${_fcastFmt(v)}</td>`;
      }).join('')}
      ${fcastKeys.map(k => {
        const v = groups.reduce((s, g) => s + (g.totalFcastByKey[k] || 0), 0) * rate;
        return `<td class="td-proj td-total">${sym}${_fcastFmt(v)}</td>`;
      }).join('')}
      <td class="td-total">${sym}${_fcastFmt(globalAnnual * rate)}</td>
    </tr>
  `);

  tbody.innerHTML = rows.join('');
}

// ═════════════════════════════════════════════════════════════
//  TOGGLE GRÁFICA
// ═════════════════════════════════════════════════════════════

function _initChartToggle(groups, histKeys, fcastKeys, globalByKey, rate, sym) {
  const toggle = document.getElementById('forecast-chart-toggle');
  if (!toggle || toggle.dataset.bound) return;
  toggle.dataset.bound = 'true';

  toggle.querySelectorAll('.toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      toggle.querySelectorAll('.toggle-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      _fcastMode = btn.dataset.mode;
      _renderMainChart(groups, histKeys, fcastKeys, globalByKey, rate, sym);
    });
  });
}

// ═════════════════════════════════════════════════════════════
//  HELPERS
// ═════════════════════════════════════════════════════════════

function _fcastMergedSortedKeys(items, field) {
  const set = new Set();
  items.forEach(o => Object.keys(o[field] || {}).forEach(k => set.add(k)));
  return [...set].sort();
}

function _fcastUnionKeys(groups, field) {
  const set = new Set();
  groups.forEach(g => (g[field] || []).forEach(k => set.add(k)));
  return [...set].sort();
}

function _fcastLabel(key) {
  if (!key) return '';
  const [y, m] = key.split('-');
  const names = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
  return `${names[+m - 1] || '?'} ${(y || '').slice(2)}`;
}

function _fcastRate() {
  return (typeof _currency !== 'undefined' && _currency === 'MXN' && typeof _fxRate !== 'undefined')
    ? _fxRate : 1;
}

function _fcastSym() {
  return (typeof _currency !== 'undefined' && _currency === 'MXN') ? 'MX$' : '$';
}

function _fcastFmt(n) {
  return (+n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function _setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}
window.ensureForecastLoaded = ensureForecastLoaded;