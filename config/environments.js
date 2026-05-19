// ── config/environments.js ────────────────────────────────────
//
//  Define aquí a qué ambiente pertenece cada cuenta AWS.
//  Agrega o modifica entradas según tu infraestructura real.
//
//  Estructura:
//    ACCOUNT_ENVIRONMENTS = {
//      "Nombre exacto de la cuenta": "production" | "QA" | "development"
//    }
//
// 
// ─────────────────────────────────────────────────────────────

const ACCOUNT_ENVIRONMENTS = {

  // ── Producción ──────────────────────────────────────────────
  "PROD-IONBANCO":               "production",
  "PROD-TRANSACT":               "production",
  "PROD-INFINITY":               "production",
  "CONEXION-IONBANCO":           "production",
  "ION":                         "production",
  "ION-SandBox":                 "production",
  "sandbox-infinity":            "production",
  "infinity-prod":               "production",

  //Golden copy (ION- BANCO)
  "RESPALDOS-IONBANCO":         "goldencopy",
  // ── QA ─────────────────────────────────────────────────
  "QA-IONBANCO":    "QA",
  "QA-payments":    "QA",
  "infinity-cert":  "QA",
  "QA-TRANSACT": "QA",

  // ── Desarrollo ──────────────────────────────────────────────
  "DEV-IONBANCO":        "development",
  "dev-sandbox":         "development",
  "ION-Dev":             "development",
  // ---Administrator---------------------------------------------
  "ION-Master":         "admin",
  "CONEXION-IONBANCO":  "admin",
  "Master ionbanco":    "admin",
  "Identidad":          "admin",
  "043309360543":       "admin",
  "ALMACENAMIENTO-IONBANCO": "admin",
  //----Seguridad------------------------------------------------
  "ION-Seguridad":      "seguridad",
  "SEGURIDAD-IONBANCO": "seguridad",


};

// ── Paleta y etiquetas por ambiente ────────────────────────────

const ENVIRONMENT_META = {
  production:  { label: "Producción",   color: "#4e9eff", colorAlpha: "#4e9effbb" },
  QA:          { label: "QA",           color: "#f5a623", colorAlpha: "#f5a623bb" },
  development: { label: "Dev",          color: "#3ecf8e", colorAlpha: "#3ecf8ebb" },
  other:       { label: "Otros",        color: "#6b7280", colorAlpha: "#6b7280bb" },
  goldencopy:  { label: "Golden Copy",  color: "rgb(184, 162, 40)", colorAlpha: "rgb(110, 99, 32)"},
  admin:       {label:  "Admin",        color:"rgb(184, 40, 40)", colorAlpha:"rgb(231, 64, 64)"},
  seguridad:   {label:   "Seguridad",            color:"rgb(50, 32, 148)", colorAlpha:"rgb(59, 56, 226)"}
};


function getAccountEnvironment(accountName) {
  return ACCOUNT_ENVIRONMENTS[accountName] || "other";
}