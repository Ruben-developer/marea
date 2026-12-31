/* Admin de inventario de M.A.R.E.A. Sin dependencias. */
(function () {
  'use strict';

  var $ = function (sel) { return document.querySelector(sel); };
  var COLECCIONES = { historia: 'Historia', praxis: 'Praxis', hacktivismo: 'Hacktivismo' };
  var ETIQUETA = { venta: 'En venta', agotado: 'Agotado', digital: 'Solo digital', oculto: 'Oculto' };
  var ICON_EDIT = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" ' +
    'focusable="false" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
  var state = {
    titulos: [],
    editando: null,
    vista: 'inventario',
    panel: null,
    movPagina: 0,
    filtros: { q: '', col: '', estado: '', dest: false, nuevo: false }
  };
  var toastTimer = null;

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function clp(n) {
    var valor = Number(n) || 0;
    return new Intl.NumberFormat('es-CL', {
      style: 'currency', currency: 'CLP', maximumFractionDigits: 0
    }).format(valor);
  }

  function numero(n) {
    return new Intl.NumberFormat('es-CL').format(Number(n) || 0);
  }

  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun',
    'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  function etiquetaMes(mes) {
    var partes = String(mes || '').split('-');
    var m = Number(partes[1]);
    if (!m || m < 1 || m > 12) return String(mes || '');
    return MESES[m - 1] + (partes[0] ? ' ' + partes[0].slice(2) : '');
  }

  function fechaCorta(valor) {
    if (!valor) return '';
    var s = String(valor);
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s)) s = s.replace(' ', 'T') + 'Z';
    var d = new Date(s);
    if (isNaN(d.getTime())) return String(valor);
    return d.toLocaleDateString('es-CL', { day: '2-digit', month: 'short' }) + ' ' +
      d.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
  }

  function toast(message, isError) {
    var el = $('#toast');
    el.textContent = message;
    el.classList.toggle('error', !!isError);
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }

  async function api(path, options) {
    var opts = options || {};
    var res = await fetch(path, {
      credentials: 'same-origin',
      method: opts.method || 'GET',
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
      body: opts.body
    });
    var data = null;
    var tipo = res.headers.get('content-type') || '';
    if (tipo.indexOf('application/json') !== -1) {
      data = await res.json().catch(function () { return null; });
    }
    if (res.status === 401 && path !== '/api/admin/login') {
      mostrarLogin();
      throw new Error('Sesión vencida');
    }
    if (!res.ok) throw new Error((data && data.error) || 'Error ' + res.status);
    return data;
  }

  function estadoDe(t) {
    if (!t.publicado) return 'oculto';
    if (!t.impreso) return 'digital';
    if (t.stock > 0) return 'venta';
    return 'agotado';
  }

  function resumen() {
    var total = state.titulos.length;
    var venta = state.titulos.filter(function (t) { return estadoDe(t) === 'venta'; }).length;
    var agotado = state.titulos.filter(function (t) { return estadoDe(t) === 'agotado'; }).length;
    var oculto = state.titulos.filter(function (t) { return !t.publicado; }).length;
    $('#resumen').textContent = total + ' títulos · ' + venta + ' en venta · ' +
      agotado + ' agotados · ' + oculto + ' ocultos';
  }

  function fila(t) {
    var estado = estadoDe(t);
    return '<tr>' +
      '<td><button class="star' + (t.destacado ? ' on' : '') + '" type="button" ' +
        'data-destacar="' + esc(t.id) + '" aria-pressed="' + (t.destacado ? 'true' : 'false') + '" ' +
        'aria-label="' + (t.destacado ? 'Quitar destacado' : 'Marcar como destacado') + ' de ' + esc(t.titulo) + '">' +
        (t.destacado ? '★' : '☆') + '</button></td>' +
      '<td><button class="tri' + (t.nuevo ? ' on' : '') + '" type="button" ' +
        'data-nuevo="' + esc(t.id) + '" aria-pressed="' + (t.nuevo ? 'true' : 'false') + '" ' +
        'aria-label="' + (t.nuevo ? 'Quitar nuevo' : 'Marcar como nuevo') + ' de ' + esc(t.titulo) + '">' +
        (t.nuevo ? '▲' : '△') + '</button></td>' +
      '<td><span class="badge ' + estado + '">' + ETIQUETA[estado] + '</span></td>' +
      '<td>' +
        '<button class="link" type="button" data-edit="' + esc(t.id) + '">' + esc(t.titulo) + '</button>' +
        '<div class="sub">' + esc(t.autor || 'Sin autoría') + '</div>' +
      '</td>' +
      '<td>' + esc(COLECCIONES[t.coleccion] || t.coleccion) + '</td>' +
      '<td class="num">' + (t.paginas == null ? '—' : t.paginas) + '</td>' +
      '<td class="num"><input class="mini" type="number" min="0" max="1000000" step="1" ' +
        'value="' + esc(t.precio) + '" data-field="precio" data-id="' + esc(t.id) + '" ' +
        'aria-label="Precio de ' + esc(t.titulo) + '"></td>' +
      '<td class="num"><div class="stock">' +
        '<button class="step" type="button" data-stock="-1" data-id="' + esc(t.id) + '" aria-label="Restar stock">−</button>' +
        '<span>' + t.stock + '</span>' +
        '<button class="step" type="button" data-stock="1" data-id="' + esc(t.id) + '" aria-label="Sumar stock">+</button>' +
      '</div></td>' +
      '<td class="num"><input class="mini" type="number" min="0" max="100000" step="1" ' +
        'value="' + esc(t.vendidos_base) + '" data-field="vendidos_base" data-id="' + esc(t.id) + '" ' +
        'aria-label="Vendidos base de ' + esc(t.titulo) + '"></td>' +
      '<td><label class="switch"><input type="checkbox" data-field="publicado" data-id="' + esc(t.id) + '" ' +
        (t.publicado ? 'checked ' : '') + 'aria-label="Publicado en la web"><span></span></label></td>' +
      '<td class="actions-col"><div class="row-actions">' +
        '<button class="btn btn-small btn-icon" type="button" data-edit="' + esc(t.id) + '" ' +
          'title="Editar título" aria-label="Editar ' + esc(t.titulo) + '">' + ICON_EDIT + '</button>' +
      '</div></td>' +
    '</tr>';
  }

  function render() {
    var q = state.filtros.q.trim().toLowerCase();
    var lista = state.titulos.filter(function (t) {
      if (state.filtros.col && t.coleccion !== state.filtros.col) return false;
      if (state.filtros.estado && estadoDe(t) !== state.filtros.estado) return false;
      if (state.filtros.dest && !t.destacado) return false;
      if (state.filtros.nuevo && !t.nuevo) return false;
      if (q && (t.titulo + ' ' + t.autor).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    $('#cuerpo').innerHTML = lista.map(fila).join('');
    $('#vacio').hidden = lista.length > 0;
    resumen();
  }

  async function cargar() {
    try {
      state.titulos = await api('/api/admin/titulos');
      render();
    } catch (err) {
      toast(err.message, true);
    }
  }

  function mostrarLogin() {
    $('#appView').hidden = true;
    $('#loginView').hidden = false;
    setTimeout(function () { $('#password').focus(); }, 0);
  }

  function mostrarApp() {
    $('#loginView').hidden = true;
    $('#appView').hidden = false;
    mostrarVista('inventario');
    cargar();
  }

  function abrirEdit(id) {
    var t = id ? state.titulos.filter(function (x) { return x.id === id; })[0] : null;
    var f = $('#editForm');
    state.editando = t ? t.id : null;
    $('#editTitle').textContent = t ? 'Editar título' : 'Nuevo título';
    $('#editError').textContent = '';
    f.elements.titulo.value = t ? t.titulo : '';
    f.elements.autor.value = t ? t.autor : '';
    f.elements.coleccion.value = t ? t.coleccion : 'historia';
    f.elements.paginas.value = t && t.paginas != null ? t.paginas : '';
    f.elements.precio.value = t && t.precio != null ? t.precio : 1000;
    f.elements.stock.value = t ? t.stock : 0;
    f.elements.vendidos_base.value = t ? t.vendidos_base : 0;
    f.elements.orden.value = t ? t.orden : 100;
    f.elements.archivo.value = t && t.archivo ? t.archivo : '';
    f.elements.sinopsis.value = t ? t.sinopsis : '';
    f.elements.notas.value = t ? t.notas : '';
    f.elements.impreso.checked = t ? !!t.impreso : true;
    f.elements.publicado.checked = t ? !!t.publicado : false;
    f.elements.destacado.checked = t ? !!t.destacado : false;
    f.elements.nuevo.checked = t ? !!t.nuevo : false;
    $('#editDlg').showModal();
    setTimeout(function () { f.elements.titulo.focus(); }, 0);
  }

  async function guardarForm(event) {
    event.preventDefault();
    var f = event.target;
    var datos = {
      titulo: f.elements.titulo.value.trim(),
      autor: f.elements.autor.value.trim(),
      coleccion: f.elements.coleccion.value,
      paginas: f.elements.paginas.value === '' ? null : Number(f.elements.paginas.value),
      precio: Number(f.elements.precio.value || 1000),
      stock: Number(f.elements.stock.value || 0),
      vendidos_base: Number(f.elements.vendidos_base.value || 0),
      orden: Number(f.elements.orden.value || 0),
      archivo: f.elements.archivo.value.trim(),
      sinopsis: f.elements.sinopsis.value.trim(),
      notas: f.elements.notas.value.trim(),
      impreso: f.elements.impreso.checked,
      publicado: f.elements.publicado.checked,
      destacado: f.elements.destacado.checked,
      nuevo: f.elements.nuevo.checked
    };
    if (!datos.titulo) {
      $('#editError').textContent = 'El título es obligatorio.';
      return;
    }
    try {
      if (state.editando) {
        await api('/api/admin/titulos/' + encodeURIComponent(state.editando), {
          method: 'PATCH', body: JSON.stringify(datos)
        });
      } else {
        await api('/api/admin/titulos', {
          method: 'POST', body: JSON.stringify(datos)
        });
      }
      $('#editDlg').close();
      toast('Guardado');
      await cargar();
      invalidarPanel();
    } catch (err) {
      $('#editError').textContent = err.message;
    }
  }

  async function guardarCampo(el) {
    var id = el.dataset.id;
    var campo = el.dataset.field;
    var valor = el.type === 'checkbox' ? el.checked : el.value;
    try {
      var actualizado = await api('/api/admin/titulos/' + encodeURIComponent(id), {
        method: 'PATCH', body: JSON.stringify({ [campo]: valor })
      });
      var i = state.titulos.findIndex(function (t) { return t.id === id; });
      if (i >= 0) state.titulos[i] = actualizado;
      render();
      toast('Guardado');
      invalidarPanel();
    } catch (err) {
      toast(err.message, true);
      cargar();
    }
  }

  async function ajustarStock(id, delta) {
    try {
      var actualizado = await api('/api/admin/titulos/' + encodeURIComponent(id) + '/stock', {
        method: 'POST', body: JSON.stringify({ delta: delta, motivo: 'ajuste manual' })
      });
      var i = state.titulos.findIndex(function (t) { return t.id === id; });
      if (i >= 0) state.titulos[i] = actualizado;
      render();
      toast(delta > 0 ? 'Stock sumado' : 'Stock restado');
      invalidarPanel();
    } catch (err) {
      toast(err.message, true);
    }
  }

  function reemplazarTitulo(actualizado) {
    var i = state.titulos.findIndex(function (t) { return t.id === actualizado.id; });
    if (i >= 0) state.titulos[i] = actualizado;
  }

  async function toggleDestacado(id) {
    var t = state.titulos.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    try {
      var actualizado = await api('/api/admin/titulos/' + encodeURIComponent(id), {
        method: 'PATCH', body: JSON.stringify({ destacado: !t.destacado })
      });
      reemplazarTitulo(actualizado);
      render();
      toast(actualizado.destacado ? 'Marcado como destacado' : 'Quitado de destacados');
      invalidarPanel();
    } catch (err) {
      toast(err.message, true);
    }
  }

  async function toggleNuevo(id) {
    var t = state.titulos.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    try {
      var actualizado = await api('/api/admin/titulos/' + encodeURIComponent(id), {
        method: 'PATCH', body: JSON.stringify({ nuevo: !t.nuevo })
      });
      reemplazarTitulo(actualizado);
      render();
      toast(actualizado.nuevo ? 'Marcado como nuevo' : 'Quitado de nuevos');
      invalidarPanel();
    } catch (err) {
      toast(err.message, true);
    }
  }

  function invalidarPanel() {
    state.panel = null;
    if (state.vista === 'panel') cargarPanel();
  }

  function mostrarVista(vista) {
    if (vista !== 'panel') vista = 'inventario';
    state.vista = vista;
    $('#viewInventario').hidden = vista !== 'inventario';
    $('#viewPanel').hidden = vista !== 'panel';
    var tabs = document.querySelectorAll('.view-tab');
    for (var i = 0; i < tabs.length; i++) {
      var activa = tabs[i].dataset.view === vista;
      tabs[i].classList.toggle('is-active', activa);
      tabs[i].setAttribute('aria-pressed', activa ? 'true' : 'false');
    }
    if (vista === 'panel') cargarPanel();
  }

  /* =========================================================
     PANEL · métricas y gráficas
     ========================================================= */
  async function cargarPanel() {
    if (state.panel) { renderPanel(); return; }
    $('#kpis').innerHTML = '<p class="empty">Cargando métricas…</p>';
    try {
      state.panel = await api('/api/admin/panel');
      renderPanel();
    } catch (err) {
      $('#kpis').innerHTML = '<p class="empty">No se pudo cargar el panel: ' + esc(err.message) + '</p>';
    }
  }

  function kpi(etiqueta, valor, nota) {
    return '<div class="kpi">' +
      '<span class="kpi-label">' + esc(etiqueta) + '</span>' +
      '<strong class="kpi-value">' + esc(valor) + '</strong>' +
      (nota ? '<span class="kpi-note">' + esc(nota) + '</span>' : '') +
      '</div>';
  }

  function svgMeses(meses) {
    if (!meses.length) return '<p class="empty">Aún no hay ventas registradas.</p>';
    var ultimos = meses.slice(-12);
    var max = 0;
    ultimos.forEach(function (m) { if (m.unidades > max) max = m.unidades; });
    if (max <= 0) max = 1;
    var W = 620, H = 230, padX = 30, padTop = 24, padBottom = 34;
    var util = W - padX * 2;
    var ancho = Math.min(84, util / ultimos.length);
    var gap = Math.min(14, ancho * 0.22);
    var inicio = padX + (util - ancho * ultimos.length) / 2;
    var altoUtil = H - padTop - padBottom;
    var barras = ultimos.map(function (m, i) {
      var h = Math.round((m.unidades / max) * altoUtil);
      if (m.unidades > 0 && h < 2) h = 2;
      var x = inicio + i * ancho + gap / 2;
      var y = H - padBottom - h;
      var w = Math.max(2, ancho - gap);
      var cx = x + w / 2;
      return '<rect class="chart-bar" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) +
        '" width="' + w.toFixed(1) + '" height="' + h + '"></rect>' +
        (m.unidades ? '<text class="chart-value" x="' + cx.toFixed(1) + '" y="' + (y - 5).toFixed(1) +
          '" text-anchor="middle">' + m.unidades + '</text>' : '') +
        '<text class="chart-label" x="' + cx.toFixed(1) + '" y="' + (H - 12) +
          '" text-anchor="middle">' + esc(etiquetaMes(m.mes)) + '</text>';
    }).join('');
    return '<svg class="chart-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" ' +
      'aria-label="Ventas registradas por mes"><title>Ventas registradas por mes</title>' +
      '<line class="chart-axis" x1="' + padX + '" y1="' + (H - padBottom) + '" x2="' + (W - padX) +
      '" y2="' + (H - padBottom) + '"></line>' + barras + '</svg>';
  }

  function svgColecciones(cols) {
    if (!cols.length) return '<p class="empty">Sin datos de colecciones.</p>';
    var max = 0;
    cols.forEach(function (c) { if (c.vendidos_total > max) max = c.vendidos_total; });
    if (max <= 0) max = 1;
    return '<ul class="bars">' + cols.map(function (c) {
      var pct = Math.max(1, Math.round((c.vendidos_total / max) * 100));
      return '<li>' +
        '<span class="bar-name">' + esc(COLECCIONES[c.coleccion] || c.coleccion) + '</span>' +
        '<svg class="bar-svg" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">' +
          '<rect class="bar-bg" width="100" height="8"></rect>' +
          '<rect class="bar-fill" width="' + pct + '" height="8"></rect>' +
        '</svg>' +
        '<span class="bar-value">' + numero(c.vendidos_total) + '</span>' +
        '</li>';
    }).join('') + '</ul>';
  }

  function listaPanel(items, texto) {
    if (!items.length) return '<p class="empty">Nada por aquí.</p>';
    return '<ul class="mini-list">' + items.map(function (t) {
      return '<li><button class="link" type="button" data-edit="' + esc(t.id) + '">' +
        esc(t.titulo) + '</button><span class="mini-meta">' + texto(t) + '</span></li>';
    }).join('') + '</ul>';
  }

  function renderMovimientos() {
    var d = state.panel;
    if (!d) return;
    var todos = d.movimientos_recientes;
    if (!todos.length) {
      $('#movimientos').innerHTML = '<p class="empty">Sin movimientos todavía.</p>';
      return;
    }
    var porPagina = 10;
    var paginas = Math.ceil(todos.length / porPagina);
    if (state.movPagina >= paginas) state.movPagina = paginas - 1;
    if (state.movPagina < 0) state.movPagina = 0;
    var inicio = state.movPagina * porPagina;
    var pagina = todos.slice(inicio, inicio + porPagina);
    var fin = inicio + pagina.length;

    var html = '<ul class="mini-list">' + pagina.map(function (m) {
      var delta = m.delta > 0 ? '+' + m.delta : String(m.delta);
      return '<li><span>' + esc(m.titulo) + ' · <strong>' + esc(m.motivo) + '</strong> ' +
        '<span class="mini-delta">' + esc(delta) + '</span></span>' +
        '<span class="mini-meta">' + esc(fechaCorta(m.creado_en)) + '</span></li>';
    }).join('') + '</ul>';

    if (paginas > 1) {
      html += '<div class="pager">' +
        '<button class="btn btn-small" type="button" data-mov-page="' + (state.movPagina - 1) + '"' +
          (state.movPagina === 0 ? ' disabled' : '') + '>← Anterior</button>' +
        '<span class="pager-info">' + (inicio + 1) + '–' + fin + ' de ' + todos.length + '</span>' +
        '<button class="btn btn-small" type="button" data-mov-page="' + (state.movPagina + 1) + '"' +
          (state.movPagina >= paginas - 1 ? ' disabled' : '') + '>Siguiente →</button>' +
        '</div>';
    }
    $('#movimientos').innerHTML = html;
  }

  function renderPanel() {
    var d = state.panel;
    if (!d) return;
    var t = d.totales;
    $('#panelInfo').textContent = t.titulos + ' títulos · ' + t.publicados + ' publicados · ' +
      t.destacados + ' destacados · ' + t.nuevos + ' nuevos · actualizado ' + fechaCorta(d.generado_en);

    $('#kpis').innerHTML =
      kpi('Vendidos totales', numero(t.vendidos_total), 'Excel ' + numero(t.vendidos_base) + ' + panel ' + numero(t.ventas_registradas)) +
      kpi('Ventas registradas', numero(t.ventas_registradas), 'desde el admin') +
      kpi('Ingresos estimados', clp(t.ingresos_total), 'base ' + clp(t.ingresos_base) + ' + panel ' + clp(t.ingresos_registrados)) +
      kpi('Stock total', numero(t.stock_total), t.con_stock + ' publicados con ejemplares') +
      kpi('Valor del inventario', clp(t.valor_inventario), 'al precio actual') +
      kpi('Stock bajo', numero(t.stock_bajo), 'umbral: ' + d.umbral_stock_bajo + ' o menos') +
      kpi('Agotados', numero(t.agotados), 'publicados sin ejemplares');

    $('#chartMes').innerHTML = svgMeses(d.ventas_por_mes);
    $('#chartCol').innerHTML = svgColecciones(d.por_coleccion);

    var titulos = d.por_titulo.slice().sort(function (a, b) {
      return b.vendidos - a.vendidos || a.titulo.localeCompare(b.titulo);
    });
    $('#tablaVentas').innerHTML = titulos.map(function (x) {
      return '<tr>' +
        '<td><button class="link" type="button" data-edit="' + esc(x.id) + '">' + esc(x.titulo) + '</button></td>' +
        '<td>' + esc(COLECCIONES[x.coleccion] || x.coleccion) + '</td>' +
        '<td class="num">' + numero(x.vendidos_base) + '</td>' +
        '<td class="num">' + numero(x.ventas) + '</td>' +
        '<td class="num"><strong>' + numero(x.vendidos) + '</strong></td>' +
        '<td class="num">' + clp(x.ingresos) + '</td>' +
        '<td class="num">' + numero(x.stock) + '</td>' +
        '<td>' + (x.publicado ? '<span class="badge venta">Sí</span>' : '<span class="badge oculto">No</span>') + '</td>' +
        '</tr>';
    }).join('');
    $('#ventasVacio').hidden = titulos.length > 0;

    $('#stockBajoNota').textContent = 'Umbral configurado: ' + d.umbral_stock_bajo + ' unidades o menos.';
    $('#stockBajo').innerHTML = listaPanel(d.stock_bajo, function (x) {
      return x.stock + ' en stock';
    });
    $('#agotados').innerHTML = listaPanel(d.agotados, function () { return 'agotado'; });

    renderMovimientos();
  }

  async function init() {
    try {
      await api('/api/admin/session');
      mostrarApp();
    } catch (err) {
      mostrarLogin();
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    $('#loginForm').addEventListener('submit', async function (event) {
      event.preventDefault();
      $('#loginError').textContent = '';
      try {
        await api('/api/admin/login', {
          method: 'POST',
          body: JSON.stringify({ password: $('#password').value })
        });
        $('#password').value = '';
        mostrarApp();
      } catch (err) {
        $('#loginError').textContent = err.message;
      }
    });

    $('#newBtn').addEventListener('click', function () { abrirEdit(null); });
    $('#logoutBtn').addEventListener('click', async function () {
      try { await api('/api/admin/logout', { method: 'POST' }); } catch (err) {}
      mostrarLogin();
    });
    $('#cancelEdit').addEventListener('click', function () { $('#editDlg').close(); });
    $('#editForm').addEventListener('submit', guardarForm);

    $('#q').addEventListener('input', function (e) {
      state.filtros.q = e.target.value;
      render();
    });
    $('#col').addEventListener('change', function (e) {
      state.filtros.col = e.target.value;
      render();
    });
    $('#estado').addEventListener('change', function (e) {
      state.filtros.estado = e.target.value;
      render();
    });
    $('#dest').addEventListener('change', function (e) {
      state.filtros.dest = e.target.checked;
      render();
    });
    $('#nuevo').addEventListener('change', function (e) {
      state.filtros.nuevo = e.target.checked;
      render();
    });

    document.querySelectorAll('.view-tab').forEach(function (tab) {
      tab.addEventListener('click', function () { mostrarVista(tab.dataset.view); });
    });
    $('#refreshPanel').addEventListener('click', function () {
      state.panel = null;
      state.movPagina = 0;
      cargarPanel();
    });

    $('#movimientos').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-mov-page]');
      if (!btn || btn.disabled) return;
      state.movPagina = Number(btn.dataset.movPage) || 0;
      renderMovimientos();
    });

    $('#cuerpo').addEventListener('click', function (e) {
      var edit = e.target.closest('[data-edit]');
      if (edit) { abrirEdit(edit.dataset.edit); return; }
      var star = e.target.closest('[data-destacar]');
      if (star) { toggleDestacado(star.dataset.destacar); return; }
      var nuevo = e.target.closest('[data-nuevo]');
      if (nuevo) { toggleNuevo(nuevo.dataset.nuevo); return; }
      var stock = e.target.closest('[data-stock]');
      if (stock) ajustarStock(stock.dataset.id, Number(stock.dataset.stock));
    });

    $('#viewPanel').addEventListener('click', function (e) {
      var edit = e.target.closest('[data-edit]');
      if (edit) abrirEdit(edit.dataset.edit);
    });

    $('#cuerpo').addEventListener('change', function (e) {
      var el = e.target.closest('[data-field]');
      if (el) guardarCampo(el);
    });

    $('#cuerpo').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.matches('[data-field]') && e.target.type !== 'checkbox') {
        e.preventDefault();
        e.target.blur();
      }
    });

    init();
  });
})();
