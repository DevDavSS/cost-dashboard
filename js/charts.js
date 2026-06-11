// ── Estado de divisa ──────────────────────────────
let _currency = 'USD';   // 'USD' | 'MXN'
let _fxRate   = 1;       // USD → MXN rate, fetched once
let _overviewSelectedMonth = 'ALL';

async function fetchFxRate() {
  try {
    const res  = await fetch('https://open.er-api.com/v6/latest/USD');
    const data = await res.json();
    if (data && data.rates && data.rates.MXN) {
      _fxRate = data.rates.MXN;
      const tag = document.getElementById('fx-rate-tag');
      if (tag) tag.textContent = `1 USD = ${_fxRate.toFixed(2)} MXN`;
    }
  } catch (e) {
    console.warn('FX fetch failed, using fallback rate 17.50', e);
    _fxRate = 17.50;
    const tag = document.getElementById('fx-rate-tag');
    if (tag) tag.textContent = `1 USD ≈ ${_fxRate.toFixed(2)} MXN (estimado)`;
  }
}

// ── Formato monetario centralizado ───────────────
// Convierte y formatea según _currency activo
const $fmt = v => {
  const amount = Number(v || 0) * (_currency === 'MXN' ? _fxRate : 1);
  return amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const $sym = () => _currency === 'MXN' ? 'MX$' : '$';

let chartCuentas = null;
let chartServicios = null;

// ── Chart.js defaults ────────────────────────────
Chart.defaults.color = '#4a5568';
Chart.defaults.font.family = "'Inter', sans-serif";
Chart.defaults.font.size = 11;

function darkGridOptions() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#ffffff',
        borderColor: '#d0d5dd',
        borderWidth: 1,
        titleColor: '#4a5568',
        bodyColor: '#1a1f2e',
        padding: 10,
        callbacks: {
          label: ctx => ` ${$sym()}${$fmt(ctx.parsed.y)}`
        }
      }
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: '#e2e6eb', lineWidth: 1 },
        ticks: {
          font: { family: "'JetBrains Mono', monospace", size: 10 },
          color: '#8a9ab0',
          callback: v => $sym() + (v * (_currency === 'MXN' ? _fxRate : 1)).toLocaleString('en-US', { maximumFractionDigits: 0 })
        }
      },
      x: {
        grid: { display: false },
        ticks: {
          font: { family: "'JetBrains Mono', monospace", size: 10 },
          color: '#8a9ab0',
          maxRotation: 30
        }
      }
    }
  };
}

// ── renderData ────────────────────────────────────
function renderData(data, kpiData) {
  construirTablaCuentas(data.meses, data.cuentas, kpiData);
}

// ── Tabla Cuentas ─────────────────────────────────
function construirTablaCuentas(meses, cuentas, kpiData) {
  const header = document.getElementById('header-cuentas');
  const body   = document.getElementById('body-cuentas');
  header.innerHTML = '';
  body.innerHTML   = '';

  // Persistir contexto para descarga CSV de cuentas
  _cuentasContext = { meses, cuentas };

  const taxActualLabel   = kpiData ? kpiData.actual_period   : null;
  const taxAnteriorLabel = kpiData ? kpiData.previous_period : null;

  let hRow = `<tr><th style="text-align:left;">Cuenta</th>`;
  meses.forEach(mes => { hRow += `<th>${mes}</th>`; });
  if (taxActualLabel) {
    hRow += `<th class="th-tax">Impuesto<br><span style="font-size:9px;color:#5f5e59;font-weight:300;">${taxActualLabel}</span></th>`;
    hRow += `<th class="th-tax" style="border-left:none;">Δ Impuesto<br><span style="font-size:9px;color:#5f5e59;font-weight:300;">${taxActualLabel} / ${taxAnteriorLabel}</span></th>`;
  }
  hRow += `<th>Total</th></tr>`;
  header.innerHTML = hRow;

  let cuentasArray = Object.keys(cuentas).map(cuenta => {
    let total = 0;
    meses.forEach(mes => total += cuentas[cuenta].mensual[mes] || 0);
    return { nombre: cuenta, total, mensual: cuentas[cuenta].mensual, servicios: cuentas[cuenta].servicios };
  }).sort((a, b) => b.total - a.total);

  cuentasArray.forEach(cuentaObj => {
    let row = `<tr data-cuenta="${cuentaObj.nombre}"><td style="text-align:left;">${cuentaObj.nombre}</td>`;

    meses.forEach(mes => {
      const v = cuentaObj.mensual[mes] || 0;
      row += `<td>${$sym()}${$fmt(v)}</td>`;
    });

    if (taxActualLabel && kpiData.por_cuenta) {
      const ck = kpiData.por_cuenta[cuentaObj.nombre];
      if (ck) {
        const taxDiff = ck.tax_difference || 0;
        const taxPct  = ck.tax_percent    || 0;
        const signo   = taxDiff >= 0 ? '+' : '';
        /* sube → 'up' (rojo) · baja → 'down' (verde) */
        const cls     = taxDiff > 0 ? 'up' : taxDiff < 0 ? 'down' : 'flat';
        row += `<td class="td-tax">${$sym()}${$fmt(ck.tax_actual || 0)}</td>`;
        row += `<td class="td-tax-change ${cls}">${signo}${$sym()}${$fmt(Math.abs(taxDiff))}<br><span style="font-size:10px;">(${signo}${taxPct.toFixed(1)}%)</span></td>`;
      } else {
        row += `<td class="td-tax" style="color:var(--text-3);">—</td><td style="color:var(--text-3);">—</td>`;
      }
    }

    row += `<td class="td-total">${$sym()}${$fmt(cuentaObj.total)}</td></tr>`;
    body.innerHTML += row;
  });

  crearGraficaCuentas(cuentasArray);

  document.querySelectorAll('#tabla-cuentas tbody tr').forEach(row => {
    row.addEventListener('click', () => {
      const cuentaObj = cuentasArray.find(c => c.nombre === row.dataset.cuenta);
      const nombreEl  = document.getElementById('detalle-cuenta-nombre');
      if (nombreEl) nombreEl.textContent = cuentaObj.nombre;
      construirTablaServicios(meses, cuentaObj.servicios);
      const detalle = document.getElementById('detalle-servicios');
      detalle.classList.remove('hidden');
      document.body.classList.add('drawer-open');
      const tg = document.getElementById('titulo-grafica-servicios');
      if (tg) tg.style.display = '';
    });
  });
}

// ── Gráfica Cuentas ───────────────────────────────
function crearGraficaCuentas(cuentasArray) {
  const ctx = document.getElementById('grafica-cuentas').getContext('2d');
  if (chartCuentas) chartCuentas.destroy();
  chartCuentas = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: cuentasArray.map(c => c.nombre),
      datasets: [{ label: 'Total', data: cuentasArray.map(c => c.total * (_currency === 'MXN' ? _fxRate : 1)),
        backgroundColor: 'rgba(23,207,119,0.35)', borderColor: 'rgba(23,207,119,0.85)',
        borderWidth: 1, borderRadius: 4, hoverBackgroundColor: 'rgba(23,207,119,0.55)' }]
    },
    options: darkGridOptions()
  });
}

// ── Tabla Servicios ───────────────────────────────
// Guarda el contexto actual para que el botón CSV siempre use datos frescos
// Contextos para descarga CSV — se actualizan en cada render
let _svcContext    = { nombreCuenta: '', meses: [], servicios: {} };
let _cuentasContext = { meses: [], cuentas: {} };

function construirTablaServicios(meses, servicios) {
  const header = document.getElementById('header-servicios');
  const body   = document.getElementById('body-servicios');
  header.innerHTML = '';
  body.innerHTML   = '';

  // Persistir contexto para la descarga
  const nombreCuenta = document.getElementById('detalle-cuenta-nombre')?.textContent || '';
  _svcContext = { nombreCuenta, meses, servicios };

  // Actualizar botón CSV con el nombre de cuenta actual
  const btnCSV = document.getElementById('btn-csv-servicios');
  if (btnCSV) btnCSV.title = `Descargar ${nombreCuenta}.csv`;

  let hRow = `<tr><th style="text-align:left;">Servicio</th>`;
  meses.forEach(mes => { hRow += `<th>${mes}</th>`; });
  hRow += `<th>Total</th></tr>`;
  header.innerHTML = hRow;

  let serviciosArray = Object.keys(servicios).map(s => {
    let total = 0;
    meses.forEach(mes => total += servicios[s][mes] || 0);
    return { nombre: s, total, mensual: servicios[s] };
  }).sort((a, b) => b.total - a.total);

  serviciosArray.forEach(sObj => {
    let row = `<tr><td style="text-align:left;">${sObj.nombre}</td>`;
    meses.forEach(mes => { row += `<td>${$sym()}${$fmt(sObj.mensual[mes] || 0)}</td>`; });
    row += `<td class="td-total">${$sym()}${$fmt(sObj.total)}</td></tr>`;
    body.innerHTML += row;
  });

  crearGraficaServicios(serviciosArray);
}

// ── Gráfica Servicios ─────────────────────────────
function crearGraficaServicios(serviciosArray) {
  const ctx = document.getElementById('grafica-servicios').getContext('2d');
  if (chartServicios) chartServicios.destroy();
  chartServicios = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: serviciosArray.map(s => s.nombre),
      datasets: [{ label: 'Total', data: serviciosArray.map(s => s.total * (_currency === 'MXN' ? _fxRate : 1)),
        backgroundColor: 'rgba(75,75,255,0.35)', borderColor: 'rgba(75,75,255,0.8)',
        borderWidth: 1, borderRadius: 4, hoverBackgroundColor: 'rgba(75,75,255,0.55)' }]
    },
    options: darkGridOptions()
  });
}

// ── Cerrar detalle ────────────────────────────────


// ── renderKPI ─────────────────────────────────────
function renderKPI(data, kpiData) {
  if (!kpiData) return;
  const { actual_cost, previous_cost, difference, percent, actual_period, previous_period } = kpiData;

  const gran = (typeof granularidad !== 'undefined') ? granularidad : 'monthly';
  const meses = dataset?.[gran]?.meses || [];
  const lastMes = meses[meses.length - 1];
  const currentMonthCost = Object.values(dataset?.[gran]?.cuentas || {})
    .reduce((s, c) => s + (c?.mensual?.[lastMes] || 0), 0);

  document.getElementById('kpi-total').textContent = `${$sym()}${$fmt(currentMonthCost)}`;

  const signo = difference >= 0 ? '+' : '';
  /* sube → clase 'up' (rojo) · baja → clase 'down' (verde) */
  const cls   = difference > 0 ? 'up' : difference < 0 ? 'down' : 'flat';
  const arrow = difference > 0 ? '↑' : difference < 0 ? '↓' : '→';

  const changeEl = document.getElementById('kpi-change');
  changeEl.textContent = `${arrow} ${signo}${$sym()}${$fmt(Math.abs(difference))}  (${signo}${percent.toFixed(1)}%)  vs ${previous_period}`;
  changeEl.className   = `kpi-change ${cls}`;

  const periodEl = document.getElementById('kpi-period');
  if (periodEl) periodEl.textContent = `Periodo actual: ${actual_period}`;

  const prevEl = document.getElementById('kpi-prev-value');
  if (prevEl && previous_cost != null) prevEl.textContent = `${$sym()}${$fmt(previous_cost)}`;

  const absEl = document.getElementById('kpi-abs-change');
  if (absEl) {
    absEl.textContent = `${signo}${$sym()}${$fmt(Math.abs(difference))}`;
    absEl.className   = `meta-row-value text-${cls}`;
  }
}

// ── renderKPICuentas ──────────────────────────────
function renderKPICuentas(kpiData) {
  if (!kpiData || !kpiData.por_cuenta) return;
  const grid = document.getElementById('kpi-cuentas-grid');
  if (!grid) return;
  grid.innerHTML = '';

  Object.entries(kpiData.por_cuenta).forEach(([nombre, cuenta], i) => {
    const { actual_cost, difference, percent, previous_period } = cuenta;
    const signo = difference >= 0 ? '+' : '';
    /* sube → 'up' (rojo) · baja → 'down' (verde) */
    const cls   = difference > 0 ? 'up' : difference < 0 ? 'down' : 'flat';
    const arrow = difference > 0 ? '↑' : difference < 0 ? '↓' : '→';
    const delay = Math.min(i, 5);
    const card  = document.createElement('div');
    card.className = `kpi-card anim-fade-up d-${delay}`;
    card.innerHTML = `
      <div class="kpi-card-name" title="${nombre}">${nombre}</div>
      <div class="kpi-card-value">${$sym()}${$fmt(actual_cost)}</div>
      <div class="kpi-card-change ${cls}">${arrow} ${signo}${$sym()}${$fmt(Math.abs(difference))} <span style="opacity:.65;">(${signo}${percent.toFixed(1)}%)</span></div>
      <div class="kpi-card-period">vs ${previous_period}</div>
    `;
    grid.appendChild(card);
  });
}

document.addEventListener('DOMContentLoaded', () => {

  // ── Cerrar detalle ──────────────────────────
  const btnCerrar = document.getElementById('cerrar-detalle');

  // ── Descargar CSV de servicios (drawer lateral) ─
  const btnCSVSvc = document.getElementById('btn-csv-servicios');
  if (btnCSVSvc) {
    btnCSVSvc.addEventListener('click', () => {
      const { nombreCuenta, meses, servicios } = _svcContext;
      if (!meses.length) return;
      const gran = (typeof granularidad !== 'undefined') ? granularidad : 'monthly';
      exportServiciosCSV(nombreCuenta, meses, servicios, gran);
    });
  }

  // ── Descargar CSV de cuentas (top-bar) ───────────
  const btnCSVCuentas = document.getElementById('btn-csv-cuentas');
  if (btnCSVCuentas) {
    btnCSVCuentas.addEventListener('click', () => {
      const { meses, cuentas } = _cuentasContext;
      if (!meses.length) return;
      const gran = (typeof granularidad !== 'undefined') ? granularidad : 'monthly';
      exportCuentasCSV(meses, cuentas, gran);
    });
  }

  if (btnCerrar) {
    btnCerrar.onclick = () => {
      document.getElementById('detalle-servicios').classList.add('hidden');
      document.body.classList.remove('drawer-open');
      // reset expand
      const panel = document.getElementById('svc-panel');
      const btn   = document.getElementById('svc-expand-btn');
      if (panel) panel.classList.remove('expanded');
      if (btn)   { btn.textContent = '⤢'; btn.title = 'Expandir'; }
      if (chartServicios) { chartServicios.destroy(); chartServicios = null; }
      const tg = document.getElementById('titulo-grafica-servicios');
      if (tg) tg.style.display = 'none';
    };
  }

  // ── Currency toggle ─────────────────────────
  fetchFxRate();

document.querySelectorAll('#currency-toggle .toggle-btn').forEach(btn => {

  btn.addEventListener('click', async () => {

    if (btn.dataset.currency === _currency) return;

    document.querySelectorAll('#currency-toggle .toggle-btn')
      .forEach(b => b.classList.remove('active'));

    btn.classList.add('active');

    _currency = btn.dataset.currency;

    if (_currency === 'MXN' && _fxRate === 1) {
      await fetchFxRate();
    }

    // ── MAIN VIEW ─────────────────────
    if (
      !document.querySelector('.content-area')
        ?.classList.contains('hidden')
    ) {

      if (typeof reRender === 'function') {
        reRender();
      }
    }

    // ── OVERVIEW ──────────────────────
    if (
      !document.getElementById('overview-area')
        ?.classList.contains('hidden')
    ) {

      if (typeof renderOverview === 'function') {
        renderOverview();
      }
    }

    // ── FORECAST VIEW ─────────────────
    if (
      !document.getElementById('forecast-view')
        ?.classList.contains('hidden')
    ) {

      if (typeof renderForecast === 'function') {
        renderForecast();
      }
    }

  });

});

  // ── Histórico Drawer ────────────────────────
  initHistoricoDrawer();

});


// ══════════════════════════════════════════════════════════════
//  OVERVIEW — Gráfica de dona comparando todas las orgs
//  Lee de _orgCache (definido en org-switcher.js).
//  Se llama desde showOverviewPanel() cada vez que se abre.
// ══════════════════════════════════════════════════════════════
const ANNUAL_BUDGET_MXN = 9580192.8;
let _overviewChart = null;
let _forecastOrgChart = null;
let _forecastChart = null;

function renderOverview() {
  // Recopilar datasets cacheados de cada org

  const orgsConDatos = ORGS
    .map(org => ({ org, data: getCachedDataset(org.id) }))
    .filter(({ data }) => data !== null);
  // ── Poblar selector de meses ─────────────────────
const monthSelect = document.getElementById('overview-month-select');

if (monthSelect) {

  const allMonths = new Set();

  orgsConDatos.forEach(({ data }) => {

    const meses = data?.monthly?.meses || [];

    meses.forEach(m => {
      allMonths.add(m);
    });
  });

  const availableMonths = Array.from(allMonths);

  monthSelect.innerHTML = `
    <option value="ALL">Histórico completo</option>

    ${availableMonths.map(month => `
      <option value="${month}">
        ${month}
      </option>
    `).join('')}
  `;

  monthSelect.value = _overviewSelectedMonth;

  // bind una sola vez
  if (!monthSelect.dataset.bound) {

    monthSelect.addEventListener('change', e => {

      _overviewSelectedMonth = e.target.value;

      console.log('Mes seleccionado:', _overviewSelectedMonth);

      renderOverview();
    });

    monthSelect.dataset.bound = 'true';
  }
}
    // KPI hero: suma total de todas las orgs disponibles
  const totalesHero = orgsConDatos.map(({ org, data }) => {

    let cost = 0;
    let period = '—';

    const cuentas = data?.monthly?.cuentas || {};
    const meses   = data?.monthly?.meses || [];

    // ── Histórico completo
    if (_overviewSelectedMonth === 'ALL') {

      Object.values(cuentas).forEach(cuenta => {

        if (!cuenta?.mensual) return;

        meses.forEach(mes => {

          cost += cuenta.mensual[mes] || 0;
        });
      });

      period = 'Histórico completo';
    }

    // ── Mes específico
    else {

      Object.values(cuentas).forEach(cuenta => {

        if (!cuenta?.mensual) return;

        cost += cuenta.mensual[_overviewSelectedMonth] || 0;
      });

      period = _overviewSelectedMonth;
    }

    return {
      label: org.label,
      color: org.color,
      cost,
      period
    };
  });
// ── Total histórico completo SOLO para forecast ─────────
// ── Totales históricos completos por org (forecast) ─────────

const forecastTotalesHero = orgsConDatos.map(({ org, data }) => {

  let cost = 0;

  const cuentas = data?.monthly?.cuentas || {};
  const meses   = data?.monthly?.meses || [];

  Object.values(cuentas).forEach(cuenta => {

    if (!cuenta?.mensual) return;

    meses.forEach(mes => {
      cost += cuenta.mensual[mes] || 0;
    });
  });

  return {
    label: org.label,
    color: org.color,
    cost
  };
});
const forecastBaseTotal = orgsConDatos.reduce((acc, { data }) => {

  const cuentas = data?.monthly?.cuentas || {};
  const meses   = data?.monthly?.meses || [];

  Object.values(cuentas).forEach(cuenta => {

    if (!cuenta?.mensual) return;

    meses.forEach(mes => {
      acc += cuenta.mensual[mes] || 0;
    });
  });

  return acc;

}, 0);
  const totalGlobal = totalesHero.reduce((s, o) => s + o.cost, 0);
    // ── FORECAST ANUAL ─────────────────────────────

    const currentDate = new Date();

    const currentMonth = currentDate.getMonth() + 1;

    const avgMonthlySpend =
      currentMonth > 0
        ? (forecastBaseTotal / currentMonth)
        : 0;

    const forecastAnnual =
      avgMonthlySpend * 12;

    const remainingForecast =
      Math.max(
        forecastAnnual - forecastBaseTotal,
        0
      );
    // ── Presupuesto anual ──────────────────────────
  const safeFxRate = (_fxRate && _fxRate > 1)
    ? _fxRate
    : 17.5;
  let accumulatedSpent = 0;

  orgsConDatos.forEach(({ data }) => {

    const cuentas = data?.monthly?.cuentas || {};
    const meses   = data?.monthly?.meses || [];

    Object.values(cuentas).forEach(cuenta => {

      if (!cuenta?.mensual) return;

      // Histórico complet

      meses.forEach(mes => {

        accumulatedSpent += cuenta.mensual[mes] || 0;
      });
    });
  });

// ── Conversión monetaria coherente ─────────────

  const budget =
    _currency === 'MXN'
      ? ANNUAL_BUDGET_MXN
      : (ANNUAL_BUDGET_MXN / safeFxRate);

  // dataset base = USD
  const spent =
    _currency === 'MXN'
      ? (accumulatedSpent * safeFxRate)
      : accumulatedSpent;
    const remaining = budget - spent;

  const usedPct =
    budget > 0
      ? ((spent / budget) * 100)
      : 0;

  const remainingPct =
    budget > 0
      ? ((remaining / budget) * 100)
      : 0;

  const rate =
  typeof _currency !== 'undefined' &&
  _currency === 'MXN'
    ? safeFxRate
    : 1;
  const sym         = typeof _currency !== 'undefined' && _currency === 'MXN' ? 'MX$' : '$';

  // ── Hero KPI ────────────────────────────────────────────────
  const elTotal  = document.getElementById('overview-total');
  const elPeriod = document.getElementById('overview-period');
  const elMeta   = document.getElementById('overview-meta');

  if (elTotal)  elTotal.textContent  = `${sym}${(totalGlobal * rate).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (elPeriod) elPeriod.textContent = totalesHero[0]?.period ? `Periodo: ${totalesHero[0].period}` : '';

  if (elMeta) {
    elMeta.innerHTML = totalesHero.map(o => `
      <div class="meta-row">
        <span class="meta-row-label" style="display:flex;align-items:center;gap:6px;">
          <span style="width:8px;height:8px;border-radius:50%;background:${o.color};display:inline-block;flex-shrink:0;"></span>
          ${o.label}
        </span>
        <span class="meta-row-value">${sym}${(o.cost * rate).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
      </div>
    `).join('');
  }

    // ── Forecast KPI ──────────────────────────────

  const forecastEl =
    document.getElementById('overview-forecast-total');

  const forecastMetaEl =
    document.getElementById('overview-forecast-meta');

  if (forecastEl) {

    forecastEl.textContent =
      `${sym}${(forecastAnnual * rate).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })}`;
  }

  if (forecastMetaEl) {

    forecastMetaEl.innerHTML = `
      Basado en ${currentMonth} meses acumulados ·
      Promedio mensual:
      <strong>
        ${sym}${(avgMonthlySpend * rate).toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        })}
      </strong>
    `;
  }
  // ── Render presupuesto ─────────────────────────

const budgetTotalEl =
  document.getElementById('overview-budget-total');

const budgetConsumedEl =
  document.getElementById('overview-budget-consumed');

const budgetConsumedProgressEl =
  document.getElementById('overview-budget-consumed-progress');

const budgetRemainingEl =
  document.getElementById('overview-budget-remaining');

const budgetProgressEl =
  document.getElementById('overview-budget-progress');

  if (budgetTotalEl) {

    budgetTotalEl.textContent =
      `${sym}${budget.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })}`;
  }
  if (budgetConsumedEl) {

  budgetConsumedEl.textContent =
    `${sym}${spent.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`;
}

if (budgetConsumedProgressEl) {

  budgetConsumedProgressEl.textContent =
    `${usedPct.toFixed(1)}% consumido`;
}
  if (budgetRemainingEl) {

    budgetRemainingEl.textContent =
      `${sym}${remaining.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })}`;
  }

  if (budgetProgressEl) {

    budgetProgressEl.textContent =
      `${remainingPct.toFixed(1)}% restante`;
  }
  // ── Re-render forecast donuts ─────────────────
    renderForecastChart(
      forecastBaseTotal,
      remainingForecast
    );
    renderForecastOrgChart(
      forecastTotalesHero,
      rate,
      sym
    );
// ── Forecast chart ───────────────────────────

const forecastExpand =
  document.getElementById('overview-forecast-expand');

const forecastToggle =
  document.getElementById('overview-forecast-toggle');

if (forecastToggle && !forecastToggle.dataset.bound) {

  forecastToggle.addEventListener('click', () => {

    forecastExpand.classList.toggle('hidden');

    renderForecastChart(
      totalGlobal,
      remainingForecast
    );
    
    const mainLegend =
  document.getElementById('overview-forecast-main-legend');

    if (mainLegend) {

      mainLegend.innerHTML = `
        <div class="overview-forecast-legend-row">

          <span
            class="overview-forecast-legend-dot"
            style="background:rgba(75,75,255,.85)">
          </span>

          <span class="overview-forecast-legend-name">
            Consumido actual
          </span>

          <span class="overview-forecast-legend-value">
            ${sym}${(totalGlobal * rate).toLocaleString('en-US', {
              maximumFractionDigits: 0
            })}
          </span>

        </div>

        <div class="overview-forecast-legend-row">

          <span
            class="overview-forecast-legend-dot"
            style="background:rgba(23,207,119,.85)">
          </span>

          <span class="overview-forecast-legend-name">
            Proyección restante
          </span>

          <span class="overview-forecast-legend-value">
            ${sym}${(remainingForecast * rate).toLocaleString('en-US', {
              maximumFractionDigits: 0
            })}
          </span>

        </div>
      `;
    }

      });

  forecastToggle.dataset.bound = 'true';
}
  // ── Gráfica dona ─────────────────────────────────────────────
  const canvas = document.getElementById('overview-pie');
  if (!canvas) return;

  if (_overviewChart) { _overviewChart.destroy(); _overviewChart = null; }

  if (orgsConDatos.length === 0) {
    canvas.parentElement.innerHTML += '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-family:var(--font-mono);font-size:12px;color:var(--text-3);">Sin datos disponibles aún</div>';
    return;
  }

  const labels = totalesHero.map(o => o.label);
  const values = totalesHero.map(o => o.cost * rate);
  const colors = totalesHero.map(o => o.color);
  const colorsAlpha = colors.map(c => c + 'bb');

  _overviewChart = new Chart(canvas.getContext('2d'), {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data:            values,
        backgroundColor: colorsAlpha,
        borderColor:     colors,
        borderWidth:     2,
        hoverOffset:     10,
      }]
    },
    options: {
      responsive:          true,
      maintainAspectRatio: true,
      cutout:              '62%',
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#ffffff',
          borderColor:     '#d0d5dd',
          borderWidth:     1,
          titleColor:      '#4a5568',
          bodyColor:       '#1a1f2e',
          padding:         12,
          callbacks: {
            label: ctx => {
              const val = ctx.parsed;
              const pct = totalGlobal > 0 ? ((ctx.parsed / (totalGlobal * rate)) * 100).toFixed(1) : 0;
              return ` ${sym}${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}  (${pct}%)`;
            }
          }
        }
      }
    },
    plugins: [{
      // Texto central: total global
      id: 'centerText',
      afterDraw(chart) {
        const { ctx, chartArea: { top, bottom, left, right } } = chart;
        const cx = (left + right) / 2;
        const cy = (top  + bottom) / 2;
        ctx.save();
        ctx.textAlign    = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle    = '#8a9ab0';
        ctx.font         = `500 11px 'Inter', sans-serif`;
        ctx.fillText('Total', cx, cy - 14);
        ctx.fillStyle = '#1a1f2e';
        ctx.font      = `600 18px 'JetBrains Mono', monospace`;
        const label = sym + (totalGlobal * rate).toLocaleString('en-US', { maximumFractionDigits: 0 });
        ctx.fillText(label, cx, cy + 8);
        ctx.restore();
      }
    }]
  });

  // ── Leyenda custom debajo de la dona ─────────────────────────
  const existingLegend = document.getElementById('overview-legend');
  if (existingLegend) existingLegend.remove();

  const legend = document.createElement('div');
  legend.id        = 'overview-legend';
  legend.className = 'overview-legend';

  totalesHero.forEach(o => {
    const pct = totalGlobal > 0 ? ((o.cost / totalGlobal) * 100).toFixed(1) : '0.0';
    const div = document.createElement('div');
    div.className = 'overview-legend-item';
    div.innerHTML = `
      <span class="overview-legend-dot" style="background:${o.color};"></span>
      <span class="overview-legend-label">${o.label}</span>
      <span class="overview-legend-value">${sym}${(o.cost * rate).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
      <span class="overview-legend-pct">${pct}%</span>
    `;
    legend.appendChild(div);
  });

  canvas.parentElement.appendChild(legend);

  // ── Render environment charts below ───────────────────────────
  renderEnvironmentCharts(orgsConDatos, rate, sym);
}
    function renderForecastOrgChart(orgs, rate, sym) {

      const canvas =
        document.getElementById('overview-forecast-org-chart');

      const legend =
        document.getElementById('overview-forecast-org-legend');

      if (!canvas) return;

      if (_forecastOrgChart) {
        _forecastOrgChart.destroy();
        _forecastOrgChart = null;
      }

      const labels =
        orgs.map(o => o.label);


      const currentDate =
        new Date();

      const currentMonth =
        currentDate.getMonth() + 1;

      // usar forecast anual por org
      const values =
        orgs.map(o => {

          const avgMonthly =
            currentMonth > 0
              ? (o.cost / currentMonth)
              : 0;

          const annualForecast =
            avgMonthly * 12;

          return annualForecast * rate;
        });

      const colors =
        orgs.map(o => o.color);

      const colorsAlpha =
        colors.map(c => c + 'bb');

      _forecastOrgChart = new Chart(
        canvas.getContext('2d'),
        {

          type: 'doughnut',

          data: {

            labels,

            datasets: [{

              data: values,

              backgroundColor: colorsAlpha,

              borderColor: colors,

              borderWidth: 2,

              hoverOffset: 10
            }]
          },

          options: {

            maintainAspectRatio: true,
            aspectRatio: 1,

            cutout: '60%',

            plugins: {

              legend: {
                display: false
              },

              tooltip: {

                backgroundColor: '#ffffff',

                borderColor: '#d0d5dd',

                borderWidth: 1,

                titleColor: '#4a5568',

                bodyColor: '#1a1f2e',

                callbacks: {

                  label: ctx => {

                    const val = ctx.parsed;

                    return ` ${sym}${val.toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2
                    })}`;
                  }
                }
              }
            }
          },
          plugins: [{

              id: 'forecastOrgCenterText',

              afterDraw(chart) {

                const {
                  ctx,
                  chartArea: {
                    top,
                    bottom,
                    left,
                    right
                  }
                } = chart;

                const cx =
                  (left + right) / 2;

                const cy =
                  (top + bottom) / 2;

                const total =
                  values.reduce((a, b) => a + b, 0);

                ctx.save();

                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';

                // label
                ctx.fillStyle = '#8a9ab0';

                ctx.font =
                  `500 11px 'Inter', sans-serif`;

                ctx.fillText(
                  'Organizaciones',
                  cx,
                  cy - 12
                );

                // total
                ctx.fillStyle = '#1a1f2e';

                ctx.font =
                  `700 18px 'JetBrains Mono', monospace`;

                ctx.fillText(
                  `${sym}${total.toLocaleString('en-US', {
                    maximumFractionDigits: 0
                  })}`,
                  cx,
                  cy + 10
                );

                ctx.restore();
              }
            }]
        }
      );

      // ── Leyenda custom ─────────────────────

      if (legend) {

        legend.innerHTML = '';
        orgs.forEach(o => {

          const currentDate =
            new Date();

          const currentMonth =
            currentDate.getMonth() + 1;

          const avgMonthly =
            currentMonth > 0
              ? (o.cost / currentMonth)
              : 0;

          const annualForecast =
            avgMonthly * 12;

          const forecastValue =
            annualForecast * rate;

          const div =
            document.createElement('div');

          div.className =
            'overview-forecast-legend-row';

          div.innerHTML = `

            <span
              class="overview-forecast-legend-dot"
              style="background:${o.color}">
            </span>

            <span class="overview-forecast-legend-name">
              ${o.label}
            </span>

            <span class="overview-forecast-legend-value">
              ${sym}${forecastValue.toLocaleString('en-US', {
                maximumFractionDigits: 0
              })}
            </span>
          `;

          legend.appendChild(div);
        });
      }
    }
function renderForecastChart(consumed, projectedRemaining) {

  const canvas =
    document.getElementById('overview-forecast-chart');

  if (!canvas) return;

  // destruir chart previo
  if (_forecastChart) {
    _forecastChart.destroy();
    _forecastChart = null;
  }
  const rate =
    _currency === 'MXN'
      ? _fxRate
      : 1;

  const sym =
    _currency === 'MXN'
      ? 'MX$'
      : '$';
  const consumedValue =
    consumed * rate;

  const projectedValue =
    projectedRemaining * rate;

  _forecastChart = new Chart(
    canvas.getContext('2d'),
    {

      type: 'doughnut',

      data: {

        labels: [
          'Consumido actual',
          'Proyección restante'
        ],

        datasets: [{

          data: [
            consumedValue,
            projectedValue
          ],

          backgroundColor: [
            'rgba(75,75,255,.65)',
            'rgba(23,207,119,.55)'
          ],

          borderColor: [
            'rgba(75,75,255,1)',
            'rgba(23,207,119,1)'
          ],

          borderWidth: 2,
          hoverOffset: 10
        }]
      },

      options: {

        responsive: true,
        maintainAspectRatio: false,
        cutout: '60%',

        plugins: {

          legend: {

            display: false,

            labels: {

              color: '#4a5568',

              font: {
                family: 'Inter',
                size: 11
              },

              padding: 18
            }
          },

          tooltip: {

            backgroundColor: '#ffffff',
            borderColor: '#d0d5dd',
            borderWidth: 1,

            titleColor: '#4a5568',
            bodyColor: '#1a1f2e',

            callbacks: {

              label: ctx => {

                const val = ctx.parsed;

                return ` ${sym}${val.toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2
                })}`;
              }
            }
          }
        }
      },

      plugins: [{

        id: 'forecastCenterText',

        afterDraw(chart) {

          const {
            ctx,
            chartArea: {
              top,
              bottom,
              left,
              right
            }
          } = chart;

          const cx =
            (left + right) / 2;

          const cy =
            (top + bottom) / 2;

          ctx.save();

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';

          // label
          ctx.fillStyle = '#8a9ab0';

          ctx.font =
            `500 11px 'Inter', sans-serif`;

          ctx.fillText(
            'Forecast',
            cx,
            cy - 12
          );

          // total
          ctx.fillStyle = '#1a1f2e';

          ctx.font =
            `700 18px 'JetBrains Mono', monospace`;

          ctx.fillText(
            `${sym}${(consumedValue + projectedValue).toLocaleString('en-US', {
              maximumFractionDigits: 0
            })}`,
            cx,
            cy + 10
          );

          ctx.restore();
        }
      }]
    }
  );
}

// ══════════════════════════════════════════════════════════════
//  ENVIRONMENT CHARTS — Distribución por ambiente
//  Para cada org, agrupa cuentas por ambiente (environments.js)
//  y renderiza una dona comparativa.
// ══════════════════════════════════════════════════════════════
const _envAccordionState = {};
const _envCharts = {};

function renderEnvironmentCharts(orgsConDatos, rate, sym) {
  const container = document.getElementById('overview-env-section');
  if (!container) return;

  // Destruir charts previos
  Object.keys(_envCharts).forEach(id => {
    if (_envCharts[id]) { _envCharts[id].destroy(); delete _envCharts[id]; }
  });
  container.innerHTML = '';

  if (orgsConDatos.length === 0) {
    container.innerHTML = `<div style="font-family:var(--font-mono);font-size:12px;color:var(--text-3);padding:24px 0;">Sin datos disponibles aún</div>`;
    return;
  }

  // ENV_KEYS define el orden de aparición en leyenda y dona
  const ENV_KEYS = ['production', 'goldencopy', 'QA', 'development','admin', 'seguridad','other'];

  orgsConDatos.forEach(({ org, data }) => {
    const cuentas = data?.monthly?.cuentas || data?.weekly?.cuentas || {};
    const meses   = data?.monthly?.meses   || data?.weekly?.meses   || [];

    // ── Sumar costos por ambiente ─────────────────────────────
    const envTotals = {};
    ENV_KEYS.forEach(k => { envTotals[k] = 0; });

    Object.entries(cuentas).forEach(([nombre, cuentaData]) => {

      const env = (typeof getAccountEnvironment === 'function')
        ? getAccountEnvironment(nombre)
        : 'other';

      let total = 0;

      if (cuentaData?.mensual) {

        // ── Histórico completo
        if (_overviewSelectedMonth === 'ALL') {

          meses.forEach(m => {
            total += cuentaData.mensual[m] || 0;
          });
        }

      
        else {

          total += cuentaData.mensual[_overviewSelectedMonth] || 0;
        }
      }

      if (envTotals[env] === undefined) {
        envTotals[env] = 0;
      }

      envTotals[env] += total;
    });

    const totalOrg    = Object.values(envTotals).reduce((s, v) => s + v, 0);
    const presentEnvs = ENV_KEYS.filter(k => envTotals[k] > 0);

    // ── Agrupar cuentas por ambiente para el acordeón ─────────
    const cuentasPorEnv = {};
    ENV_KEYS.forEach(k => { cuentasPorEnv[k] = []; });
    Object.entries(cuentas).forEach(([nombre, cuentaData]) => {
      const env = (typeof getAccountEnvironment === 'function')
        ? getAccountEnvironment(nombre) : 'other';
      let total = 0;
      if (cuentaData?.mensual) {
        if (_overviewSelectedMonth === 'ALL') {
          meses.forEach(m => { total += cuentaData.mensual[m] || 0; });
        } else {
          total += cuentaData.mensual[_overviewSelectedMonth] || 0;
        }
      }
      if (!cuentasPorEnv[env]) cuentasPorEnv[env] = [];
      cuentasPorEnv[env].push({ nombre, total });
    });

    // ── Bloque HTML por org ───────────────────────────────────
    const block = document.createElement('div');
    block.className = 'env-org-block';
    block.innerHTML = `
      <div class="env-org-label">
        <span class="env-org-label-prefix">Distribución por ambiente</span>
        <span class="env-org-label-sep">·</span>
        <span class="env-org-label-name" style="color:${org.color}">${org.label}</span>
      </div>
      <div class="env-chart-inner">
        <div class="env-canvas-wrap"><canvas id="env-chart-${org.id}"></canvas></div>
        <div class="env-legend" id="env-legend-${org.id}"></div>
      </div>
    `;
    container.appendChild(block);

    // ── Leyenda con acordeón ──────────────────────────────────
    const legendEl = document.getElementById(`env-legend-${org.id}`);

    if (presentEnvs.length === 0) {
      legendEl.innerHTML = `<div style="font-family:var(--font-mono);font-size:11px;color:var(--text-3);">Sin cuentas asignadas</div>`;
      return;
    }

    presentEnvs.forEach(envKey => {
      const meta = (typeof ENVIRONMENT_META !== 'undefined' && ENVIRONMENT_META[envKey])
        ? ENVIRONMENT_META[envKey]
        : { label: envKey, color: '#8a9ab0', colorAlpha: '#6b7280bb' };
      const cost       = envTotals[envKey] * rate;
      const pct        = totalOrg > 0 ? ((envTotals[envKey] / totalOrg) * 100).toFixed(1) : '0.0';
      const subcuentas = (cuentasPorEnv[envKey] || []).sort((a, b) => b.total - a.total);

      const item = document.createElement('div');
      item.className = 'env-legend-item';

      // Fila principal clickeable
      const row = document.createElement('div');
      row.className = 'env-legend-row';
      row.innerHTML = `
        <span class="env-legend-dot" style="background:${meta.color};"></span>
        <span class="env-legend-label">${meta.label}</span>
        <span class="env-legend-value">${sym}${cost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
        <span class="env-legend-pct">${pct}%</span>
        <span class="env-legend-chevron">&#x25BC;</span>
      `;

      // Subcuentas colapsadas
      const subList = document.createElement('div');
      subList.className = 'env-legend-sublist';
      subcuentas.forEach(c => {
        const subCost = c.total * rate;
        const subPct  = envTotals[envKey] > 0 ? ((c.total / envTotals[envKey]) * 100).toFixed(1) : '0.0';
        const subRow  = document.createElement('div');
        subRow.className = 'env-legend-subitem';
        subRow.innerHTML = `
          <span class="env-legend-subitem-name">${c.nombre}</span>
          <span class="env-legend-subitem-value">${sym}${subCost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          <span class="env-legend-subitem-pct">${subPct}%</span>
        `;
        subList.appendChild(subRow);
      });

      const accordionKey = `${org.id}-${envKey}`;

      // Restaurar estado previo
      if (_envAccordionState[accordionKey]) {
        item.classList.add('expanded');
      }

      row.addEventListener('click', () => {

        const isExpanded =
          item.classList.toggle('expanded');

        _envAccordionState[accordionKey] =
          isExpanded;
      });

      item.appendChild(row);
      item.appendChild(subList);
      legendEl.appendChild(item);
    });

    // ── Dona ──────────────────────────────────────────────────
    const canvas      = document.getElementById(`env-chart-${org.id}`);
    const chartLabels = presentEnvs.map(k => (ENVIRONMENT_META?.[k]?.label || k));
    const chartValues = presentEnvs.map(k => envTotals[k] * rate);
    const chartColors = presentEnvs.map(k => ENVIRONMENT_META?.[k]?.color     || '#8a9ab0');
    const chartAlpha  = presentEnvs.map(k => ENVIRONMENT_META?.[k]?.colorAlpha || '#6b7280bb');
    const totalDisplay = totalOrg * rate;

    _envCharts[org.id] = new Chart(canvas.getContext('2d'), {
      type: 'doughnut',
      data: {
        labels: chartLabels,
        datasets: [{
          data:            chartValues,
          backgroundColor: chartAlpha,
          borderColor:     chartColors,
          borderWidth:     2,
          hoverOffset:     8,
        }]
      },
      options: {
        responsive:          true,
        maintainAspectRatio: true,
        cutout:              '60%',
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#ffffff',
            borderColor:     '#d0d5dd',
            borderWidth:     1,
            titleColor:      '#4a5568',
            bodyColor:       '#1a1f2e',
            padding:         12,
            callbacks: {
              label: ctx => {
                const val = ctx.parsed;
                const pct = totalDisplay > 0 ? ((val / totalDisplay) * 100).toFixed(1) : 0;
                return ` ${sym}${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}  (${pct}%)`;
              }
            }
          }
        }
      },
      plugins: [{
        id: `centerText-${org.id}`,
        afterDraw(chart) {
          const { ctx, chartArea: { top, bottom, left, right } } = chart;
          const cx = (left + right) / 2;
          const cy = (top  + bottom) / 2;
          ctx.save();
          ctx.textAlign    = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle    = '#8a9ab0';
          ctx.font         = `500 10px 'Inter', sans-serif`;
          ctx.fillText('Total', cx, cy - 12);
          ctx.fillStyle = '#1a1f2e';
          ctx.font      = `600 14px 'JetBrains Mono', monospace`;
          ctx.fillText(sym + totalDisplay.toLocaleString('en-US', { maximumFractionDigits: 0 }), cx, cy + 8);
          ctx.restore();
        }
      }]
    });
  });
}

// ══════════════════════════════════════════════════════════════
//  HISTÓRICO DRAWER
//  Lee dataset.kpi[granularidad].historico (array de snapshots)
//  y renderiza una lista de pares colapsables con desglose por
//  cuenta + impuestos. Respeta _currency / _fxRate en tiempo real.
// ══════════════════════════════════════════════════════════════

function initHistoricoDrawer() {

  const overlay   = document.getElementById('hist-overlay');
  const drawer    = document.getElementById('hist-drawer');
  const btnAbrir  = document.getElementById('btn-abrir-historico');
  const btnCerrar = document.getElementById('hist-drawer-close');
  const body      = document.getElementById('hist-drawer-body');
  const subtitle  = document.getElementById('hist-drawer-subtitle');

  if (!overlay || !drawer || !btnAbrir) return;

  // ── Abrir / cerrar ──────────────────────────────────────────
  function openDrawer() {
    renderHistoricoDrawer();
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeDrawer() {
    overlay.classList.remove('open');
    drawer.classList.remove('expanded');
    document.body.style.overflow = '';
  }

  btnAbrir.addEventListener('click', openDrawer);
  btnCerrar.addEventListener('click', closeDrawer);
  overlay.addEventListener('click', e => {
    if (e.target === overlay) closeDrawer();
  });

  // Cerrar con Escape
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && overlay.classList.contains('open')) closeDrawer();
  });

  // ── Render del contenido ────────────────────────────────────
  // Se llama también cuando cambia divisa (desde fuera via window.refreshHistoricoDrawer)
  function renderHistoricoDrawer() {

    // granularidad viene del scope de app.js (variable global)
    const gran = (typeof granularidad !== 'undefined') ? granularidad : 'monthly';

    // dataset también es global (app.js)
    const historico = dataset?.kpi?.[gran]?.historico;

    // Subtitle dinámico
    const labelGran = gran === 'monthly' ? 'Mensual' : 'Semanal';
    if (subtitle) subtitle.textContent = `${labelGran} · ${historico ? historico.length : 0} comparaciones`;

    if (!historico || historico.length === 0) {
      body.innerHTML = `<div class="hist-empty">Sin datos históricos disponibles</div>`;
      return;
    }

    body.innerHTML = '';

    historico.forEach((snap, idx) => {
      const row = document.createElement('div');
      row.className = 'hist-row';
      row.dataset.idx = idx;

      const { actual_period, previous_period, actual_cost, difference, percent, por_cuenta } = snap;

      const signo = difference >= 0 ? '+' : '';
      const cls   = difference > 0 ? 'up' : difference < 0 ? 'down' : 'flat';
      const arrow = difference > 0 ? '↑' : difference < 0 ? '↓' : '→';

      // ── Cabecera del par ──────────────────────────────────
      const header = document.createElement('div');
      header.className = 'hist-row-header';
      header.innerHTML = `
        <div class="hist-row-periods">
          <div class="hist-row-label">${actual_period}</div>
          <div class="hist-row-sublabel">vs ${previous_period}</div>
        </div>
        <div class="hist-row-kpi">
          <div class="hist-row-cost">${$sym()}${$fmt(actual_cost)}</div>
          <div class="hist-row-delta ${cls}">${arrow} ${signo}${$sym()}${$fmt(Math.abs(difference))} (${signo}${percent.toFixed(1)}%)</div>
        </div>
        <div class="hist-row-chevron">▼</div>
      `;

      // ── Detalle por cuenta ────────────────────────────────
      const detail = document.createElement('div');
      detail.className = 'hist-row-detail';
      detail.innerHTML = buildCuentasTable(por_cuenta, actual_period, previous_period);

      // Toggle expand/collapse
      header.addEventListener('click', () => {
        const isOpen = row.classList.contains('expanded');
        // Colapsar todos los demás
        body.querySelectorAll('.hist-row.expanded').forEach(r => r.classList.remove('expanded'));
        if (!isOpen) row.classList.add('expanded');
      });

      row.appendChild(header);
      row.appendChild(detail);
      body.appendChild(row);
    });
  }

  // ── Tabla interna de cuentas para un snapshot ───────────────
  function buildCuentasTable(por_cuenta, actual_period, previous_period) {
    if (!por_cuenta || Object.keys(por_cuenta).length === 0) {
      return `<div style="padding:16px 24px; font-family:var(--font-mono); font-size:11px; color:var(--text-3);">Sin desglose disponible</div>`;
    }

    let rows = '';

    // Ordenar cuentas de mayor a menor costo actual
    const sorted = Object.entries(por_cuenta).sort((a, b) => b[1].actual_cost - a[1].actual_cost);

    sorted.forEach(([nombre, ck]) => {
      const { actual_cost, previous_cost, difference, percent,
              tax_actual, tax_anterior, tax_difference, tax_percent } = ck;

      const signo    = difference >= 0 ? '+' : '';
      const cls      = difference > 0 ? 'up' : difference < 0 ? 'down' : 'flat';
      const arrow    = difference > 0 ? '↑' : difference < 0 ? '↓' : '→';

      const taxSigno = tax_difference >= 0 ? '+' : '';
      const taxCls   = tax_difference > 0 ? 'up' : tax_difference < 0 ? 'down' : 'flat';
      const taxArrow = tax_difference > 0 ? '↑' : tax_difference < 0 ? '↓' : '→';

      rows += `
        <tr>
          <td>${nombre}</td>
          <td>${$sym()}${$fmt(actual_cost)}</td>
          <td class="hist-cell-delta ${cls}">${arrow} ${signo}${$sym()}${$fmt(Math.abs(difference))}<br><span style="opacity:.7;">(${signo}${percent.toFixed(1)}%)</span></td>
          <td class="hist-cell-tax">${$sym()}${$fmt(tax_actual)}</td>
          <td class="hist-cell-delta ${taxCls}">${taxArrow} ${taxSigno}${$sym()}${$fmt(Math.abs(tax_difference))}<br><span style="opacity:.7;">(${taxSigno}${(tax_percent || 0).toFixed(1)}%)</span></td>
        </tr>
      `;
    });

    return `
      <div class="hist-detail-table-wrap">
        <table class="hist-detail-table">
          <thead>
            <tr>
              <th style="text-align:left;">Cuenta</th>
              <th>${actual_period}</th>
              <th>Variación</th>
              <th>Impuesto</th>
              <th>Δ Impuesto</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  // ── API pública: re-renderizar sin cerrar el drawer ─────────
  // Llamada desde reRender() en app.js cuando cambia granularidad o divisa
  window.refreshHistoricoDrawer = function() {
    if (overlay.classList.contains('open')) renderHistoricoDrawer();
  };
}