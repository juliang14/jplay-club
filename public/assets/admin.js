'use strict';

(function () {
  const app = document.getElementById('app');
  const aviso = document.getElementById('aviso');
  let estado = null;
  let tema = null;
  let editando = null;
  let gruposBorrador = null;
  let filtro = 'todos';
  let temporizador = null;
  let avisoTemporizador = null;

  function avisar(texto, esError) {
    aviso.textContent = texto;
    aviso.className = 'aviso' + (esError ? ' aviso-error' : '');
    aviso.hidden = false;
    clearTimeout(avisoTemporizador);
    avisoTemporizador = setTimeout(() => { aviso.hidden = true; }, esError ? 7000 : 2600);
  }

  async function accion(metodo, ruta, cuerpo, mensajeOk) {
    try {
      estado = await api(metodo, '/admin/' + ruta, cuerpo);
      if (ruta !== 'evento') gruposBorrador = null;
      if (mensajeOk) avisar(mensajeOk);
      pintar();
      return true;
    } catch (e) {
      if (e.estado === 401) pintarLogin();
      else avisar(e.message, true);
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
      h('p', { class: 'marca' }, 'JPlay Club'),
      h('h1', {}, 'Entra para organizar el juego'),
      h('label', {}, 'Usuario', usuario),
      h('label', {}, 'Contraseña', clave),
      error,
      h('button', { class: 'boton primario', type: 'submit' }, 'Entrar'))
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
    if (!estado || estado.evento.estado !== 'sorteado' || document.hidden) return;
    if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
    try { estado = await api('GET', '/admin/evento'); pintar(); } catch (e) { /* se reintenta luego */ }
  }

  function alias(id) {
    return tema.porId[id] || { nombre: id, emoji: '🏳️' };
  }

  function fecha(iso) {
    if (!iso) return '';
    return new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  }

  // ---------- Pantalla principal ----------
  function pintar() {
    const ev = estado.evento;
    const borrador = ev.estado === 'borrador';
    const y = window.scrollY;
    app.replaceChildren(
      h('header', { class: 'barra' },
        h('div', { class: 'barra-dentro' },
          h('p', { class: 'marca' }, 'JPlay Club'),
          h('button', { class: 'enlace', type: 'button', onclick: async () => { await api('POST', '/admin/logout').catch(() => {}); pintarLogin(); } }, 'Cerrar sesión'))),
      h('main', { class: 'contenido' },
        h('div', { class: 'titulo' },
          h('h1', {}, ev.nombre),
          h('p', {}, ev.nota || 'Sin nota para los participantes')),
        pasos(borrador),
        borrador ? seccionParticipantes() : seccionEnvio(),
        borrador ? seccionExclusiones() : null,
        borrador ? seccionSortear() : null,
        seccionEvento(ev, borrador),
        borrador ? null : seccionReinicio())
    );
    window.scrollTo(0, y);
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

  function seccionEvento(ev, borrador) {
    const nombre = h('input', { type: 'text', value: ev.nombre, maxLength: 80 });
    const nota = h('input', { type: 'text', value: ev.nota, maxLength: 300, placeholder: 'Ej.: Cuota del regalo: $50.000' });
    const mostrar = h('input', { type: 'checkbox', checked: ev.mostrar_nombre });
    const cruce = h('input', { type: 'checkbox', checked: ev.sin_parejas_cruzadas, disabled: !borrador });
    return h('details', { class: 'bloque plegable' },
      h('summary', {}, 'Datos del evento'),
      h('div', { class: 'campos' },
        h('label', {}, 'Nombre del evento', nombre),
        h('label', {}, 'Nota que ven los participantes', nota)),
      h('label', { class: 'casilla' }, mostrar, 'Al revelar, mostrar también el nombre de la persona'),
      h('label', { class: 'casilla' }, cruce, 'Evitar parejas cruzadas (que A le regale a B y B a A)'),
      h('button', {
        class: 'boton', type: 'button',
        onclick: () => {
          const datos = { nombre: nombre.value, nota: nota.value, mostrar_nombre: mostrar.checked };
          if (borrador) datos.sin_parejas_cruzadas = cruce.checked;
          accion('PUT', 'evento', datos, 'Evento guardado');
        },
      }, 'Guardar datos'));
  }

  function selectAlias(valor, usados) {
    return h('select', { required: true },
      h('option', { value: '' }, 'Elegir…'),
      tema.alias.map((a) => h('option', { value: a.id, selected: a.id === valor, disabled: usados.has(a.id) && a.id !== valor }, a.emoji + ' ' + a.nombre)));
  }

  function seccionParticipantes() {
    const lista = estado.participantes;
    const usados = new Set(lista.map((p) => p.alias_id));
    const actual = editando ? lista.find((p) => p.id === editando) : null;
    const nombre = h('input', { type: 'text', maxLength: 60, required: true, value: actual ? actual.nombre : '' });
    const categoria = h('select', {},
      h('option', { value: 'adulto', selected: !actual || actual.categoria === 'adulto' }, 'Adulto'),
      h('option', { value: 'nino', selected: !!actual && actual.categoria === 'nino' }, 'Niño'));
    const pais = selectAlias(actual ? actual.alias_id : '', usados);
    const responsable = h('input', { type: 'text', maxLength: 60, placeholder: 'Opcional', value: actual ? actual.responsable : '' });

    const formulario = h('form', {
      class: 'alta',
      onsubmit: async (ev) => {
        ev.preventDefault();
        const datos = { nombre: nombre.value, categoria: categoria.value, alias_id: pais.value, responsable: responsable.value };
        const ok = actual
          ? await accion('PUT', 'participantes/' + actual.id, datos, 'Cambios guardados')
          : await accion('POST', 'participantes', datos, 'Participante agregado');
        if (ok) { editando = null; pintar(); }
      },
    },
    h('h3', {}, actual ? 'Editar a ' + actual.nombre : 'Agregar una persona'),
    h('div', { class: 'campos cuatro' },
      h('label', {}, 'Nombre', nombre),
      h('label', {}, 'Categoría', categoria),
      h('label', {}, tema.etiqueta, pais),
      h('label', {}, 'Enviar su enlace a', responsable)),
    h('div', { class: 'acciones' },
      h('button', { class: 'boton primario', type: 'submit' }, actual ? 'Guardar cambios' : 'Agregar'),
      actual ? h('button', { class: 'boton', type: 'button', onclick: () => { editando = null; pintar(); } }, 'Cancelar') : null));

    const adultos = lista.filter((p) => p.categoria === 'adulto').length;
    return h('section', { class: 'bloque' },
      h('div', { class: 'bloque-cabeza' },
        h('h2', {}, 'Participantes'),
        h('p', {}, lista.length ? adultos + ' adultos y ' + (lista.length - adultos) + ' niños' : 'Aún no hay nadie')),
      lista.length
        ? h('ul', { class: 'personas' }, lista.map((p) => h('li', { class: p.id === editando ? 'editando' : '' },
          h('span', { class: 'bandera-chica', 'aria-hidden': 'true' }, alias(p.alias_id).emoji),
          h('span', { class: 'quien' },
            h('strong', {}, p.nombre),
            h('small', {}, alias(p.alias_id).nombre + (p.categoria === 'nino' ? ', niño' : '') + (p.responsable ? '. Enlace para ' + p.responsable : ''))),
          h('button', { class: 'enlace', type: 'button', onclick: () => { editando = p.id; pintar(); } }, 'Editar'),
          h('button', { class: 'enlace rojo', type: 'button', onclick: () => accion('DELETE', 'participantes/' + p.id, undefined, p.nombre + ' ya no participa') }, 'Quitar'))))
        : h('p', { class: 'vacio' }, 'Agrega a las personas una por una, o pega la lista completa en «Importar una lista».'),
      formulario,
      seccionImportar());
  }

  function seccionImportar() {
    const texto = h('textarea', { rows: 5, placeholder: 'Julián; adulto; Colombia\nSofía; niño; Portugal; Mamá de Sofía' });
    return h('details', { class: 'plegable interno' },
      h('summary', {}, 'Importar una lista'),
      h('p', { class: 'ayuda' }, 'Una persona por línea, con los datos separados por punto y coma: nombre; adulto o niño; ' + tema.etiqueta.toLowerCase() + '; a quién se le envía el enlace (opcional).'),
      texto,
      h('button', {
        class: 'boton', type: 'button',
        onclick: async () => {
          const porNombre = Object.fromEntries(tema.alias.map((a) => [sinTildes(a.nombre), a.id]));
          const lista = [];
          for (const linea of texto.value.split('\n').map((l) => l.trim()).filter(Boolean)) {
            const [nombre, cat, pais, resp] = linea.split(';').map((x) => (x || '').trim());
            const aliasId = porNombre[sinTildes(pais || '')];
            if (!aliasId) { avisar('No reconozco «' + (pais || '') + '» en la línea de ' + nombre + '.', true); return; }
            lista.push({ nombre, categoria: sinTildes(cat || '').startsWith('n') ? 'nino' : 'adulto', alias_id: aliasId, responsable: resp || '' });
          }
          if (!lista.length) { avisar('Pega primero la lista.', true); return; }
          if (await accion('POST', 'participantes/importar', { lista }, lista.length + ' personas importadas')) texto.value = '';
        },
      }, 'Importar'));
  }

  function seccionExclusiones() {
    if (!gruposBorrador) gruposBorrador = estado.grupos.map((g) => ({ nombre: g.nombre, miembros: [...g.miembros] }));
    const grupos = gruposBorrador;
    const sinGuardar = JSON.stringify(grupos) !== JSON.stringify(estado.grupos);
    return h('section', { class: 'bloque' },
      h('div', { class: 'bloque-cabeza' },
        h('h2', {}, 'Exclusiones'),
        h('p', {}, 'Opcional')),
      h('p', { class: 'ayuda' }, 'Las personas de un mismo grupo no se sacan entre sí. Sirve para parejas, o para papás e hijos.'),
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
      h('div', { class: 'acciones' },
        h('button', { class: 'boton', type: 'button', onclick: () => { grupos.push({ nombre: '', miembros: [] }); pintar(); } }, 'Agregar un grupo'),
        sinGuardar ? h('button', { class: 'boton primario', type: 'button', onclick: () => accion('PUT', 'exclusiones', { grupos }, 'Exclusiones guardadas') }, 'Guardar exclusiones') : null));
  }

  function seccionSortear() {
    const n = estado.participantes.length;
    const pendientes = gruposBorrador && JSON.stringify(gruposBorrador) !== JSON.stringify(estado.grupos);
    const listo = n >= 3 && !pendientes;
    return h('section', { class: 'bloque sorteo' },
      h('h2', {}, 'Sorteo'),
      h('p', {}, n < 3 ? 'Se necesitan al menos 3 participantes.'
        : 'Se sortea entre ' + n + ' personas, una sola vez. Las parejas quedan ocultas para todos, incluido tú.'),
      pendientes ? h('p', { class: 'error' }, 'Guarda primero las exclusiones.') : null,
      h('button', { class: 'boton primario grande', type: 'button', disabled: !listo, onclick: () => accion('POST', 'sorteo', undefined, 'Sorteo generado') }, 'Sortear ahora'));
  }

  function mensajeWhatsApp(p) {
    const saludo = p.responsable ? 'Hola ' + p.responsable + ', este es el enlace de ' + p.nombre : '¡Hola ' + p.nombre + '! Este es tu enlace personal';
    return '🎄 ' + saludo + ' para el ' + estado.evento.nombre + '.\n'
      + 'Ábrelo y toca «Descubrir mi amigo secreto» para saber a quién le das regalo. Es solo para ti, no lo reenvíes 🤫\n' + p.enlace;
  }

  function barra(etiqueta, valor, total, clase) {
    const b = h('div', { class: 'medidor-barra' }, h('span', { class: clase }));
    b.firstChild.style.width = (total ? Math.round((valor / total) * 100) : 0) + '%';
    return h('div', { class: 'medidor' },
      h('p', {}, h('strong', {}, valor + ' de ' + total), ' ' + etiqueta), b);
  }

  function seccionEnvio() {
    const todos = estado.participantes;
    const enviados = todos.filter((p) => p.enviado).length;
    const consultaron = todos.filter((p) => p.consulto).length;
    const filtros = [
      ['todos', 'Todos', todos.length],
      ['sin-enviar', 'Sin enviar', todos.length - enviados],
      ['sin-consultar', 'Sin consultar', todos.length - consultaron],
    ];
    const lista = todos.filter((p) => filtro === 'todos' || (filtro === 'sin-enviar' ? !p.enviado : !p.consulto));
    return h('section', { class: 'bloque' },
      h('div', { class: 'bloque-cabeza' }, h('h2', {}, 'Envío y seguimiento')),
      h('div', { class: 'medidores' },
        barra('enlaces enviados', enviados, todos.length, 'azul'),
        barra('personas ya consultaron', consultaron, todos.length, 'verde')),
      h('p', { class: 'ayuda' }, '«Enviar» abre tu WhatsApp con el mensaje listo para que elijas el contacto. Aquí no se guarda ningún número.'),
      h('div', { class: 'filtros', role: 'group', 'aria-label': 'Filtrar la lista' }, filtros.map(([id, nombre, cuenta]) =>
        h('button', { class: 'filtro' + (filtro === id ? ' activo' : ''), type: 'button', 'aria-pressed': String(filtro === id), onclick: () => { filtro = id; pintar(); } }, nombre + ' (' + cuenta + ')'))),
      lista.length ? h('ul', { class: 'personas' }, lista.map((p) => h('li', {},
        h('span', { class: 'bandera-chica', 'aria-hidden': 'true' }, alias(p.alias_id).emoji),
        h('span', { class: 'quien' },
          h('strong', {}, p.nombre),
          h('small', {}, p.responsable ? 'Enviar a ' + p.responsable : alias(p.alias_id).nombre)),
        h('span', { class: 'pastilla ' + (p.consulto ? 'ok' : p.enviado ? 'espera' : 'nada') },
          p.consulto ? 'Consultó el ' + fecha(p.primera_consulta) : p.enviado ? 'Enviado, sin consultar' : 'Sin enviar'),
        h('span', { class: 'fila-acciones' },
          h('a', {
            class: 'boton whatsapp', href: 'https://wa.me/?text=' + encodeURIComponent(mensajeWhatsApp(p)), target: '_blank', rel: 'noopener noreferrer',
            onclick: () => { if (!p.enviado) accion('PUT', 'participantes/' + p.id, { enviado: true }); },
          }, p.enviado ? 'Reenviar' : 'Enviar'),
          h('button', {
            class: 'boton', type: 'button',
            onclick: async () => {
              try { await navigator.clipboard.writeText(mensajeWhatsApp(p)); avisar('Mensaje de ' + p.nombre + ' copiado'); }
              catch (e) { avisar('No se pudo copiar el mensaje.', true); }
            },
          }, 'Copiar'),
          p.enviado ? h('button', { class: 'enlace', type: 'button', onclick: () => accion('PUT', 'participantes/' + p.id, { enviado: false }) }, 'Marcar sin enviar') : null))))
        : h('p', { class: 'vacio' }, 'No queda nadie en esta lista.'));
  }

  function seccionReinicio() {
    const consultaron = estado.participantes.filter((p) => p.consulto).length;
    const confirmacion = h('input', { type: 'text', placeholder: 'REINICIAR', autocomplete: 'off', 'aria-label': 'Escribe REINICIAR para confirmar' });
    return h('details', { class: 'bloque plegable' },
      h('summary', {}, 'Reiniciar el sorteo'),
      h('p', {}, 'Úsalo solo si entra o sale alguien. Los enlaces enviados dejan de servir, y hay que sortear y enviar de nuevo.'),
      consultaron ? h('p', { class: 'error' }, consultaron + (consultaron === 1 ? ' persona ya vio' : ' personas ya vieron') + ' su resultado.') : null,
      h('label', {}, 'Para confirmar, escribe REINICIAR', confirmacion),
      h('button', { class: 'boton peligro', type: 'button', onclick: () => accion('POST', 'reinicio', { confirmacion: confirmacion.value }, 'Sorteo reiniciado') }, 'Reiniciar sorteo'));
  }

  cargar();
})();
