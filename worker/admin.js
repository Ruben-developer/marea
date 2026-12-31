/**
 * Admin de inventario de M.A.R.E.A.
 *
 * - /admin            página privada (login + tabla)
 * - /api/catalogo     catálogo público, solo títulos publicados
 * - /api/admin/*      API privada con cookie de sesión firmada
 *
 * La clave es el secreto ADMIN_TOKEN (el mismo del contador de descargas).
 * No se guarda en el cliente: se cambia por una cookie HttpOnly firmada con
 * HMAC-SHA256 y válida por 8 horas.
 */

const COOKIE = 'marea_admin';
const SESSION_SECONDS = 8 * 60 * 60;
const MAX_INTENTOS = 5;
const VENTANA_MIN = 10;
const COLS = [
  'id', 'titulo', 'titulo_norm', 'autor', 'coleccion', 'paginas', 'sinopsis',
  'archivo', 'precio', 'stock', 'impreso', 'publicado', 'destacado', 'nuevo',
  'orden', 'vendidos_base', 'notas', 'creado_en', 'actualizado_en',
];
const CAMPOS_EDITABLES = [
  'titulo', 'autor', 'coleccion', 'paginas', 'sinopsis', 'archivo', 'precio',
  'stock', 'impreso', 'publicado', 'destacado', 'nuevo', 'orden', 'notas', 'vendidos_base',
];
const COLECCIONES = ['historia', 'praxis', 'hacktivismo'];

/* Adaptador mínimo con la forma de D1 sobre el Durable Object Inventario.
   Así las consultas del admin siguen siendo SQL y no cambian. */
class Sentencia {
  constructor(stub, sql, params = []) {
    this.stub = stub;
    this.sql = sql;
    this.params = params;
  }

  bind(...params) {
    return new Sentencia(this.stub, this.sql, params);
  }

  async first() {
    const filas = await this.stub.query(this.sql, this.params);
    return filas.length ? filas[0] : null;
  }

  async all() {
    return { results: await this.stub.query(this.sql, this.params) };
  }

  async run() {
    const r = await this.stub.run(this.sql, this.params);
    return { meta: { changes: r.changes } };
  }
}

function baseDe(env) {
  if (!env.INVENTARIO) return null;
  const stub = env.INVENTARIO.get(env.INVENTARIO.idFromName('marea'));
  return {
    prepare: (sql) => new Sentencia(stub, sql),
    batch: (items) => stub.batch(items.map((s) => ({ sql: s.sql, params: s.params }))),
  };
}

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
      ...extra,
    },
  });
}

function error(message, status = 400, extra = {}) {
  return json({ error: message }, status, extra);
}

function cookie(value, maxAge, secure) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}` +
    (secure ? '; Secure' : '');
}

function getCookie(request, name) {
  const header = request.headers.get('Cookie') || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}

const enc = new TextEncoder();

async function sha256(value) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(String(value))));
}

function hex(bytes) {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function hmac(keyBytes, message) {
  const key = await crypto.subtle.importKey(
    'raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return hex(new Uint8Array(sig));
}

function igual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function mismaClave(a, b) {
  const [ha, hb] = await Promise.all([sha256(a), sha256(b)]);
  return igual(hex(ha), hex(hb));
}

async function claveSesion(env) {
  return sha256('marea-admin:' + (env.ADMIN_TOKEN || ''));
}

async function crearSesion(env) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const sig = await hmac(await claveSesion(env), 'admin:' + exp);
  return exp + '.' + sig;
}

async function sesionValida(request, env) {
  if (!env.ADMIN_TOKEN) return false;
  const raw = getCookie(request, COOKIE);
  if (!raw) return false;
  const [expStr, sig] = raw.split('.');
  const exp = Number(expStr);
  if (!Number.isInteger(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const esperada = await hmac(await claveSesion(env), 'admin:' + exp);
  return igual(sig, esperada);
}

function origenOk(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function ipDe(request) {
  return request.headers.get('CF-Connecting-IP') || 'local';
}

async function demasiadosIntentos(env, ip) {
  const fila = await baseDe(env).prepare(
    'SELECT intentos, ultimo FROM login_intentos WHERE ip = ?',
  ).bind(ip).first();
  if (!fila) return false;
  const transcurrido = Date.now() - Date.parse(fila.ultimo);
  return transcurrido < VENTANA_MIN * 60 * 1000 && fila.intentos >= MAX_INTENTOS;
}

async function anotarFallo(env, ip) {
  await baseDe(env).prepare(`
    INSERT INTO login_intentos (ip, intentos, ultimo) VALUES (?, 1, ?)
    ON CONFLICT (ip) DO UPDATE SET
      intentos = CASE
        WHEN (julianday(?) - julianday(login_intentos.ultimo)) * 86400 > ?
        THEN 1 ELSE login_intentos.intentos + 1 END,
      ultimo = ?
  `).bind(ip, new Date().toISOString(), new Date().toISOString(), VENTANA_MIN * 60, new Date().toISOString()).run();
}

async function limpiarFallos(env, ip) {
  await baseDe(env).prepare('DELETE FROM login_intentos WHERE ip = ?').bind(ip).run();
}

function norm(value) {
  return String(value || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function texto(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function entero(value, min, max, porDefecto = null) {
  if (value === '' || value === null || value === undefined) return porDefecto;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) return porDefecto;
  return n;
}

function archivoLimpio(value) {
  if (value === '' || value === null || value === undefined) return null;
  const s = String(value).trim();
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[a-z0-9][a-z0-9._-]*\.pdf$/i.test(s) && !s.includes('..')) return s;
  return null;
}

async function normalizarTitulo(env, titulo, idActual = null) {
  const base = norm(titulo) || 'sin titulo';
  let candidato = base;
  let n = 2;
  for (;;) {
    const fila = await baseDe(env).prepare(
      'SELECT id FROM titulos WHERE titulo_norm = ?',
    ).bind(candidato).first();
    if (!fila || fila.id === idActual) return candidato;
    candidato = base + ' ' + n;
    n += 1;
  }
}

function nuevoId() {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return 'm-' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function csvCell(value) {
  return '"' + String(value ?? '').replace(/"/g, '""') + '"';
}

async function handleCatalogo(env) {
  if (!baseDe(env)) return error('Base de datos no configurada', 503);
  const { results } = await baseDe(env).prepare(`
    SELECT id, titulo, autor, coleccion, paginas, sinopsis, archivo,
           precio, stock, impreso, destacado, nuevo
    FROM titulos
    WHERE publicado = 1
    ORDER BY orden, titulo
  `).all();
  const data = results.map((r) => ({
    id: r.id,
    titulo: r.titulo,
    autor: r.autor,
    coleccion: r.coleccion,
    paginas: r.paginas,
    sinopsis: r.sinopsis,
    portada: null,
    archivo: r.archivo,
    enlace: null,
    precio: r.precio,
    disponible: r.stock > 0,
    impreso: !!r.impreso,
    destacado: !!r.destacado,
    nuevo: !!r.nuevo,
  }));
  return json(data, 200, {
    'Cache-Control': 'public, max-age=30, stale-while-revalidate=300',
    'X-Robots-Tag': 'noindex, nofollow',
  });
}

async function handleLogin(request, env) {
  if (request.method !== 'POST') return error('Método no permitido', 405);
  if (!env.ADMIN_TOKEN) return error('Falta configurar ADMIN_TOKEN', 503);
  if (!origenOk(request)) return error('Origen no permitido', 403);
  const ip = ipDe(request);
  if (await demasiadosIntentos(env, ip)) {
    return error('Demasiados intentos. Espera unos minutos.', 429);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return error('Solicitud inválida', 400);
  }
  const password = typeof body.password === 'string' ? body.password : '';
  if (!(await mismaClave(password, env.ADMIN_TOKEN))) {
    await anotarFallo(env, ip);
    return error('Clave incorrecta', 401);
  }
  await limpiarFallos(env, ip);
  const sesion = await crearSesion(env);
  const secure = new URL(request.url).protocol === 'https:';
  return json({ ok: true }, 200, {
    'Set-Cookie': cookie(sesion, SESSION_SECONDS, secure),
  });
}

async function handleLogout(request) {
  const secure = new URL(request.url).protocol === 'https:';
  return json({ ok: true }, 200, {
    'Set-Cookie': cookie('', 0, secure),
  });
}

async function handleTitulos(request, env, url) {
  if (url.pathname === '/api/admin/titulos' && request.method === 'GET') {
    const { results } = await baseDe(env).prepare(
      'SELECT * FROM titulos ORDER BY publicado DESC, orden, titulo',
    ).all();
    return json(results);
  }

  if (url.pathname === '/api/admin/titulos' && request.method === 'POST') {
    if (!origenOk(request)) return error('Origen no permitido', 403);
    let body;
    try {
      body = await request.json();
    } catch {
      return error('Solicitud inválida', 400);
    }
    const titulo = texto(body.titulo, 200);
    if (!titulo) return error('El título es obligatorio', 400);
    const id = nuevoId();
    const tituloNorm = await normalizarTitulo(env, titulo);
    const archivo = archivoLimpio(body.archivo);
    if (body.archivo && !archivo) return error('El archivo debe ser un .pdf o una URL http(s)', 400);
    const coleccion = COLECCIONES.includes(body.coleccion) ? body.coleccion : 'historia';
    const paginas = entero(body.paginas, 0, 5000, null);
    const precio = entero(body.precio, 0, 1000000, 1000);
    const stock = entero(body.stock, 0, 100000, 0);
    const vendidos = entero(body.vendidos_base, 0, 100000, 0);
    const orden = entero(body.orden, 0, 100000, 100);
    const impreso = body.impreso ? 1 : 0;
    const publicado = body.publicado ? 1 : 0;
    const destacado = body.destacado ? 1 : 0;
    const nuevo = body.nuevo ? 1 : 0;
    const sinopsis = texto(body.sinopsis, 20000);
    const notas = texto(body.notas, 2000);
    await baseDe(env).prepare(`
      INSERT INTO titulos
        (id, titulo, titulo_norm, autor, coleccion, paginas, sinopsis, archivo,
         precio, stock, impreso, publicado, destacado, nuevo, orden, vendidos_base, notas)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      id, titulo, tituloNorm, texto(body.autor, 200), coleccion, paginas,
      sinopsis, archivo, precio, stock, impreso, publicado, destacado, nuevo,
      orden, vendidos, notas,
    ).run();
    const fila = await baseDe(env).prepare('SELECT * FROM titulos WHERE id = ?').bind(id).first();
    return json(fila, 201);
  }

  const ventaMatch = url.pathname.match(/^\/api\/admin\/titulos\/([^/]+)\/venta$/);
  if (ventaMatch && request.method === 'POST') {
    if (!origenOk(request)) return error('Origen no permitido', 403);
    const id = decodeURIComponent(ventaMatch[1]);
    let body;
    try {
      body = await request.json();
    } catch {
      return error('Solicitud inválida', 400);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return error('Solicitud inválida', 400);
    }
    const cantidad = entero(body.cantidad, 1, 1000, 1);
    if (cantidad === null) return error('Cantidad inválida', 400);
    const actual = await baseDe(env).prepare(
      'SELECT stock FROM titulos WHERE id = ?',
    ).bind(id).first();
    if (!actual) return error('Título no encontrado', 404);
    if (actual.stock < cantidad) return error('No hay stock suficiente', 400);
    const nota = texto(body.nota, 200);
    await baseDe(env).batch([
      baseDe(env).prepare(
        "UPDATE titulos SET stock = stock - ?, actualizado_en = datetime('now') WHERE id = ?",
      ).bind(cantidad, id),
      baseDe(env).prepare(
        "INSERT INTO movimientos (titulo_id, delta, motivo, nota) VALUES (?, ?, 'venta', ?)",
      ).bind(id, -cantidad, nota),
    ]);
    const fila = await baseDe(env).prepare('SELECT * FROM titulos WHERE id = ?').bind(id).first();
    return json(fila);
  }

  const match = url.pathname.match(/^\/api\/admin\/titulos\/([^/]+)(\/stock)?$/);
  if (!match) return error('No encontrado', 404);
  const id = decodeURIComponent(match[1]);

  if (match[2] && request.method === 'POST') {
    if (!origenOk(request)) return error('Origen no permitido', 403);
    let body;
    try {
      body = await request.json();
    } catch {
      return error('Solicitud inválida', 400);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return error('Solicitud inválida', 400);
    }
    const delta = Number(body.delta);
    if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 1000) {
      return error('Ajuste de stock inválido', 400);
    }
    const actual = await baseDe(env).prepare('SELECT stock FROM titulos WHERE id = ?').bind(id).first();
    if (!actual) return error('Título no encontrado', 404);
    const siguiente = actual.stock + delta;
    if (siguiente < 0) return error('El stock no puede quedar negativo', 400);
    const motivo = texto(body.motivo, 40) || 'ajuste';
    const nota = texto(body.nota, 200);
    await baseDe(env).batch([
      baseDe(env).prepare(
        "UPDATE titulos SET stock = ?, actualizado_en = datetime('now') WHERE id = ?",
      ).bind(siguiente, id),
      baseDe(env).prepare(
        'INSERT INTO movimientos (titulo_id, delta, motivo, nota) VALUES (?, ?, ?, ?)',
      ).bind(id, delta, motivo, nota),
    ]);
    const fila = await baseDe(env).prepare('SELECT * FROM titulos WHERE id = ?').bind(id).first();
    return json(fila);
  }

  if (request.method === 'PATCH') {
    if (!origenOk(request)) return error('Origen no permitido', 403);
    let body;
    try {
      body = await request.json();
    } catch {
      return error('Solicitud inválida', 400);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return error('Solicitud inválida', 400);
    }
    const sets = [];
    const valores = [];
    for (const campo of CAMPOS_EDITABLES) {
      if (!(campo in body)) continue;
      let valor;
      if (campo === 'titulo') {
        valor = texto(body.titulo, 200);
        if (!valor) return error('El título es obligatorio', 400);
        sets.push('titulo_norm = ?');
        valores.push(await normalizarTitulo(env, valor, id));
      } else if (campo === 'autor') {
        valor = texto(body.autor, 200);
      } else if (campo === 'coleccion') {
        valor = COLECCIONES.includes(body.coleccion) ? body.coleccion : 'historia';
      } else if (campo === 'paginas') {
        valor = entero(body.paginas, 0, 5000, null);
      } else if (campo === 'sinopsis') {
        valor = texto(body.sinopsis, 20000);
      } else if (campo === 'archivo') {
        valor = archivoLimpio(body.archivo);
        if (body.archivo && !valor) return error('El archivo debe ser un .pdf o una URL http(s)', 400);
      } else if (campo === 'precio') {
        valor = entero(body.precio, 0, 1000000, 1000);
      } else if (campo === 'stock') {
        valor = entero(body.stock, 0, 100000, 0);
      } else if (campo === 'orden') {
        valor = entero(body.orden, 0, 100000, 0);
      } else if (campo === 'vendidos_base') {
        valor = entero(body.vendidos_base, 0, 100000, 0);
      } else if (campo === 'notas') {
        valor = texto(body.notas, 2000);
      } else if (campo === 'impreso' || campo === 'publicado' || campo === 'destacado' || campo === 'nuevo') {
        valor = body[campo] ? 1 : 0;
      }
      sets.push(campo + ' = ?');
      valores.push(valor);
    }
    if (!sets.length) return error('Nada que actualizar', 400);
    sets.push("actualizado_en = datetime('now')");
    const info = await baseDe(env).prepare(
      `UPDATE titulos SET ${sets.join(', ')} WHERE id = ?`,
    ).bind(...valores, id).run();
    if (!info.meta.changes) return error('Título no encontrado', 404);
    const fila = await baseDe(env).prepare('SELECT * FROM titulos WHERE id = ?').bind(id).first();
    return json(fila);
  }

  return error('Método no permitido', 405);
}

async function handlePanel(env) {
  const db = baseDe(env);

  const { results: filas } = await db.prepare(`
    SELECT t.id, t.titulo, t.autor, t.coleccion, t.precio, t.stock,
           t.impreso, t.publicado, t.destacado, t.nuevo, t.vendidos_base,
           COALESCE(SUM(CASE WHEN m.motivo = 'venta' THEN -m.delta ELSE 0 END), 0) AS ventas
    FROM titulos t
    LEFT JOIN movimientos m ON m.titulo_id = t.id
    GROUP BY t.id
    ORDER BY t.orden, t.titulo
  `).all();

  const umbralFila = await db.prepare(
    "SELECT valor FROM config WHERE clave = 'umbral_stock_bajo'",
  ).first();
  const umbralNum = Number(umbralFila && umbralFila.valor);
  const umbralStock = Number.isInteger(umbralNum) && umbralNum >= 0 ? umbralNum : 2;

  const porTitulo = filas.map((r) => {
    const precio = Number(r.precio) || 0;
    const base = Number(r.vendidos_base) || 0;
    const ventas = Math.max(0, Number(r.ventas) || 0);
    const vendidos = base + ventas;
    return {
      id: r.id,
      titulo: r.titulo,
      autor: r.autor,
      coleccion: r.coleccion,
      precio,
      stock: Number(r.stock) || 0,
      impreso: !!r.impreso,
      publicado: !!r.publicado,
      destacado: !!r.destacado,
      nuevo: !!r.nuevo,
      vendidos_base: base,
      ventas,
      vendidos,
      ingresos: vendidos * precio,
    };
  });

  const totales = {
    titulos: porTitulo.length,
    publicados: 0,
    destacados: 0,
    nuevos: 0,
    con_stock: 0,
    agotados: 0,
    stock_bajo: 0,
    stock_total: 0,
    valor_inventario: 0,
    vendidos_base: 0,
    ventas_registradas: 0,
    vendidos_total: 0,
    ingresos_base: 0,
    ingresos_registrados: 0,
    ingresos_total: 0,
  };
  const colecciones = {};
  const stockBajo = [];
  const agotados = [];

  for (const t of porTitulo) {
    if (t.publicado) totales.publicados += 1;
    if (t.destacado) totales.destacados += 1;
    if (t.nuevo) totales.nuevos += 1;
    if (t.stock > 0 && t.publicado) totales.con_stock += 1;
    if (t.impreso && t.stock === 0 && t.publicado) {
      totales.agotados += 1;
      agotados.push(t);
    }
    if (t.impreso && t.stock > 0 && t.stock <= umbralStock && t.publicado) {
      totales.stock_bajo += 1;
      stockBajo.push(t);
    }
    totales.stock_total += t.stock;
    totales.valor_inventario += t.stock * t.precio;
    totales.vendidos_base += t.vendidos_base;
    totales.ventas_registradas += t.ventas;
    totales.vendidos_total += t.vendidos;
    totales.ingresos_base += t.vendidos_base * t.precio;
    totales.ingresos_registrados += t.ventas * t.precio;

    if (!colecciones[t.coleccion]) {
      colecciones[t.coleccion] = {
        coleccion: t.coleccion, titulos: 0, vendidos_base: 0,
        ventas_registradas: 0, vendidos_total: 0, stock_total: 0, ingresos: 0,
      };
    }
    const c = colecciones[t.coleccion];
    c.titulos += 1;
    c.vendidos_base += t.vendidos_base;
    c.ventas_registradas += t.ventas;
    c.vendidos_total += t.vendidos;
    c.stock_total += t.stock;
    c.ingresos += t.ingresos;
  }
  totales.ingresos_total = totales.ingresos_base + totales.ingresos_registrados;

  const { results: porMes } = await db.prepare(`
    SELECT substr(creado_en, 1, 7) AS mes,
           SUM(CASE WHEN delta < 0 THEN -delta ELSE 0 END) AS unidades,
           COUNT(*) AS movimientos
    FROM movimientos
    WHERE motivo = 'venta'
    GROUP BY mes
    ORDER BY mes
  `).all();

  const { results: movimientos } = await db.prepare(`
    SELECT m.id, m.titulo_id, m.delta, m.motivo, m.nota, m.creado_en, t.titulo
    FROM movimientos m
    JOIN titulos t ON t.id = m.titulo_id
    ORDER BY m.id DESC
    LIMIT 30
  `).all();

  const porColeccion = Object.values(colecciones).sort((a, b) =>
    b.vendidos_total - a.vendidos_total || a.coleccion.localeCompare(b.coleccion));

  stockBajo.sort((a, b) => a.stock - b.stock || a.titulo.localeCompare(b.titulo));
  agotados.sort((a, b) => a.titulo.localeCompare(b.titulo));

  return json({
    generado_en: new Date().toISOString(),
    umbral_stock_bajo: umbralStock,
    totales,
    por_titulo: porTitulo,
    por_coleccion: porColeccion,
    ventas_por_mes: porMes.map((r) => ({
      mes: r.mes,
      unidades: Number(r.unidades) || 0,
      movimientos: Number(r.movimientos) || 0,
    })),
    stock_bajo: stockBajo,
    agotados,
    movimientos_recientes: movimientos.map((r) => ({
      id: r.id,
      titulo_id: r.titulo_id,
      titulo: r.titulo,
      delta: Number(r.delta) || 0,
      motivo: r.motivo,
      nota: r.nota,
      creado_en: r.creado_en,
    })),
  });
}

async function handleExport(request, env, url) {
  const { results } = await baseDe(env).prepare(
    'SELECT * FROM titulos ORDER BY publicado DESC, orden, titulo',
  ).all();
  if (url.pathname.endsWith('.json')) {
    return json(results, 200, {
      'Content-Disposition': 'attachment; filename="marea-inventario.json"',
    });
  }
  const cols = [
    'id', 'titulo', 'autor', 'coleccion', 'paginas', 'precio', 'stock',
    'vendidos_base', 'impreso', 'publicado', 'destacado', 'nuevo', 'archivo',
    'sinopsis', 'notas',
  ];
  const filas = [cols.join(',')];
  for (const r of results) filas.push(cols.map((c) => csvCell(r[c])).join(','));
  return new Response('\ufeff' + filas.join('\n') + '\n', {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="marea-inventario.csv"',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}

export async function handleApi(request, env, url) {
  if (url.pathname === '/api/catalogo') {
    if (request.method !== 'GET') return error('Método no permitido', 405);
    return handleCatalogo(env);
  }

  if (!url.pathname.startsWith('/api/admin/')) return error('No encontrado', 404);
  if (!baseDe(env)) return error('Base de datos no configurada', 503);

  if (url.pathname === '/api/admin/login') return handleLogin(request, env);
  if (url.pathname === '/api/admin/logout' && request.method === 'POST') {
    return handleLogout(request);
  }
  if (url.pathname === '/api/admin/session' && request.method === 'GET') {
    return (await sesionValida(request, env))
      ? json({ ok: true })
      : error('No autorizado', 401);
  }

  if (!(await sesionValida(request, env))) return error('No autorizado', 401);

  if (url.pathname === '/api/admin/panel' && request.method === 'GET') {
    return handlePanel(env);
  }

  if (url.pathname === '/api/admin/export.csv' || url.pathname === '/api/admin/export.json') {
    if (request.method !== 'GET') return error('Método no permitido', 405);
    return handleExport(request, env, url);
  }

  return handleTitulos(request, env, url);
}

export async function handleAdminPage(request, env) {
  const url = new URL(request.url);
  const asset = await env.ASSETS.fetch(new Request(new URL('/admin.html', url), request));
  if (!asset.ok) return new Response('Admin no disponible', { status: 503 });
  const headers = new Headers(asset.headers);
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set(
    'Content-Security-Policy',
    "default-src 'self'; base-uri 'self'; object-src 'none'; " +
    "script-src 'self'; style-src 'self'; img-src 'self' data:; " +
    "font-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'",
  );
  return new Response(asset.body, { status: 200, headers });
}
