// ══════════════════════════════════════════════════════════════
//  csv-export.js  —  Dashboard Financiero
//  Genera y dispara descargas CSV desde los datos en memoria.
//  Depende de las globals: _currency, _fxRate  (definidas en charts.js)
// ══════════════════════════════════════════════════════════════

// ── Utilidades internas ────────────────────────────────────────

function _slug(str) {
  return str
    .toUpperCase()
    .replace(/[^A-Z0-9_\-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function _csvVal(v) {
  const rate = (typeof _currency !== 'undefined' && _currency === 'MXN')
    ? (typeof _fxRate !== 'undefined' ? _fxRate : 1)
    : 1;
  return (Number(v || 0) * rate).toFixed(2);
}

function _metaHeader(granularidad) {
  const sym  = typeof _currency !== 'undefined' ? _currency : 'USD';
  const rate = typeof _fxRate   !== 'undefined' ? _fxRate   : 1;
  const gran = (granularidad || 'monthly').toUpperCase();
  const fx   = sym === 'MXN' ? ` (tipo de cambio: ${rate.toFixed(4)})` : '';
  return [
    `# Granularidad: ${gran} | Divisa: ${sym}${fx}`,
    `# Exportado: ${new Date().toLocaleString('es-MX')}`,
    ''
  ];
}

function _download(filename, lines) {
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function _quote(str) {
  return `"${String(str).replace(/"/g, '""')}"`;
}

// ── Export: Servicios de una cuenta ───────────────────────────
//  Genera: PROD-IONBANCO-MONTHLY-USD.csv
//  Columnas: Servicio | <periodo>... | Total

function exportServiciosCSV(nombreCuenta, meses, servicios, granularidad) {
  const sym  = typeof _currency !== 'undefined' ? _currency : 'USD';
  const gran = (granularidad || 'monthly').toUpperCase();
  const slug = _slug(nombreCuenta);
  const filename = `${slug}-${gran}-${sym}.csv`;

  const serviciosArray = Object.keys(servicios).map(s => {
    let total = 0;
    const row = {};
    meses.forEach(mes => {
      const v = Number(servicios[s][mes] || 0);
      row[mes] = v;
      total   += v;
    });
    row['__total__'] = total;
    return { nombre: s, row };
  }).sort((a, b) => b.row['__total__'] - a.row['__total__']);

  const cols   = ['Servicio', ...meses, 'Total'];
  const header = cols.map(_quote).join(',');

  const rows = serviciosArray.map(({ nombre, row }) => [
    _quote(nombre),
    ...meses.map(m => _csvVal(row[m])),
    _csvVal(row['__total__'])
  ].join(','));

  _download(filename, [
    `# Cuenta: ${nombreCuenta}`,
    ..._metaHeader(granularidad),
    header,
    ...rows
  ]);
}

// ── Export: Resumen de todas las cuentas ──────────────────────
//  Genera: CUENTAS-MONTHLY-USD.csv
//  Columnas: Cuenta | <periodo>... | Total

function exportCuentasCSV(meses, cuentas, granularidad) {
  const sym  = typeof _currency !== 'undefined' ? _currency : 'USD';
  const gran = (granularidad || 'monthly').toUpperCase();
  const filename = `CUENTAS-${gran}-${sym}.csv`;

  const cuentasArray = Object.keys(cuentas).map(nombre => {
    let total = 0;
    const row = {};
    meses.forEach(mes => {
      const v = Number(cuentas[nombre].mensual[mes] || 0);
      row[mes] = v;
      total   += v;
    });
    row['__total__'] = total;
    return { nombre, row };
  }).sort((a, b) => b.row['__total__'] - a.row['__total__']);

  const cols   = ['Cuenta', ...meses, 'Total'];
  const header = cols.map(_quote).join(',');

  const rows = cuentasArray.map(({ nombre, row }) => [
    _quote(nombre),
    ...meses.map(m => _csvVal(row[m])),
    _csvVal(row['__total__'])
  ].join(','));

  _download(filename, [
    `# Reporte de costos por cuenta`,
    ..._metaHeader(granularidad),
    header,
    ...rows
  ]);
}