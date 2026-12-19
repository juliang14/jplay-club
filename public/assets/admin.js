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
  let paso = 1;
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
    const partes = [].concat(titulo);
    modal = h('dialog', { class: 'modal', 'aria-label': partes.filter((x) => typeof x === 'string').join(' ') },
      h('div', { class: 'modal-cabeza' },
        h('h2', { class: 'pais-celda' }, partes),
        h('button', { class: 'enlace', type: 'button', onclick: cerrarModal }, 'Cerrar')),
      h('div', { class: 'modal-cuerpo' }, contenido, modalError));
    // Cada ventana limpia solo lo suyo: al abrir una desde otra, el cierre de la anterior no debe tocar la nueva.
    const propia = modal;
    propia.addEventListener('close', () => { propia.remove(); if (modal === propia) modal = null; });
    propia.addEventListener('click', (ev) => { if (ev.target === propia) cerrarModal(); });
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
      if (ruta === 'sorteo') paso = 4;
      if (ruta === 'reinicio') paso = 1;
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
      paso = estado.evento.estado === 'borrador' ? 1 : 4;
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

  const porId = (id) => estado.participantes.find((x) => x.id === id) || null;
  const aCargoDe = (id) => estado.participantes.filter((x) => x.tutor_id === id);

  /** Bandera + nombre: así se muestra una persona en todo el panel. */
  function persona(p, fuerte) {
    return h('span', { class: 'pais-celda' },
      bandera(tema, p.alias_id, 'bandera-chica'),
      fuerte ? h('strong', {}, p.nombre) : h('span', {}, p.nombre));
  }

  /**
   * Campo con buscador: se escribe para filtrar y se elige de la lista.
   * opciones: [{ id, texto, emoji, detalle, bloqueada }]
   */
  function buscador(opciones, valorInicial, textoVacio) {
    let valor = valorInicial == null ? '' : String(valorInicial);
    let activa = -1;
    let visibles = [];
    const etiqueta = (o) => o.texto;
    const inicial = opciones.find((o) => String(o.id) === valor);
    const entrada = h('input', { type: 'text', role: 'combobox', autocomplete: 'off', 'aria-expanded': 'false', placeholder: textoVacio, value: inicial ? etiqueta(inicial) : '' });
    const lista = h('ul', { class: 'buscador-lista', role: 'listbox', hidden: true });
    const caja = h('div', { class: 'buscador' }, entrada, lista);

    function elegir(o) {
      valor = String(o.id);
      entrada.value = o.id === '' ? '' : etiqueta(o);
      cerrar();
    }
    function cerrar() { lista.hidden = true; entrada.setAttribute('aria-expanded', 'false'); activa = -1; }
    function abrir(filtrar) {
      const q = filtrar ? sinTildes(entrada.value.replace(/^[^\p{L}\p{N}]+/u, '')) : '';
      visibles = opciones.filter((o) => !q || sinTildes(o.texto).includes(q));
      activa = visibles.findIndex((o) => !o.bloqueada);
      lista.replaceChildren(...(visibles.length ? visibles.map((o, i) => h('li', {
        role: 'option', class: (o.bloqueada ? 'bloqueada ' : '') + (i === activa ? 'activa' : ''), 'aria-disabled': o.bloqueada ? 'true' : null,
        onmousedown: (ev) => { ev.preventDefault(); if (!o.bloqueada) elegir(o); },
      }, o.alias ? bandera(tema, o.alias, 'bandera-chica') : null, h('span', {}, o.texto), o.detalle ? h('small', {}, o.detalle) : null))
        : [h('li', { class: 'bloqueada' }, 'Nada coincide con «' + entrada.value + '»')]));
      lista.hidden = false;
      entrada.setAttribute('aria-expanded', 'true');
    }
    function mover(d) {
      if (lista.hidden) { abrir(false); return; }
      for (let i = 0, n = activa; i < visibles.length; i++) {
        n = (n + d + visibles.length) % visibles.length;
        if (!visibles[n].bloqueada) { activa = n; break; }
      }
      [...lista.children].forEach((li, i) => li.classList.toggle('activa', i === activa));
      if (lista.children[activa]) lista.children[activa].scrollIntoView({ block: 'nearest' });
    }
    entrada.addEventListener('focus', () => { entrada.select(); abrir(false); });
    entrada.addEventListener('input', () => { valor = ''; abrir(true); });
    entrada.addEventListener('blur', () => {
      const o = opciones.find((x) => String(x.id) === valor);
      entrada.value = o && o.id !== '' ? etiqueta(o) : '';
      cerrar();
    });
    entrada.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowDown') { ev.preventDefault(); mover(1); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); mover(-1); }
      else if (ev.key === 'Enter' && !lista.hidden) { ev.preventDefault(); if (visibles[activa] && !visibles[activa].bloqueada) elegir(visibles[activa]); }
      else if (ev.key === 'Escape' && !lista.hidden) { ev.preventDefault(); ev.stopPropagation(); cerrar(); }
    });
    return { el: caja, entrada, valor: () => valor };
  }

  function opcionesTutor(propio) {
    return [{ id: '', texto: 'Sin tutor: recibe su propio enlace' }].concat(
      estado.participantes
        .filter((x) => !propio || x.id !== propio.id)
        .map((x) => ({
          id: x.id, texto: x.nombre, alias: x.alias_id,
          detalle: x.tutor_id ? 'Ya tiene tutor' : (x.categoria === 'nino' ? 'Niño' : ''),
          bloqueada: !!x.tutor_id,
        })));
  }

  // ---------- Pantalla principal ----------
  function pintar() {
    const borrador = estado.evento.estado === 'borrador';
    if (borrador && paso > 3) paso = 3;
    if (!borrador && paso < 3) paso = 4;
    const y = window.scrollY;
    const pantalla = borrador
      ? [seccionParticipantes, seccionExclusiones, seccionSortear][paso - 1]()
      : (paso === 3 ? seccionSorteoHecho() : seccionEnvio());
    app.replaceChildren(
      h('header', { class: 'barra' },
        h('div', { class: 'luces', 'aria-hidden': 'true' }),
        h('div', { class: 'barra-dentro' },
          h('p', { class: 'marca' }, 'JPlay Club'),
          h('button', { class: 'enlace', type: 'button', onclick: async () => { await api('POST', '/admin/logout').catch(() => {}); pintarLogin(); } }, 'Cerrar sesión'))),
      h('main', { class: 'contenido' },
        seccionEvento(borrador),
        pasos(borrador),
        pantalla,
        navegacion(borrador))
    );
    window.scrollTo(0, y);
  }

  const NOMBRES_PASO = ['Participantes', 'Exclusiones', 'Sorteo', 'Envío'];

  // Cambia de paso. Guarda las exclusiones pendientes antes de salir del paso 2.
  async function irA(n) {
    const borrador = estado.evento.estado === 'borrador';
    if (n === paso) return;
    if (!borrador && n < 3) { modalVolver(); return; }
    if (borrador && n === 4) { avisar('Primero haz el sorteo en el paso 3.', true); return; }
    if (borrador && paso === 2 && gruposBorrador && JSON.stringify(gruposBorrador) !== JSON.stringify(estado.grupos)) {
      if (!(await accion('PUT', 'exclusiones', { grupos: gruposBorrador }, 'Exclusiones guardadas'))) return;
    }
    paso = n;
    pintar();
    window.scrollTo({ top: 0 });
  }

  function navegacion(borrador) {
    const atras = (n) => h('button', { class: 'boton', type: 'button', onclick: () => irA(n) }, 'Volver a ' + NOMBRES_PASO[n - 1].toLowerCase());
    const sigue = (n) => h('button', { class: 'boton primario', type: 'button', onclick: () => irA(n) }, 'Continuar con ' + NOMBRES_PASO[n - 1].toLowerCase());
    let botones = [];
    if (borrador) botones = paso === 1 ? [h('span', {}), sigue(2)] : paso === 2 ? [atras(1), sigue(3)] : [atras(2), h('span', {})];
    else botones = paso === 3 ? [h('span', {}), sigue(4)] : [atras(3), h('span', {})];
    return h('nav', { class: 'navegacion', 'aria-label': 'Pasos' }, botones);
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
    const detalles = [
      n + (n === 1 ? ' persona' : ' personas'),
      estado.grupos.length ? estado.grupos.length + (estado.grupos.length === 1 ? ' grupo' : ' grupos') : 'Opcional',
      borrador ? 'Pendiente' : 'Generado',
      borrador ? 'Después de sortear' : enviados + ' de ' + n + ' enviados',
    ];
    // Hecho: los pasos anteriores al actual, y todo lo previo al envío cuando ya se sorteó.
    return h('ol', { class: 'pasos' }, NOMBRES_PASO.map((nombre, i) => {
      const numero = i + 1;
      const actual = numero === paso;
      const hecho = !actual && (borrador ? numero < paso : numero <= 3);
      return h('li', { class: actual ? 'actual' : hecho ? 'hecho' : '' },
        h('button', { type: 'button', 'aria-current': actual ? 'step' : null, onclick: () => irA(numero) },
          h('span', { class: 'paso-numero', 'aria-hidden': 'true' }, hecho ? '✓' : String(numero)),
          h('span', { class: 'paso-texto' }, h('strong', {}, nombre), h('span', {}, detalles[i]))));
    }));
  }

  // Volver a editar participantes o exclusiones: el sorteo actual deja de valer.
  function modalVolver() {
    const enviados = estado.participantes.filter((p) => p.enviado).length;
    const consultaron = estado.participantes.filter((p) => p.consulto).length;
    const hayRiesgo = enviados > 0 || consultaron > 0;
    const confirmacion = h('input', { type: 'text', autocomplete: 'off', placeholder: 'REINICIAR' });
    abrirModal('Cambiar participantes o exclusiones',
      h('form', {
        class: 'formulario',
        onsubmit: (ev) => { ev.preventDefault(); accion('POST', 'reinicio', { confirmacion: hayRiesgo ? confirmacion.value : 'REINICIAR' }, 'Puedes editar. Al terminar, sortea de nuevo.'); },
      },
      h('p', {}, 'Vuelves a los pasos 1 y 2 con todo lo que ya cargaste. El sorteo actual se borra y, cuando termines, se hace uno nuevo.'),
      hayRiesgo ? h('p', { class: 'error' }, 'Ya enviaste ' + enviados + (enviados === 1 ? ' enlace' : ' enlaces') + ' y ' + consultaron + (consultaron === 1 ? ' persona giró' : ' personas giraron') + ' la ruleta. Esos enlaces dejarán de servir y tendrás que enviar todos otra vez.') : h('p', { class: 'ayuda' }, 'Aún no has enviado ningún enlace, así que nadie se ve afectado.'),
      hayRiesgo ? h('label', {}, 'Para confirmar, escribe REINICIAR', confirmacion) : null,
      h('div', { class: 'acciones' },
        h('button', { class: 'boton ' + (hayRiesgo ? 'peligro' : 'primario'), type: 'submit' }, 'Volver a editar'),
        h('button', { class: 'boton', type: 'button', onclick: cerrarModal }, 'Cancelar'))));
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
            h('th', {}, tema.etiqueta), h('th', {}, 'Nombre'), h('th', {}, 'Categoría'), h('th', {}, 'WhatsApp'), h('th', {}, 'Tutor'), h('th', { class: 'derecha' }, 'Acciones'))),
          h('tbody', {}, lista.map((p) => h('tr', {},
            celda(tema.etiqueta, h('span', { class: 'pais-celda' }, bandera(tema, p.alias_id, 'bandera-chica'), alias(p.alias_id).nombre)),
            celda('Nombre', h('strong', {}, p.nombre), h('div', {}, etiquetaDeseos(p))),
            celda('Categoría', p.categoria === 'nino' ? 'Niño' : 'Adulto'),
            celda('WhatsApp', p.telefono ? verTelefono(p.telefono) : h('span', { class: 'tenue' }, 'Sin número')),
            celda('Tutor', p.tutor_id && porId(p.tutor_id) ? persona(porId(p.tutor_id)) : h('span', { class: 'tenue' }, 'Sin tutor')),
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
    const pais = buscador(tema.alias.map((a) => {
      const ocupado = usados.has(a.id) && !(p && a.id === p.alias_id);
      return { id: a.id, texto: a.nombre, alias: a.id, detalle: ocupado ? 'Ya asignado' : '', bloqueada: ocupado };
    }), p ? p.alias_id : '', 'Escribe para buscar');
    const telefono = h('input', { type: 'text', inputMode: 'tel', maxLength: 20, placeholder: 'Ej.: 300 123 4567', value: p ? verTelefono(p.telefono) : '' });
    const tutor = buscador(opcionesTutor(p), p ? (p.tutor_id || '') : '', 'Sin tutor');
    const deseos = campoDeseos(p ? p.deseos : []);
    abrirModal(p ? ['Editar a', bandera(tema, p.alias_id, 'bandera-chica'), p.nombre] : 'Agregar persona',
      h('form', {
        class: 'formulario',
        onsubmit: (ev) => {
          ev.preventDefault();
          if (!pais.valor()) { avisar('Elige el ' + tema.etiqueta.toLowerCase() + ' de la lista.', true); pais.entrada.focus(); return; }
          const datos = { nombre: nombre.value, categoria: categoria.value, alias_id: pais.valor(), telefono: telefono.value, tutor_id: tutor.valor() || null, deseos: deseos.value };
          if (p) accion('PUT', 'participantes/' + p.id, datos, 'Cambios guardados');
          else accion('POST', 'participantes', datos, nombre.value.trim() + ' ya participa');
        },
      },
      h('label', {}, 'Nombre', nombre),
      h('div', { class: 'campos' },
        h('label', {}, tema.etiqueta, pais.el),
        h('label', {}, 'Categoría', categoria)),
      h('label', {}, 'Su WhatsApp (opcional)', telefono, h('small', { class: 'ayuda' }, 'Con el número, «Enviar» abre su chat directamente. Sin número, eliges el contacto en WhatsApp.')),
      h('label', {}, 'Tutor (opcional)', tutor.el, h('small', { class: 'ayuda' }, 'Para niños o personas sin WhatsApp: el tutor recibe un solo mensaje con su enlace y el de quienes tiene a cargo.')),
      h('label', {}, 'Ideas de regalo (opcional)', deseos, h('small', { class: 'ayuda' }, AYUDA_DESEOS)),
      h('div', { class: 'acciones' },
        h('button', { class: 'boton primario', type: 'submit' }, p ? 'Guardar cambios' : 'Agregar persona'),
        h('button', { class: 'boton', type: 'button', onclick: cerrarModal }, 'Cancelar'))));
    nombre.focus();
  }

  const AYUDA_DESEOS = 'Una idea por línea, hasta 8. Las ve quien le da regalo, y cada persona también puede escribirlas desde su enlace.';

  function campoDeseos(lista) {
    return h('textarea', { rows: 4, maxLength: 1000, placeholder: 'Un libro de cocina\nAudífonos\nTalla M, colores oscuros', value: (lista || []).join('\n') });
  }

  function etiquetaDeseos(p) {
    const n = (p.deseos || []).length;
    return h('button', { class: 'enlace chico regalos' + (n ? '' : ' vacio-regalos'), type: 'button', onclick: () => modalDeseos(p) },
      n ? '🎁 ' + n + (n === 1 ? ' idea de regalo' : ' ideas de regalo') : 'Agregar ideas de regalo');
  }

  function modalDeseos(p) {
    const deseos = campoDeseos(p.deseos);
    abrirModal(['Ideas de regalo para', bandera(tema, p.alias_id, 'bandera-chica'), p.nombre],
      h('form', {
        class: 'formulario',
        onsubmit: (ev) => { ev.preventDefault(); accion('PUT', 'participantes/' + p.id, { deseos: deseos.value }, 'Ideas de regalo guardadas'); },
      },
      h('label', {}, 'Qué le gustaría recibir', deseos, h('small', { class: 'ayuda' }, AYUDA_DESEOS)),
      h('div', { class: 'acciones' },
        h('button', { class: 'boton primario', type: 'submit' }, 'Guardar ideas'),
        h('button', { class: 'boton', type: 'button', onclick: cerrarModal }, 'Cancelar'))));
    deseos.focus();
  }

  function modalQuitar(p) {
    const cargo = aCargoDe(p.id);
    abrirModal(['Quitar a', bandera(tema, p.alias_id, 'bandera-chica'), p.nombre],
      h('p', {}, p.nombre + ' dejará de participar y ' + alias(p.alias_id).nombre + ' quedará libre.'),
      cargo.length ? h('p', { class: 'error' }, 'Es tutor de ' + cargo.map((x) => x.nombre).join(', ') + ', que quedarán sin tutor.') : null,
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
      let nombre; let pais; let tutor = ''; let tel = ''; let cat = categoria;
      if (linea.includes(';')) {
        const partes = linea.split(';').map((x) => x.trim());
        [nombre, , pais] = partes;
        cat = sinTildes(partes[1] || '').startsWith('n') ? 'nino' : 'adulto';
        tutor = partes[3] || '';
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
      lista.push({ nombre, categoria: cat, alias_id: aliasId, tutor, telefono: tel });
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
          }), bandera(tema, p.alias_id, 'bandera-mini'), h('span', {}, p.nombre)))))),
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

  function seccionSorteoHecho() {
    const ev = estado.evento;
    return h('section', { class: 'bloque' },
      h('div', { class: 'bloque-cabeza' },
        h('div', {}, h('h2', {}, 'Sorteo generado'),
          h('p', {}, 'Se sortearon ' + estado.participantes.length + ' personas' + (ev.sorteado_en ? ' el ' + fecha(ev.sorteado_en) : '') + '. Cada una tiene asignado a quién le da regalo.'))),
      h('div', { class: 'siguiente' },
        h('p', {}, h('strong', {}, 'Ver cómo quedó el sorteo. '), 'Muestra quién le regala a quién. Si tú también juegas, verás tu propio resultado y el de todos.'),
        h('button', { class: 'boton', type: 'button', onclick: modalResultado }, 'Ver el resultado')),
      h('p', { class: 'ayuda' }, '¿Entró o salió alguien, o falta una exclusión? ', h('button', { class: 'enlace', type: 'button', onclick: modalVolver }, 'Cambiar participantes o exclusiones')));
  }

  function modalResultado() {
    abrirModal('Ver el resultado del sorteo',
      h('p', {}, 'Vas a ver quién le regala a quién. Deja de ser secreto para ti: si participas, verás también quién te regala.'),
      h('p', { class: 'ayuda' }, 'Queda registrado cada vez que se consulta.'),
      h('div', { class: 'acciones' },
        h('button', {
          class: 'boton primario', type: 'button',
          onclick: async () => {
            try {
              const r = await api('POST', '/admin/sorteo/resultado');
              const orden = new Map(estado.participantes.map((p, i) => [p.id, i]));
              const pares = r.pares.filter((x) => porId(x.da) && porId(x.recibe)).sort((a, b) => orden.get(a.da) - orden.get(b.da));
              abrirModal('Resultado del sorteo',
                h('div', { class: 'tabla-marco' }, h('table', { class: 'tabla resultado' },
                  h('thead', {}, h('tr', {}, h('th', {}, 'Quién regala'), h('th', { 'aria-hidden': 'true' }), h('th', {}, 'A quién'))),
                  h('tbody', {}, pares.map((x) => h('tr', {},
                    h('td', {}, persona(porId(x.da), true)),
                    h('td', { class: 'flecha', 'aria-hidden': 'true' }, '🎁'),
                    h('td', {}, persona(porId(x.recibe), true))))))),
                h('div', { class: 'acciones' }, h('button', { class: 'boton primario', type: 'button', onclick: cerrarModal }, 'Ocultar')));
            } catch (e) { avisar(e.message, true); }
          },
        }, 'Sí, mostrar el resultado'),
        h('button', { class: 'boton', type: 'button', onclick: cerrarModal }, 'Cancelar')));
  }

  // ---------- Envío ----------
  // Un solo mensaje por destinatario: su enlace y, si es tutor, el de cada persona a su cargo.
  function mensajeWhatsApp(p) {
    const ev = estado.evento;
    const cargo = aCargoDe(p.id);
    const lineas = [
      '🎄✨ *' + ev.nombre + '* ✨🎄',
      '',
      '¡Hola, *' + p.nombre + '*! ' + alias(p.alias_id).emoji,
      'Llegó el momento: tu amigo secreto ya te está esperando 🎁',
      '',
      '🎡 Abre tu enlace y *gira la ruleta* para descubrir a quién le das regalo:',
      '👉 ' + p.enlace,
    ];
    if (cargo.length) {
      lineas.push('', '🧑‍🤝‍🧑 *También tienes ' + (cargo.length === 1 ? 'un enlace' : cargo.length + ' enlaces') + ' a tu cargo.* Ábrelos por separado, con cada uno:');
      cargo.forEach((c) => lineas.push('', alias(c.alias_id).emoji + ' *' + c.nombre + '*', '👉 ' + c.enlace));
    }
    lineas.push('', '📝 En tu enlace también puedes *dejar tus ideas de regalo*, para ayudarle a quien te regala.', '');
    if (ev.nota) lineas.push('💰 ' + ev.nota);
    lineas.push('🤫 ' + (cargo.length ? 'Cada enlace es personal: no los reenvíes ni los muestres.' : 'Es solo para ti: no lo reenvíes ni lo muestres.'));
    lineas.push('', '¡Que empiece el juego! 🌟');
    return lineas.join('\n');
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

  function pastillaEstado(p) {
    const tutor = p.tutor_id ? porId(p.tutor_id) : null;
    if (p.consulto) return [h('span', { class: 'pastilla ok' }, 'Giró la ruleta'), h('small', {}, fecha(p.primera_consulta))];
    if (p.enviado) {
      return [h('span', { class: 'pastilla espera' }, 'Enviado, sin abrir'),
        tutor ? null : h('button', { class: 'enlace chico', type: 'button', onclick: () => accion('PUT', 'participantes/' + p.id, { enviado: false }) }, 'Deshacer')];
    }
    return h('span', { class: 'pastilla nada' }, 'Sin enviar');
  }

  function seccionEnvio() {
    const todos = estado.participantes;
    const destinatarios = todos.filter((p) => !p.tutor_id || !porId(p.tutor_id));
    const enviados = todos.filter((p) => p.enviado).length;
    const consultaron = todos.filter((p) => p.consulto).length;
    const siguiente = destinatarios.find((p) => !p.enviado);
    const filtros = [
      ['todos', 'Todos', todos.length],
      ['sin-enviar', 'Sin enviar', todos.length - enviados],
      ['sin-consultar', 'Sin girar la ruleta', todos.length - consultaron],
    ];
    const pasa = (p) => filtro === 'todos' || (filtro === 'sin-enviar' ? !p.enviado : !p.consulto);
    // Cada destinatario va seguido de las personas que tiene a cargo.
    const filas = [];
    destinatarios.forEach((d) => {
      if (pasa(d)) filas.push(d);
      aCargoDe(d.id).forEach((c) => { if (pasa(c)) filas.push(c); });
    });
    return h('section', { class: 'bloque' },
      h('div', { class: 'bloque-cabeza' },
        h('div', {}, h('h2', {}, 'Envío y seguimiento'),
          h('p', {}, (esMovil ? '«Enviar» abre WhatsApp con el mensaje listo.' : '«Enviar» abre WhatsApp Web con el mensaje listo; solo falta presionar Enter.') + ' Son ' + destinatarios.length + ' mensajes para ' + todos.length + ' personas.'))),
      h('div', { class: 'medidores' },
        barra('enlaces enviados', enviados, todos.length, 'azul'),
        barra('personas ya giraron la ruleta', consultaron, todos.length, 'verde')),
      siguiente
        ? h('div', { class: 'siguiente' },
          h('p', {}, 'Sigue ', persona(siguiente, true),
            aCargoDe(siguiente.id).length ? [' con ', aCargoDe(siguiente.id).map((c, i) => [i ? ', ' : '', persona(c)])] : null,
            siguiente.telefono ? '' : '. Sin número guardado: eliges el contacto en WhatsApp.'),
          botonEnviar(siguiente, 'Enviar a ' + siguiente.nombre, 'boton primario'))
        : h('p', { class: 'listo' }, '✅ Todos los enlaces están enviados.'),
      h('div', { class: 'filtros', role: 'group', 'aria-label': 'Filtrar la lista' }, filtros.map(([id, nombre, cuenta]) =>
        h('button', { class: 'filtro' + (filtro === id ? ' activo' : ''), type: 'button', 'aria-pressed': String(filtro === id), onclick: () => { filtro = id; pintar(); } }, nombre + ' (' + cuenta + ')'))),
      filas.length
        ? h('div', { class: 'tabla-marco' }, h('table', { class: 'tabla envio' },
          h('thead', {}, h('tr', {},
            h('th', {}, 'Persona'), h('th', {}, 'Recibe el mensaje'), h('th', {}, 'Estado'), h('th', { class: 'derecha' }, 'Acciones'))),
          h('tbody', {}, filas.map((p) => {
            const tutor = p.tutor_id ? porId(p.tutor_id) : null;
            const cargo = aCargoDe(p.id);
            const cambiar = h('button', { class: 'enlace chico', type: 'button', onclick: () => modalContacto(p) }, 'Cambiar');
            return h('tr', { class: tutor ? 'a-cargo' : '' },
              celda('Persona', h('span', { class: 'persona-fila' }, tutor ? h('span', { class: 'rama', 'aria-hidden': 'true' }, '↳') : null, persona(p, true)), h('div', { class: tutor ? 'bajo-rama' : '' }, etiquetaDeseos(p))),
              celda('Recibe el mensaje', h('div', { class: 'recibe-celda' },
                h('div', { class: 'recibe-linea' },
                  tutor ? [h('span', { class: 'tenue' }, 'Su tutor'), persona(tutor)]
                    : (p.telefono ? h('span', { class: 'numero' }, verTelefono(p.telefono)) : h('span', { class: 'tenue' }, 'Eliges el contacto')),
                  cambiar),
                cargo.length ? h('small', { class: 'incluye' }, 'Con ', cargo.map((c, i) => [i ? ', ' : '', h('span', { class: 'junto' }, bandera(tema, c.alias_id, 'bandera-mini'), ' ' + c.nombre)])) : null)),
              celda('Estado', pastillaEstado(p)),
              h('td', { class: 'derecha celda-acciones' },
                tutor ? h('span', { class: 'tenue' }, 'Va con ' + tutor.nombre) : [
                  botonEnviar(p, p.enviado ? 'Reenviar' : 'Enviar', 'boton whatsapp'),
                  h('button', {
                    class: 'boton', type: 'button',
                    onclick: async () => {
                      try { await navigator.clipboard.writeText(mensajeWhatsApp(p)); avisar('Mensaje de ' + p.nombre + ' copiado'); }
                      catch (e) { avisar('No se pudo copiar el mensaje.', true); }
                    },
                  }, 'Copiar'),
                ]));
          }))))
        : h('p', { class: 'vacio' }, 'No queda nadie en esta lista.'),
      h('p', { class: 'ayuda' }, '¿Entró o salió alguien? ', h('button', { class: 'enlace', type: 'button', onclick: modalVolver }, 'Cambiar participantes o exclusiones')));
  }

  function modalContacto(p) {
    const telefono = h('input', { type: 'text', inputMode: 'tel', maxLength: 20, placeholder: 'Ej.: 300 123 4567', value: verTelefono(p.telefono) });
    const esTutor = aCargoDe(p.id).length > 0;
    const tutor = buscador(opcionesTutor(p), p.tutor_id || '', 'Sin tutor');
    abrirModal(['Cómo recibe su enlace', bandera(tema, p.alias_id, 'bandera-chica'), p.nombre],
      h('form', {
        class: 'formulario',
        onsubmit: (ev) => {
          ev.preventDefault();
          accion('PUT', 'participantes/' + p.id, esTutor ? { telefono: telefono.value } : { telefono: telefono.value, tutor_id: tutor.valor() || null }, 'Contacto guardado');
        },
      },
      h('label', {}, 'Su WhatsApp (opcional)', telefono, h('small', { class: 'ayuda' }, 'Con el número, «Enviar» abre su chat directamente.')),
      esTutor
        ? h('p', { class: 'ayuda' }, 'Es tutor de ' + aCargoDe(p.id).map((c) => c.nombre).join(', ') + ', así que no puede tener tutor.')
        : h('label', {}, 'Tutor (opcional)', tutor.el, h('small', { class: 'ayuda' }, 'El tutor recibe un solo mensaje con su enlace y el de quienes tiene a cargo.')),
      h('div', { class: 'acciones' },
        h('button', { class: 'boton primario', type: 'submit' }, 'Guardar'),
        h('button', { class: 'boton', type: 'button', onclick: cerrarModal }, 'Cancelar'))));
    telefono.focus();
  }

  cargar();
})();
