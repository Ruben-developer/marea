/**
 * Inventario de M.A.R.E.A. en un Durable Object con SQLite.
 *
 * Un solo objeto global guarda los títulos, el stock y los intentos de login.
 * La API del admin habla con este objeto mediante un adaptador que imita a D1,
 * de modo que las consultas siguen siendo SQL relacional.
 */

import { DurableObject } from 'cloudflare:workers';

import { SEED } from './seed.js';

function definicionTitulos(nombre, ifNotExists = true) {
  return `CREATE TABLE ${ifNotExists ? 'IF NOT EXISTS ' : ''}${nombre} (
    id            TEXT PRIMARY KEY,
    titulo        TEXT NOT NULL,
    titulo_norm   TEXT NOT NULL UNIQUE,
    autor         TEXT NOT NULL DEFAULT '',
    coleccion     TEXT NOT NULL DEFAULT 'historia'
                  CHECK (coleccion IN ('historia', 'praxis', 'hacktivismo', 'otros')),
    paginas       INTEGER,
    sinopsis      TEXT NOT NULL DEFAULT '',
    archivo       TEXT,
    precio        INTEGER NOT NULL DEFAULT 1000 CHECK (precio >= 0),
    stock         INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    impreso       INTEGER NOT NULL DEFAULT 1 CHECK (impreso IN (0, 1)),
    publicado     INTEGER NOT NULL DEFAULT 0 CHECK (publicado IN (0, 1)),
    destacado     INTEGER NOT NULL DEFAULT 0 CHECK (destacado IN (0, 1)),
    nuevo         INTEGER NOT NULL DEFAULT 0 CHECK (nuevo IN (0, 1)),
    orden         INTEGER NOT NULL DEFAULT 0,
    vendidos_base INTEGER NOT NULL DEFAULT 0 CHECK (vendidos_base >= 0),
    notas         TEXT NOT NULL DEFAULT '',
    creado_en     TEXT NOT NULL DEFAULT (datetime('now')),
    actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
  )`;
}

const ESQUEMA = [
  definicionTitulos('titulos'),
  'CREATE INDEX IF NOT EXISTS idx_titulos_publicado ON titulos (publicado, orden)',
  'CREATE INDEX IF NOT EXISTS idx_titulos_coleccion ON titulos (coleccion)',
  `CREATE TABLE IF NOT EXISTS movimientos (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    titulo_id TEXT NOT NULL REFERENCES titulos (id) ON DELETE CASCADE,
    delta     INTEGER NOT NULL,
    motivo    TEXT NOT NULL DEFAULT 'ajuste',
    nota      TEXT NOT NULL DEFAULT '',
    creado_en TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_movimientos_titulo
    ON movimientos (titulo_id, creado_en DESC)`,
  `CREATE TABLE IF NOT EXISTS login_intentos (
    ip       TEXT PRIMARY KEY,
    intentos INTEGER NOT NULL DEFAULT 0,
    ultimo   TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS config (
    clave TEXT PRIMARY KEY,
    valor TEXT NOT NULL
  )`,
];

const COLS_SEMILLA = [
  'id', 'titulo', 'titulo_norm', 'autor', 'coleccion', 'paginas', 'sinopsis',
  'archivo', 'precio', 'stock', 'impreso', 'publicado', 'destacado', 'nuevo',
  'orden', 'vendidos_base', 'notas',
];

export class Inventario extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.storage = ctx.storage;
    this.sql = ctx.storage.sql;
    ctx.blockConcurrencyWhile(async () => {
      for (const sql of ESQUEMA) this.sql.exec(sql);
      const columnas = this.sql.exec('PRAGMA table_info(titulos)').toArray().map((c) => c.name);
      if (!columnas.includes('nuevo')) {
        this.sql.exec('ALTER TABLE titulos ADD COLUMN nuevo INTEGER NOT NULL DEFAULT 0');
      }
      this.migrarHacktivismo();
      this.sql.exec(
        "INSERT OR IGNORE INTO config (clave, valor) VALUES ('precio_defecto', '1000')",
      );
      this.sql.exec(
        "INSERT OR IGNORE INTO config (clave, valor) VALUES ('umbral_stock_bajo', '2')",
      );
      this.sql.exec(
        "INSERT OR IGNORE INTO config (clave, valor) VALUES ('correo_pedidos', 'contacto-marea@riseup.net')",
      );
      const { n } = this.sql.exec('SELECT COUNT(*) AS n FROM titulos').one();
      if (n === 0) this.sembrar();
    });
  }

  /** La colección Hacktivismo exige ampliar el CHECK de titulos.coleccion.
      SQLite no permite modificar un CHECK: se reconstruye la tabla conservando
      los datos, los índices y los movimientos. También migra los títulos que
      estaban en «otros» (los dos cuadernillos de Hackratas). */
  migrarHacktivismo() {
    const fila = this.sql.exec(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'titulos'",
    ).toArray()[0];
    const definicion = (fila && fila.sql) || '';
    if (!definicion.includes("'hacktivismo'")) {
      const columnas = this.sql.exec('PRAGMA table_info(titulos)').toArray().map((c) => c.name);
      const lista = columnas.join(', ');
      const movimientos = this.sql.exec('SELECT * FROM movimientos').toArray();
      let fkApagadas = false;
      try {
        this.sql.exec('PRAGMA foreign_keys = OFF');
        fkApagadas = true;
      } catch {
        // Si el motor no permite desactivar las claves foráneas, se restauran
        // los movimientos desde la copia en memoria tras reconstruir.
      }
      try {
        this.storage.transactionSync(() => {
          this.sql.exec('DROP TABLE IF EXISTS titulos_nuevo');
          this.sql.exec(definicionTitulos('titulos_nuevo', false));
          this.sql.exec(`INSERT INTO titulos_nuevo (${lista}) SELECT ${lista} FROM titulos`);
          this.sql.exec('DROP TABLE titulos');
          this.sql.exec('ALTER TABLE titulos_nuevo RENAME TO titulos');
          this.sql.exec('CREATE INDEX IF NOT EXISTS idx_titulos_publicado ON titulos (publicado, orden)');
          this.sql.exec('CREATE INDEX IF NOT EXISTS idx_titulos_coleccion ON titulos (coleccion)');
          const quedan = this.sql.exec('SELECT COUNT(*) AS n FROM movimientos').one().n;
          if (quedan !== movimientos.length) {
            this.sql.exec('DELETE FROM movimientos');
            for (const m of movimientos) {
              this.sql.exec(
                'INSERT INTO movimientos (id, titulo_id, delta, motivo, nota, creado_en) VALUES (?, ?, ?, ?, ?, ?)',
                m.id, m.titulo_id, m.delta, m.motivo, m.nota, m.creado_en,
              );
            }
          }
        });
      } finally {
        if (fkApagadas) {
          try { this.sql.exec('PRAGMA foreign_keys = ON'); } catch {}
        }
      }
    }
    this.sql.exec("UPDATE titulos SET coleccion = 'hacktivismo' WHERE coleccion = 'otros'");
  }

  sembrar() {
    const marca = COLS_SEMILLA.map(() => '?').join(', ');
    const sql = `INSERT OR IGNORE INTO titulos (${COLS_SEMILLA.join(', ')}) VALUES (${marca})`;
    this.storage.transactionSync(() => {
      for (const fila of SEED) {
        this.sql.exec(sql, ...COLS_SEMILLA.map((c) => fila[c] ?? null));
      }
    });
  }

  /** Devuelve todas las filas de una consulta. */
  query(sql, params = []) {
    return this.sql.exec(sql, ...params).toArray();
  }

  /** Ejecuta una escritura y devuelve cuántas filas cambió. */
  run(sql, params = []) {
    const cursor = this.sql.exec(sql, ...params);
    return { changes: cursor.rowsWritten };
  }

  /** Ejecuta un lote de escrituras en una sola transacción. */
  batch(items) {
    const salida = [];
    this.storage.transactionSync(() => {
      for (const item of items) {
        const cursor = this.sql.exec(item.sql, ...(item.params || []));
        salida.push({ changes: cursor.rowsWritten });
      }
    });
    return salida;
  }
}
