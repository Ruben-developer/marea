/* Admin de inventario de M.A.R.E.A. Sin dependencias. */
(function () {
  'use strict';

  var $ = function (sel) { return document.querySelector(sel); };
  var COLECCIONES = { historia: 'Historia', praxis: 'Praxis', otros: 'Otros' };
  var ETIQUETA = { venta: 'En venta', agotado: 'Agotado', digital: 'Solo digital', oculto: 'Oculto' };
  var state = {
    titulos: [],
    editando: null,
    filtros: { q: '', col: '', estado: '' }
  };
  var toastTimer = null;

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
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
      '<td class="num">' + t.vendidos_base + '</td>' +
      '<td><label class="switch"><input type="checkbox" data-field="publicado" data-id="' + esc(t.id) + '" ' +
        (t.publicado ? 'checked ' : '') + 'aria-label="Publicado en la web"><span></span></label></td>' +
      '<td><button class="btn btn-small" type="button" data-edit="' + esc(t.id) + '">Editar</button></td>' +
    '</tr>';
  }

  function render() {
    var q = state.filtros.q.trim().toLowerCase();
    var lista = state.titulos.filter(function (t) {
      if (state.filtros.col && t.coleccion !== state.filtros.col) return false;
      if (state.filtros.estado && estadoDe(t) !== state.filtros.estado) return false;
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
      destacado: f.elements.destacado.checked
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
    } catch (err) {
      toast(err.message, true);
    }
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

    $('#cuerpo').addEventListener('click', function (e) {
      var edit = e.target.closest('[data-edit]');
      if (edit) { abrirEdit(edit.dataset.edit); return; }
      var stock = e.target.closest('[data-stock]');
      if (stock) ajustarStock(stock.dataset.id, Number(stock.dataset.stock));
    });

    $('#cuerpo').addEventListener('change', function (e) {
      var el = e.target.closest('[data-field]');
      if (el) guardarCampo(el);
    });

    init();
  });
})();
