'use strict';

(function () {
  const app = document.getElementById('app');
  const aviso = document.getElementById('aviso');
  const esMovil = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
    || (navigator.userAgentData && navigator.userAgentData.mobile === true);
  let estado = null;
  let tema = null;
  let gruposBorrador = null;
  let filtro = 'todos';
  let temporizador = null;
  let avisoTemporizador = null;
  let modal = null;
  let modalError = null;

  // ---------- Avisos y ventanas ----------
  function avisar(texto, esError) {
    if (esError && modal && modal.open) { modalError.textContent = texto; return; }
    aviso.textContent = texto;
    aviso.className = 'aviso' + (esError ? ' aviso-error' : '');
    aviso.hidden = false;
    clearTimeout(avisoTemporizador);
    avisoTemporizador = setTimeout(() => { aviso.hidden = true; }, esError ? 7000 : 2600);
  }

  function abrirModal(titulo, ...contenido) {
    cerrarModal();
    modalError = h('p', { class: 'error', role: 'alert' });
    modal = h('dialog', { class: 'modal', 'aria-label': titulo },
      h('div', { class: 'modal-cabeza' },
        h('h2', {}, titulo),
        h('button', { class: 'enlace', type: 'button', onclick: cerrarModal }, 'Cerrar')),
      h('div', { class: 'modal-cuerpo' }, contenido, modalError));
    modal.addEventListener('close', () => { if (modal) { modal.remove(); modal = null; } });
    modal.addEventListener('click', (ev) => { if (ev.target === modal) cerrarModal(); });
    document.body.append(modal);
    modal.showModal();
  }

  function cerrarModal() {
    if (modal) { const m = modal; modal = null; m.close(); m.remove(); }
  }

  async function accion(metodo, ruta, cuerpo, mensajeOk) {
    try {
      estado = await api(metodo, '/admin/' + ruta, cuerpo);
      if (ruta !== 'evento') gruposBorrador = null;
      cerrarModal();
      if (mensajeOk) avisar(mensajeOk);
      pintar();
      return true;
    } catch (e) {
      if (e.estado === 401) { cerrarModal(); pintarLogin(); } else avisar(e.message, true);
      return false;
    }
  }

  // ---------- Inicio de sesión ----------
  function pintarLogin() {
    clearInterval(temporizador);
    const usuario = h('input', { type: 'text', autocomplete: 'username', required: true });
    const clave = h('input', { type: 'password', autocomplete: 'current-password', required: true });
    const error = h('p', { class: 'error' });
    app.replaceChildren(
      h('div', { class: 'login-fondo' },
        h('form', {
          class: 'login',
          onsubmit: async (ev) => {
            ev.preventDefault();
            try {
              await api('POST', '/admin/login', { usuario: usuario.value, clave: clave.value });
              cargar();
            } catch (e) { error.textContent = e.message; }
          },
        },
        h('div', { class: 'login-cabeza' },
          h('div', { class: 'luces', 'aria-hidden': 'true' }),
          h('p', { class: 'login-dado', 'aria-hidden': 'true' }, '🎁'),
          h('p', { class: 'marca' }, 'JPlay Club'),
          h('h1', {}, 'Organiza el juego')),
        h('div', { class: 'login-cuerpo' },
          h('label', {}, 'Usuario', usuario),
          h('label', {}, 'Contraseña', clave),
          error,
          h('button', { class: 'boton primario', type: 'submit' }, 'Entrar'))))
    );
  }

  async function cargar() {
    try {
      estado = await api('GET', '/admin/evento');
      tema = await cargarTema(estado.evento.tema);
      pintar();
      clearInterval(temporizador);
      temporizador = setInterval(refrescar, 20000);
    } catch (e) {
      if (e.estado === 401) pintarLogin();
      else app.replaceChildren(h('p', { class: 'error' }, e.message));
    }
  }

  async function refrescar() {
    if (!estado || estado.evento.estado !== 'sorteado' || document.hidden || modal) return;
    try { estado = await api('GET', '/admin/evento'); pintar(); } catch (e) { /* se reintenta luego */ }
  }

  // ---------- Utilidades ----------
  const alias = (id) => tema.porId[id] || { nombre: id, emoji: '🏳️' };

  function verTelefono(t) {
    if (!t) return '';
    return t.startsWith('57') && t.length === 12 ? t.slice(2, 5) + ' ' + t.slice(5, 8) + ' ' + t.slice(8) : '+' + t;
  }

  function fecha(iso) {
    return iso ? new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
  }

  function celda(titulo, ...hijos) {
    return h('td', { 'data-t': titulo }, hijos);
  }

  function celdaRecibe(p) {
    if (!p.responsable && !p.telefono) return h('span', { class: 'tenue' }, 'La misma persona, eliges el contacto');
    return [h('span', {}, p.responsable || 'La misma persona'), p.telefono ? h('small', {}, 'WhatsApp ' + verTelefono(p.telefono)) : null];
  }

  // ---------- Pantalla principal ----------
  function pintar() {
    const borrador = estado.evento.estado === 'borrador';
    const y = window.scrollY;
    app.replaceChildren(
      h('header', { class: 'barra' },
        h('div', { class: 'luces', 'aria-hidden': 'true' }),
        h('div', { class: 'barra-dentro' },
          h('p', { class: 'marca' }, 'JPlay Club'),
          h('button', { class: 'enlace', type: 'button', onclick: async () => { await api('POST', '/admin/logout').catch(() => {}); pintarLogin(); } }, 'Cerrar sesión'))),
      h('main', { class: 'contenido' },
        seccionEvento(borrador),
        pasos(borrador),
        borrador ? seccionParticipantes() : seccionEnvio(),
        borrador ? seccionExclusiones() : null,
        borrador ? seccionSortear() : seccionReinicio())
    );
    window.scrollTo(0, y);
  }

  // ---------- Evento ----------
  function seccionEvento(borrador) {
    const ev = estado.evento;
    return h('section', { class: 'evento-ficha' },
      h('div', { class: 'evento-texto' },
        h('p', { class: 'evento-juego' }, 'Amigo secreto, temática de ' + tema.nombre.toLowerCase()),
        h('h1', {}, ev.nombre),
        h('p', { class: 'evento-nota' }, ev.nota || 'Sin nota para los participantes. Úsala para la cuota del regalo o la fecha de entrega.'),
        h('ul', { class: 'evento-reglas' },
          h('li', {}, ev.mostrar_nombre ? 'Al revelar se ve el país y el nombre' : 'Al revelar se ve solo el país'),
          h('li', {}, ev.sin_parejas_cruzadas ? 'Sin parejas cruzadas' : 'Se permiten parejas cruzadas'),
          h('li', {}, borrador ? 'Aún sin sortear' : 'Sorteo generado'))),
      h('button', { class: 'boton', type: 'button', onclick: () => modalEvento(borrador) }, 'Editar evento'));
  }

  function modalEvento(borrador) {
    const ev = estado.evento;
    const nombre = h('input', { type: 'text', value: ev.nombre, maxLength: 80, required: true });
    const nota = h('input', { type: 'text', value: ev.nota, maxLength: 300, placeholder: 'Ej.: Cuota del regalo: $50.000' });
    const mostrar = h('input', { type: 'checkbox', checked: ev.mostrar_nombre });
    const cruce = h('input', { type: 'checkbox', checked: ev.sin_parejas_cruzadas, disabled: !borrador });
    abrirModal('Editar evento',
      h('form', {
        class: 'formulario',
        onsubmit: (e) => {
          e.preventDefault();
          const datos = { nombre: nombre.value, nota: nota.value, mostrar_nombre: mostrar.checked };
          if (borrador) datos.sin_parejas_cruzadas = cruce.checked;
          accion('PUT', 'evento', datos, 'Evento guardado');
        },
      },
      h('label', {}, 'Nombre del evento', nombre),
      h('label', {}, 'Nota que ven los participantes', nota),
      h('label', { class: 'casilla' }, mostrar, 'Al revelar, mostrar también el nombre de la persona'),
      h('label', { class: 'casilla' }, cruce, 'Evitar parejas cruzadas (que A le regale a B y B a A)' + (borrador ? '' : '. Solo se cambia antes de sortear')),
      h('div', { class: 'acciones' },
        h('button', { class: 'boton primario', type: 'submit' }, 'Guardar evento'),
        h('button', { class: 'boton', type: 'button', onclick: cerrarModal }, 'Cancelar'))));
  }

  function pasos(borrador) {
    const n = estado.participantes.length;
    const enviados = estado.participantes.filter((p) => p.enviado).length;
    const lista = [
      ['Participantes', n + (n === 1 ? ' persona' : ' personas'), borrador ? (n >= 3 ? 'hecho' : 'actual') : 'hecho'],
      ['Exclusiones', estado.grupos.length ? estado.grupos.length + (estado.grupos.length === 1 ? ' grupo' : ' grupos') : 'Opcional', borrador ? '' : 'hecho'],
      ['Sorteo', borrador ? 'Pendiente' : 'Generado', borrador ? (n >= 3 ? 'actual' : '') : 'hecho'],
      ['Envío', borrador ? 'Después de sortear' : enviados + ' de ' + n, borrador ? '' : (enviados === n ? 'hecho' : 'actual')],
    ];
    return h('ol', { class: 'pasos' }, lista.map(([nombre, detalle, clase]) =>
      h('li', { class: clase }, h('strong', {}, nombre), h('span', {}, detalle))));
  }

  // ---------- Participantes ----------
  function seccionParticipantes() {
    const lista = estado.participantes;
    const adultos = lista.filter((p) => p.categoria === 'adulto').length;
    return h('section', { class: 'bloque' },
      h('div', { class: 'bloque-cabeza' },
        h('div', {},
          h('h2', {}, 'Participantes'),
          h('p', {}, lista.length ? lista.length + ' personas: ' + adultos + ' adultos y ' + (lista.length - adultos) + ' niños' : 'Aún no hay nadie')),
        h('div', { class: 'acciones' },
          h('button', { class: 'boton', type: 'button', onclick: modalLista }, 'Pegar una lista'),
          h('button', { class: 'boton primario', type: 'button', onclick: () => modalPersona(null) }, 'Agregar persona'))),
      lista.length
        ? h('div', { class: 'tabla-marco' }, h('table', { class: 'tabla' },
          h('thead', {}, h('tr', {},
            h('th', {}, tema.etiqueta), h('th', {}, 'Nombre'), h('th', {}, 'Categoría'), h('th', {}, 'Quién recibe el enlace'), h('th', { class: 'derecha' }, 'Acciones'))),
          h('tbody', {}, lista.map((p) => h('tr', {},
            celda(tema.etiqueta, h('span', { class: 'pais-celda' }, h('span', { class: 'bandera-chica', 'aria-hidden': 'true' }, alias(p.alias_id).emoji), alias(p.alias_id).nombre)),
            celda('Nombre', h('strong', {}, p.nombre)),
            celda('Categoría', p.categoria === 'nino' ? 'Niño' : 'Adulto'),
            celda('Quién recibe', celdaRecibe(p)),
            h('td', { class: 'derecha celda-acciones' },
              h('button', { class: 'enlace', type: 'button', onclick: () => modalPersona(p) }, 'Editar'),
              h('button', { class: 'enlace rojo', type: 'button', onclick: () => modalQuitar(p) }, 'Quitar')))))))
        : h('p', { class: 'vacio' }, 'Toca «Pegar una lista» para pegar el mensaje del grupo tal cual, o «Agregar persona» para ir una por una.'));
  }

  function modalPersona(p) {
    const usados = new Set(estado.participantes.map((x) => x.alias_id));
    const nombre = h('input', { type: 'text', maxLength: 60, required: true, value: p ? p.nombre : '' });
    const categoria = h('select', {},
      h('option', { value: 'adulto', selected: !p || p.categoria === 'adulto' }, 'Adulto'),
      h('option', { value: 'nino', selected: !!p && p.categoria === 'nino' }, 'Niño'));
    const pais = h('select', { required: true },
      h('option', { value: '' }, 'Elegir…'),
      tema.alias.map((a) => h('option', { value: a.id, selected: !!p && a.id === p.alias_id, disabled: usados.has(a.id) && !(p && a.id === p.alias_id) }, a.emoji + ' ' + a.nombre + (usados.has(a.id) && !(p && a.id === p.alias_id) ? ' (ya asignado)' : ''))));
    const responsable = h('input', { type: 'text', maxLength: 60, placeholder: 'La misma persona', value: p ? p.responsable : '' });
    const telefono = h('input', { type: 'text', inputMode: 'tel', maxLength: 20, placeholder: 'Ej.: 300 123 4567', value: p ? verTelefono(p.telefono) : '' });
    abrirModal(p ? 'Editar a ' + p.nombre : 'Agregar persona',
      h('form', {
        class: 'formulario',
        onsubmit: (ev) => {
          ev.preventDefault();
          const datos = { nombre: nombre.value, categoria: categoria.value, alias_id: pais.value, responsable: responsable.value, telefono: telefono.value };
          if (p) accion('PUT', 'participantes/' + p.id, datos, 'Cambios guardados');
          else accion('POST', 'participantes', datos, nombre.value.trim() + ' ya participa');
        },
      },
      h('label', {}, 'Nombre', nombre),
      h('div', { class: 'campos' },
        h('label', {}, 'Categoría', categoria),
        h('label', {}, tema.etiqueta, pais)),
      h('fieldset', { class: 'recibe' },
        h('legend', {}, '¿Quién recibe el enlace? (opcional)'),
        h('p', { class: 'ayuda' }, 'Llénalo si el enlace va a otra persona, como la mamá de un niño. Con el número, «Enviar» abre su chat directamente.'),
        h('div', { class: 'campos' },
          h('label', {}, 'Nombre de quien lo recibe', responsable),
          h('label', {}, 'Su número de WhatsApp', telefono))),
      h('div', { class: 'acciones' },
        h('button', { class: 'boton primario', type: 'submit' }, p ? 'Guardar cambios' : 'Agregar persona'),
        h('button', { class: 'boton', type: 'button', onclick: cerrarModal }, 'Cancelar'))));
    nombre.focus();
  }

  function modalQuitar(p) {
    abrirModal('Quitar a ' + p.nombre,
      h('p', {}, p.nombre + ' dejará de participar y ' + alias(p.alias_id).nombre + ' quedará libre.'),
      h('div', { class: 'acciones' },
        h('button', { class: 'boton peligro', type: 'button', onclick: () => accion('DELETE', 'participantes/' + p.id, undefined, p.nombre + ' ya no participa') }, 'Quitar a ' + p.nombre),
        h('button', { class: 'boton', type: 'button', onclick: cerrarModal }, 'Cancelar')));
  }

  /** Lee una lista pegada: el mensaje de WhatsApp («1. Julián — Colombia 🇨🇴») o líneas con punto y coma. */
  function leerLista(texto) {
    const porNombre = Object.fromEntries(tema.alias.map((a) => [sinTildes(a.nombre), a.id]));
    const soloTexto = (t) => (t || '').replace(/[^\p{L}\p{N}\s().'-]/gu, ' ').replace(/\s+/g, ' ').trim();
    const lista = [];
    let categoria = 'adulto';
    for (const cruda of texto.split('\n')) {
      const linea = cruda.trim();
      if (!linea) continue;
      let nombre; let pais; let resp = ''; let tel = ''; let cat = categoria;
      if (linea.includes(';')) {
        const partes = linea.split(';').map((x) => x.trim());
        [nombre, , pais] = partes;
        cat = sinTildes(partes[1] || '').startsWith('n') ? 'nino' : 'adulto';
        resp = partes[3] || '';
        tel = partes[4] || '';
      } else {
        const m = linea.match(/^\s*(?:\d+[.)]|[-•*])?\s*(.+?)\s+[—–-]\s+(.+)$/u);
        if (!m) {
          const titulo = sinTildes(soloTexto(linea));
          if (/\bnin[oa]s?\b/.test(titulo)) categoria = 'nino';
          else if (/\badult[oa]s?\b/.test(titulo)) categoria = 'adulto';
          continue;
        }
        nombre = soloTexto(m[1]);
        pais = m[2];
      }
      const aliasId = porNombre[sinTildes(soloTexto(pais))];
      if (!aliasId) throw new Error('No reconozco «' + soloTexto(pais) + '» en la línea de ' + nombre + '.');
      lista.push({ nombre, categoria: cat, alias_id: aliasId, responsable: resp, telefono: tel });
    }
    return lista;
  }

  function modalLista() {
    const texto = h('textarea', { rows: 10, placeholder: 'ADULTOS\n1. Julián — Colombia\n2. Jessica — Japón\n\nNIÑOS\n1. Sofía — Portugal' });
    abrirModal('Pegar una lista',
      h('p', { class: 'ayuda' }, 'Pega el mensaje del grupo tal cual. Cada persona va en su línea, como «Julián — Colombia», debajo de los títulos Adultos y Niños. Lo demás se ignora.'),
      texto,
      h('div', { class: 'acciones' },
        h('button', {
          class: 'boton primario', type: 'button',
          onclick: () => {
            let lista;
            try { lista = leerLista(texto.value); } catch (e) { avisar(e.message, true); return; }
            if (!lista.length) { avisar('No encontré personas en el texto. Cada una va en su línea, como «Julián — Colombia».', true); return; }
            accion('POST', 'participantes/importar', { lista }, lista.length + ' personas agregadas');
          },
        }, 'Agregar las personas'),
        h('button', { class: 'boton', type: 'button', onclick: cerrarModal }, 'Cancelar')));
    texto.focus();
  }

  // ---------- Exclusiones y sorteo ----------
  function seccionExclusiones() {
    if (!gruposBorrador) gruposBorrador = estado.grupos.map((g) => ({ nombre: g.nombre, miembros: [...g.miembros] }));
    const grupos = gruposBorrador;
    const sinGuardar = JSON.stringify(grupos) !== JSON.stringify(estado.grupos);
    return h('section', { class: 'bloque' },
      h('div', { class: 'bloque-cabeza' },
        h('div', {}, h('h2', {}, 'Exclusiones'), h('p', {}, 'Opcional. Las personas de un mismo grupo no se sacan entre sí: parejas, o papás e hijos.')),
        h('div', { class: 'acciones' },
          h('button', { class: 'boton', type: 'button', onclick: () => { grupos.push({ nombre: '', miembros: [] }); pintar(); } }, 'Agregar un grupo'))),
      grupos.map((g, i) => h('fieldset', { class: 'grupo' },
        h('div', { class: 'grupo-cabeza' },
          h('input', { type: 'text', value: g.nombre, maxLength: 60, placeholder: 'Nombre del grupo', 'aria-label': 'Nombre del grupo', oninput: (ev) => { g.nombre = ev.target.value; } }),
          h('button', { class: 'enlace rojo', type: 'button', onclick: () => { grupos.splice(i, 1); pintar(); } }, 'Quitar grupo')),
        h('div', { class: 'chips' }, estado.participantes.map((p) => h('label', { class: 'chip' },
          h('input', {
            type: 'checkbox', checked: g.miembros.includes(p.id),
            onchange: (ev) => {
              if (ev.target.checked) g.miembros.push(p.id);
              else g.miembros = g.miembros.filter((x) => x !== p.id);
              pintar();
            },
          }), h('span', {}, p.nombre)))))),
      sinGuardar ? h('div', { class: 'acciones' },
        h('button', { class: 'boton primario', type: 'button', onclick: () => accion('PUT', 'exclusiones', { grupos }, 'Exclusiones guardadas') }, 'Guardar exclusiones')) : null);
  }

  function seccionSortear() {
    const n = estado.participantes.length;
    const pendientes = gruposBorrador && JSON.stringify(gruposBorrador) !== JSON.stringify(estado.grupos);
    return h('section', { class: 'bloque sorteo' },
      h('h2', {}, 'Sorteo'),
      h('p', {}, n < 3 ? 'Se necesitan al menos 3 participantes.'
        : 'Se sortea entre ' + n + ' personas, una sola vez. Las parejas quedan ocultas para todos, incluido tú.'),
      pendientes ? h('p', { class: 'error' }, 'Guarda primero las exclusiones.') : null,
      h('button', { class: 'boton primario grande', type: 'button', disabled: n < 3 || !!pendientes, onclick: () => accion('POST', 'sorteo', undefined, 'Sorteo generado') }, 'Sortear ahora'));
  }

  // ---------- Envío ----------
  function mensajeWhatsApp(p) {
    const saludo = p.responsable ? 'Hola ' + p.responsable + ', este es el enlace de ' + p.nombre : '¡Hola ' + p.nombre + '! Este es tu enlace personal';
    return '🎄 ' + saludo + ' para el ' + estado.evento.nombre + '.\n'
      + 'Ábrelo y gira la ruleta para saber a quién le das regalo. Es solo para ti, no lo reenvíes 🤫\n' + p.enlace;
  }

  // En un computador se usa WhatsApp Web; en el celular, el enlace que abre la app.
  function urlWhatsApp(p) {
    const base = esMovil ? 'https://api.whatsapp.com/send' : 'https://web.whatsapp.com/send';
    return base + '?' + (p.telefono ? 'phone=' + p.telefono + '&' : '') + 'text=' + encodeURIComponent(mensajeWhatsApp(p));
  }

  function botonEnviar(p, texto, clase) {
    return h('a', {
      class: clase, href: urlWhatsApp(p), target: esMovil ? '_blank' : 'jplay-whatsapp',
      onclick: () => { if (!p.enviado) setTimeout(() => accion('PUT', 'participantes/' + p.id, { enviado: true }), 300); },
    }, texto);
  }

  function barra(etiqueta, valor, total, clase) {
    const b = h('div', { class: 'medidor-barra' }, h('span', { class: clase }));
    b.firstChild.style.width = (total ? Math.round((valor / total) * 100) : 0) + '%';
    return h('div', { class: 'medidor' }, h('p', {}, h('strong', {}, valor + ' de ' + total), ' ' + etiqueta), b);
  }

  function seccionEnvio() {
    const todos = estado.participantes;
    const enviados = todos.filter((p) => p.enviado).length;
    const consultaron = todos.filter((p) => p.consulto).length;
    const siguiente = todos.find((p) => !p.enviado);
    const filtros = [
      ['todos', 'Todos', todos.length],
      ['sin-enviar', 'Sin enviar', todos.length - enviados],
      ['sin-consultar', 'Sin consultar', todos.length - consultaron],
    ];
    const lista = todos.filter((p) => filtro === 'todos' || (filtro === 'sin-enviar' ? !p.enviado : !p.consulto));
    return h('section', { class: 'bloque' },
      h('div', { class: 'bloque-cabeza' },
        h('div', {}, h('h2', {}, 'Envío y seguimiento'),
          h('p', {}, esMovil ? '«Enviar» abre WhatsApp con el mensaje listo.' : '«Enviar» abre WhatsApp Web con el mensaje listo; solo falta presionar Enter.'))),
      h('div', { class: 'medidores' },
        barra('enlaces enviados', enviados, todos.length, 'azul'),
        barra('personas ya giraron la ruleta', consultaron, todos.length, 'verde')),
      siguiente
        ? h('div', { class: 'siguiente' },
          h('p', {}, 'Sigue ', h('strong', {}, siguiente.nombre), siguiente.responsable ? ' (lo recibe ' + siguiente.responsable + ')' : '', siguiente.telefono ? '' : '. No tiene número guardado: eliges el contacto en WhatsApp.'),
          botonEnviar(siguiente, 'Enviar a ' + (siguiente.responsable || siguiente.nombre), 'boton primario'))
        : h('p', { class: 'listo' }, 'Todos los enlaces están enviados.'),
      h('div', { class: 'filtros', role: 'group', 'aria-label': 'Filtrar la lista' }, filtros.map(([id, nombre, cuenta]) =>
        h('button', { class: 'filtro' + (filtro === id ? ' activo' : ''), type: 'button', 'aria-pressed': String(filtro === id), onclick: () => { filtro = id; pintar(); } }, nombre + ' (' + cuenta + ')'))),
      lista.length
        ? h('div', { class: 'tabla-marco' }, h('table', { class: 'tabla' },
          h('thead', {}, h('tr', {},
            h('th', {}, 'Persona'), h('th', {}, 'Quién recibe el enlace'), h('th', {}, 'Estado'), h('th', { class: 'derecha' }, 'Acciones'))),
          h('tbody', {}, lista.map((p) => h('tr', {},
            celda('Persona', h('span', { class: 'pais-celda' }, h('span', { class: 'bandera-chica', 'aria-hidden': 'true' }, alias(p.alias_id).emoji), h('strong', {}, p.nombre))),
            celda('Quién recibe', celdaRecibe(p), ' ', h('button', { class: 'enlace', type: 'button', onclick: () => modalContacto(p) }, 'Cambiar')),
            celda('Estado', h('span', { class: 'pastilla ' + (p.consulto ? 'ok' : p.enviado ? 'espera' : 'nada') },
              p.consulto ? 'Giró la ruleta el ' + fecha(p.primera_consulta) : p.enviado ? 'Enviado, sin abrir' : 'Sin enviar')),
            h('td', { class: 'derecha celda-acciones' },
              botonEnviar(p, p.enviado ? 'Reenviar' : 'Enviar', 'boton whatsapp'),
              h('button', {
                class: 'boton', type: 'button',
                onclick: async () => {
                  try { await navigator.clipboard.writeText(mensajeWhatsApp(p)); avisar('Mensaje de ' + p.nombre + ' copiado'); }
                  catch (e) { avisar('No se pudo copiar el mensaje.', true); }
                },
              }, 'Copiar'),
              p.enviado ? h('button', { class: 'enlace', type: 'button', onclick: () => accion('PUT', 'participantes/' + p.id, { enviado: false }) }, 'Marcar sin enviar') : null))))))
        : h('p', { class: 'vacio' }, 'No queda nadie en esta lista.'));
  }

  function modalContacto(p) {
    const responsable = h('input', { type: 'text', maxLength: 60, placeholder: 'La misma persona', value: p.responsable });
    const telefono = h('input', { type: 'text', inputMode: 'tel', maxLength: 20, placeholder: 'Ej.: 300 123 4567', value: verTelefono(p.telefono) });
    abrirModal('Quién recibe el enlace de ' + p.nombre,
      h('form', {
        class: 'formulario',
        onsubmit: (ev) => {
          ev.preventDefault();
          accion('PUT', 'participantes/' + p.id, { responsable: responsable.value, telefono: telefono.value }, 'Contacto guardado');
        },
      },
      h('p', { class: 'ayuda' }, 'Déjalo vacío si lo recibe ' + p.nombre + ' y eliges el contacto en WhatsApp. Con el número, «Enviar» abre el chat directamente.'),
      h('label', {}, 'Nombre de quien lo recibe', responsable),
      h('label', {}, 'Su número de WhatsApp', telefono),
      h('div', { class: 'acciones' },
        h('button', { class: 'boton primario', type: 'submit' }, 'Guardar contacto'),
        h('button', { class: 'boton', type: 'button', onclick: cerrarModal }, 'Cancelar'))));
    responsable.focus();
  }

  function seccionReinicio() {
    const consultaron = estado.participantes.filter((p) => p.consulto).length;
    return h('section', { class: 'bloque discreto' },
      h('div', { class: 'bloque-cabeza' },
        h('div', {}, h('h2', {}, 'Reiniciar el sorteo'), h('p', {}, 'Solo si entra o sale alguien. Los enlaces enviados dejan de servir.')),
        h('button', {
          class: 'boton peligro', type: 'button',
          onclick: () => {
            const confirmacion = h('input', { type: 'text', autocomplete: 'off', placeholder: 'REINICIAR' });
            abrirModal('Reiniciar el sorteo',
              h('form', { class: 'formulario', onsubmit: (ev) => { ev.preventDefault(); accion('POST', 'reinicio', { confirmacion: confirmacion.value }, 'Sorteo reiniciado'); } },
                h('p', {}, 'Todos los enlaces enviados dejan de servir. Tendrás que sortear y enviar de nuevo.'),
                consultaron ? h('p', { class: 'error' }, consultaron + (consultaron === 1 ? ' persona ya vio' : ' personas ya vieron') + ' su resultado.') : null,
                h('label', {}, 'Para confirmar, escribe REINICIAR', confirmacion),
                h('div', { class: 'acciones' },
                  h('button', { class: 'boton peligro', type: 'submit' }, 'Reiniciar sorteo'),
                  h('button', { class: 'boton', type: 'button', onclick: cerrarModal }, 'Cancelar'))));
            confirmacion.focus();
          },
        }, 'Reiniciar')));
  }

  cargar();
})();
