-- Esquema del inventario de M.A.R.E.A.
-- Se aplica una vez por entorno: marea (producción) y marea-beta.

CREATE TABLE IF NOT EXISTS titulos (
  id            TEXT PRIMARY KEY,
  titulo        TEXT NOT NULL,
  titulo_norm   TEXT NOT NULL UNIQUE,
  autor         TEXT NOT NULL DEFAULT '',
  coleccion     TEXT NOT NULL DEFAULT 'historia'
                CHECK (coleccion IN ('historia', 'praxis', 'otros')),
  paginas       INTEGER,
  sinopsis      TEXT NOT NULL DEFAULT '',
  archivo       TEXT,
  precio        INTEGER NOT NULL DEFAULT 1000 CHECK (precio >= 0),
  stock         INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  impreso       INTEGER NOT NULL DEFAULT 1 CHECK (impreso IN (0, 1)),
  publicado     INTEGER NOT NULL DEFAULT 0 CHECK (publicado IN (0, 1)),
  destacado     INTEGER NOT NULL DEFAULT 0 CHECK (destacado IN (0, 1)),
  orden         INTEGER NOT NULL DEFAULT 0,
  vendidos_base INTEGER NOT NULL DEFAULT 0 CHECK (vendidos_base >= 0),
  notas         TEXT NOT NULL DEFAULT '',
  creado_en     TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_titulos_publicado ON titulos (publicado, orden);
CREATE INDEX IF NOT EXISTS idx_titulos_coleccion ON titulos (coleccion);

-- Historial simple de cambios de stock. No se muestra en la web.
CREATE TABLE IF NOT EXISTS movimientos (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  titulo_id TEXT NOT NULL REFERENCES titulos (id) ON DELETE CASCADE,
  delta     INTEGER NOT NULL,
  motivo    TEXT NOT NULL DEFAULT 'ajuste',
  nota      TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_movimientos_titulo
  ON movimientos (titulo_id, creado_en DESC);

-- Límite de intentos de login por IP.
CREATE TABLE IF NOT EXISTS login_intentos (
  ip       TEXT PRIMARY KEY,
  intentos INTEGER NOT NULL DEFAULT 0,
  ultimo   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS config (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);

INSERT OR IGNORE INTO config (clave, valor) VALUES
  ('precio_defecto', '1000'),
  ('umbral_stock_bajo', '2'),
  ('correo_pedidos', 'contacto-marea@riseup.net');
