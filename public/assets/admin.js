'use strict';

(function () {
  const app = document.getElementById('app');
  const aviso = document.getElementById('aviso');
  let estado = null;
  let tema = null;
  let editando = null;
  let gruposBorrador = null;
  let temporizador = null;
  let avisoTemporizador = null;

  function avisar(texto, esError) {
    aviso.textContent = texto;
    aviso.className = 'aviso' + (esError ? ' aviso-error' : '');
    aviso.hidden = false;
    clearTimeout(avisoTemporizador);
    avisoTemporizador = setTimeout(() => { aviso.hidden = true; }, esError ? 7000 : 3000);
  }

  async function accion(metodo, ruta, cuerpo, mensajeOk) {
    try {
      estado = await api(metodo, '/admin/' + ruta, cuerpo);
      gruposBorrador = null;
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
  function pintarLogin(mensaje) {
    clearInterval(temporizador);
    const usuario = h('input', { type: 'text', autocomplete: 'username', required: true });
    const clave = h('input', { type: 'password', autocomplete: 'current-password', required: true });
    const error = h('p', { class: 'error' }, mensaje || '');
    app.replaceChildren(
      h('form', {
        class: 'tarjeta login',
        onsubmit: async (ev) => {
          ev.preventDefault();
          try {
            await api('POST', '/admin/login', { usuario: usuario.value, clave: clave.value });
            cargar();
          } catch (e) { error.textContent = e.message; }
        },
      },
      h('h1', {}, 'Panel del organizador'),
      h('label', {}, 'Usuario', usuario),
      h('label', {}, 'Contraseña', clave),
      error,
      h('button', { class: 'boton principal', type: 'submit' }, 'Entrar'))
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

  // ---------- Pantalla principal ----------
  function pintar() {
    const ev = estado.evento;
    const borrador = ev.estado === 'borrador';
    app.replaceChildren(
      h('header', { class: 'cabecera' },
        h('div', {},
          h('h1', {}, ev.nombre),
          h('span', { class: 'estado estado-' + ev.estado }, borrador ? 'Borrador: aún sin sortear' : 'Sorteo generado')),
        h('button', { class: 'boton chico', type: 'button', onclick: async () => { await api('POST', '/admin/logout').catch(() => {}); pintarLogin(); } }, 'Salir')),
      seccionEvento(ev, borrador),
      borrador ? seccionParticipantes() : seccionEnvio(),
      borrador ? seccionImportar() : null,
      borrador ? seccionExclusiones() : null,
      borrador ? seccionSortear() : seccionReinicio()
    );
  }

  function seccionEvento(ev, borrador) {
    const nombre = h('input', { type: 'text', value: ev.nombre, maxLength: 80 });
    const nota = h('input', { type: 'text', value: ev.nota, maxLength: 300, placeholder: 'Ej.: Cuota del regalo: $50.000' });
    const mostrar = h('input', { type: 'checkbox', checked: ev.mostrar_nombre });
    const cruce = h('input', { type: 'checkbox', checked: ev.sin_parejas_cruzadas, disabled: !borrador });
    return h('details', { class: 'tarjeta' },
      h('summary', {}, 'Datos del evento'),
      h('label', {}, 'Nombre del evento', nombre),
      h('label', {}, 'Nota para los participantes', nota),
      h('label', { class: 'casilla' }, mostrar, 'Mostrar también el nombre de la persona al revelar'),
      h('label', { class: 'casilla' }, cruce, 'Evitar parejas cruzadas (que A le regale a B y B a A)'),
      h('button', {
        class: 'boton', type: 'button',
        onclick: () => {
          const datos = { nombre: nombre.value, nota: nota.value, mostrar_nombre: mostrar.checked };
          if (borrador) datos.sin_parejas_cruzadas = cruce.checked;
          accion('PUT', 'evento', datos, 'Evento guardado');
        },
      }, 'Guardar'));
  }

  function selectAlias(valor, usados) {
    return h('select', { required: true },
      h('option', { value: '' }, tema.etiqueta + '…'),
      tema.alias.map((a) => h('option', { value: a.id, selected: a.id === valor, disabled: usados.has(a.id) && a.id !== valor }, a.emoji + ' ' + a.nombre)));
  }

  function seccionParticipantes() {
    const lista = estado.participantes;
    const usados = new Set(lista.map((p) => p.alias_id));
    const actual = editando ? lista.find((p) => p.id === editando) : null;
    const nombre = h('input', { type: 'text', placeholder: 'Nombre', maxLength: 60, required: true, value: actual ? actual.nombre : '' });
    const categoria = h('select', {},
      h('option', { value: 'adulto', selected: !actual || actual.categoria === 'adulto' }, 'Adulto'),
      h('option', { value: 'nino', selected: !!actual && actual.categoria === 'nino' }, 'Niño'));
    const pais = selectAlias(actual ? actual.alias_id : '', usados);
    const responsable = h('input', { type: 'text', placeholder: 'A quién se le envía el enlace (opcional)', maxLength: 60, value: actual ? actual.responsable : '' });

    const formulario = h('form', {
      class: 'fila-form',
      onsubmit: async (ev) => {
        ev.preventDefault();
        const datos = { nombre: nombre.value, categoria: categoria.value, alias_id: pais.value, responsable: responsable.value };
        const ok = actual
          ? await accion('PUT', 'participantes/' + actual.id, datos, 'Participante actualizado')
          : await accion('POST', 'participantes', datos, 'Participante agregado');
        if (ok) { editando = null; pintar(); }
      },
    }, nombre, categoria, pais, responsable,
    h('button', { class: 'boton principal', type: 'submit' }, actual ? 'Guardar cambios' : 'Agregar'),
    actual ? h('button', { class: 'boton', type: 'button', onclick: () => { editando = null; pintar(); } }, 'Cancelar') : null);

    const adultos = lista.filter((p) => p.categoria === 'adulto').length;
    return h('section', { class: 'tarjeta' },
      h('h2', {}, 'Participantes (' + lista.length + ')'),
      h('p', { class: 'pista' }, adultos + ' adultos y ' + (lista.length - adultos) + ' niños'),
      h('ul', { class: 'lista' }, lista.map((p) => h('li', {},
        h('span', { class: 'bandera-chica', 'aria-hidden': 'true' }, alias(p.alias_id).emoji),
        h('span', { class: 'crece' },
          h('strong', {}, p.nombre), ' · ', alias(p.alias_id).nombre,
          h('small', {}, (p.categoria === 'nino' ? 'Niño' : 'Adulto') + (p.responsable ? ' · enlace para ' + p.responsable : ''))),
        h('button', { class: 'boton chico', type: 'button', onclick: () => { editando = p.id; pintar(); } }, 'Editar'),
        h('button', { class: 'boton chico peligro', type: 'button', onclick: () => accion('DELETE', 'participantes/' + p.id, undefined, 'Participante eliminado') }, 'Quitar')))),
      h('h3', {}, actual ? 'Editar a ' + actual.nombre : 'Agregar participante'),
      formulario);
  }

  function seccionImportar() {
    const texto = h('textarea', { rows: 6, placeholder: 'Julián; adulto; Colombia\nSofía; niño; Portugal; Mamá de Sofía' });
    return h('details', { class: 'tarjeta' },
      h('summary', {}, 'Importar lista'),
      h('p', { class: 'pista' }, 'Una persona por línea: Nombre; adulto o niño; ' + tema.etiqueta + '; a quién se le envía el enlace (opcional).'),
      texto,
      h('button', {
        class: 'boton', type: 'button',
        onclick: async () => {
          const porNombre = Object.fromEntries(tema.alias.map((a) => [sinTildes(a.nombre), a.id]));
          const lista = [];
          for (const linea of texto.value.split('\n').map((l) => l.trim()).filter(Boolean)) {
            const [nombre, cat, pais, resp] = linea.split(';').map((x) => (x || '').trim());
            const aliasId = porNombre[sinTildes(pais || '')];
            if (!aliasId) { avisar('No reconozco «' + (pais || '') + '» en la línea de ' + nombre, true); return; }
            const c = sinTildes(cat || '');
            lista.push({ nombre, categoria: c.startsWith('n') ? 'nino' : 'adulto', alias_id: aliasId, responsable: resp || '' });
          }
          if (!lista.length) { avisar('Pega primero la lista.', true); return; }
          if (await accion('POST', 'participantes/importar', { lista }, lista.length + ' participantes importados')) texto.value = '';
        },
      }, 'Importar'));
  }

  function seccionExclusiones() {
    if (!gruposBorrador) gruposBorrador = estado.grupos.map((g) => ({ nombre: g.nombre, miembros: [...g.miembros] }));
    const grupos = gruposBorrador;
    return h('section', { class: 'tarjeta' },
      h('h2', {}, 'Exclusiones (opcional)'),
      h('p', { class: 'pista' }, 'Las personas de un mismo grupo no se sacan entre sí. Ej.: una pareja, o papás e hijos.'),
      grupos.map((g, i) => h('fieldset', { class: 'grupo' },
        h('div', { class: 'fila-form' },
          h('input', { type: 'text', value: g.nombre, maxLength: 60, placeholder: 'Nombre del grupo', oninput: (ev) => { g.nombre = ev.target.value; } }),
          h('button', { class: 'boton chico peligro', type: 'button', onclick: () => { grupos.splice(i, 1); pintar(); } }, 'Quitar grupo')),
        h('div', { class: 'chips' }, estado.participantes.map((p) => h('label', { class: 'chip' },
          h('input', {
            type: 'checkbox', checked: g.miembros.includes(p.id),
            onchange: (ev) => {
              if (ev.target.checked) g.miembros.push(p.id);
              else g.miembros = g.miembros.filter((x) => x !== p.id);
            },
          }), p.nombre))))),
      h('div', { class: 'fila-form' },
        h('button', { class: 'boton', type: 'button', onclick: () => { grupos.push({ nombre: '', miembros: [] }); pintar(); } }, '+ Agregar grupo'),
        h('button', { class: 'boton', type: 'button', onclick: () => accion('PUT', 'exclusiones', { grupos }, 'Exclusiones guardadas') }, 'Guardar exclusiones')));
  }

  function seccionSortear() {
    const pendientes = gruposBorrador && JSON.stringify(gruposBorrador) !== JSON.stringify(estado.grupos);
    return h('section', { class: 'tarjeta destacada' },
      h('h2', {}, 'Generar el sorteo'),
      h('p', {}, 'Se sortea una sola vez y queda bloqueado. Nadie verá las parejas aquí, tú tampoco.'),
      pendientes ? h('p', { class: 'error' }, 'Tienes exclusiones sin guardar.') : null,
      h('button', { class: 'boton principal grande', type: 'button', onclick: () => accion('POST', 'sorteo', undefined, '¡Sorteo generado!') }, '🎲 Sortear ahora'));
  }

  function mensajeWhatsApp(p) {
    const saludo = p.responsable ? 'Hola ' + p.responsable + ', este es el enlace de ' + p.nombre : '¡Hola ' + p.nombre + '! Este es tu enlace personal';
    return '🎄 ' + saludo + ' para el ' + estado.evento.nombre + '.\n'
      + 'Ábrelo y toca «Descubrir» para saber a quién le das regalo. Es solo para ti, no lo reenvíes 🤫\n' + p.enlace;
  }

  function seccionEnvio() {
    const lista = estado.participantes;
    const enviados = lista.filter((p) => p.enviado).length;
    const consultaron = lista.filter((p) => p.consulto).length;
    return h('section', { class: 'tarjeta' },
      h('h2', {}, 'Enviar enlaces y seguimiento'),
      h('p', { class: 'resumen' }, enviados + ' de ' + lista.length + ' enlaces enviados · ' + consultaron + ' de ' + lista.length + ' ya consultaron'),
      h('p', { class: 'pista' }, 'Cada persona tiene su propio enlace. «WhatsApp» abre tu WhatsApp con el mensaje listo para que elijas el contacto: aquí no se guarda ningún número.'),
      h('ul', { class: 'lista' }, lista.map((p) => h('li', { class: p.consulto ? 'hecho' : '' },
        h('span', { class: 'bandera-chica', 'aria-hidden': 'true' }, alias(p.alias_id).emoji),
        h('span', { class: 'crece' },
          h('strong', {}, p.nombre),
          h('small', {}, (p.consulto ? '✅ Ya consultó' : '⏳ Pendiente') + (p.responsable ? ' · enviar a ' + p.responsable : ''))),
        h('button', {
          class: 'boton chico', type: 'button',
          onclick: async () => {
            try { await navigator.clipboard.writeText(mensajeWhatsApp(p)); avisar('Mensaje de ' + p.nombre + ' copiado'); }
            catch (e) { avisar('No se pudo copiar. Mantén presionado el botón de WhatsApp y copia el enlace.', true); }
          },
        }, 'Copiar'),
        h('a', { class: 'boton chico whatsapp', href: 'https://wa.me/?text=' + encodeURIComponent(mensajeWhatsApp(p)), target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp'),
        h('label', { class: 'casilla chica' },
          h('input', { type: 'checkbox', checked: p.enviado, onchange: (ev) => accion('PUT', 'participantes/' + p.id, { enviado: ev.target.checked }) }),
          'Enviado')))));
  }

  function seccionReinicio() {
    const consultaron = estado.participantes.filter((p) => p.consulto).length;
    const confirmacion = h('input', { type: 'text', placeholder: 'Escribe REINICIAR', autocomplete: 'off' });
    return h('details', { class: 'tarjeta' },
      h('summary', {}, 'Reiniciar el sorteo'),
      h('p', {}, 'Úsalo solo si entra o sale alguien. Todos los enlaces enviados dejan de servir y hay que sortear y enviar de nuevo.'),
      consultaron ? h('p', { class: 'error' }, 'Ojo: ' + consultaron + ' persona(s) ya vieron su resultado.') : null,
      h('div', { class: 'fila-form' }, confirmacion,
        h('button', { class: 'boton peligro', type: 'button', onclick: () => accion('POST', 'reinicio', { confirmacion: confirmacion.value }, 'Sorteo reiniciado') }, 'Reiniciar')));
  }

  cargar();
})();
