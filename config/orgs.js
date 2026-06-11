// ── config/orgs.js ─────────────────────────────────────────────
// Configuración de organizaciones — entorno LOCAL.
// Los datos se leen directamente de archivos JSON locales.
// En producción: cambiar `dataFile` por `endpoint` con auth.
// ───────────────────────────────────────────────────────────────



const ORGS = [
  {
    id:       'sofom',
    label:    'SOFOM',
    sublabel: 'Infraestructura Cloud · AWS',
    endpoint: CONFIG.API_SOFOM_ENDPOINT,
    forecastEndpoint: CONFIG.API_SOFOM_FORECAST_ENDPOINT,
    color:    '#4B4BFF',              // gold
  },
  {
    id:       'ion',
    label:    'ION Banco',
    sublabel: 'Infraestructura Cloud · AWS',
    endpoint: CONFIG.API_ION_ENDPOINT,
    forecastEndpoint: CONFIG.API_ION_FORECAST_ENDPOINT,
    color:    '#E9D453',                // steel blue
  }
];

// Org activa por defecto
let activeOrgId = ORGS[0].id;

function getActiveOrg() {
  return ORGS.find(o => o.id === activeOrgId);
}



















