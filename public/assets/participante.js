'use strict';

(function () {
  const app = document.getElementById('app');
  const nieve = document.getElementById('nieve');
  const token = location.pathname.split('/')[2] || '';
  const pocoMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let info = null;

  function cabeza() {
    return h('header', { class: 'boleto-cabeza' },
      h('p', { class: 'marca' }, 'JPlay Club'),
      h('h1', {}, info.evento),
      h('p', { class: 'para' }, 'Boleto de ', h('strong', {}, info.nombre)));
  }

  function nota() {
    return info.nota ? h('p', { class: 'nota' }, h('span', { 'aria-hidden': 'true' }, '🎁 '), info.nota) : null;
  }

  function pintar(...nodos) {
    app.replaceChildren(...nodos);
  }

  function error(mensaje) {
    pintar(
      h('header', { class: 'boleto-cabeza' }, h('p', { class: 'marca' }, 'JPlay Club'), h('h1', {}, 'Este enlace no funciona')),
      h('section', { class: 'boleto-cuerpo' }, h('p', {}, mensaje))
    );
  }

  function bienvenida() {
    document.title = info.evento;
    pintar(
      cabeza(),
      h('section', { class: 'boleto-cuerpo' },
        h('div', { class: 'sellado', 'aria-hidden': 'true' }, h('span', {}, '?')),
        h('p', { class: 'guia' }, 'Aquí está el nombre de la persona a la que le das regalo. Antes de abrirlo, revisa que nadie más esté mirando.'),
        h('button', { class: 'boton primario', type: 'button', onclick: revelar }, 'Descubrir mi amigo secreto'),
        nota())
    );
  }

  async function revelar(evento) {
    const boton = evento.currentTarget;
    boton.disabled = true;
    boton.textContent = 'Abriendo…';
    try {
      const r = await api('POST', '/j/' + token + '/revelar');
      const tema = await cargarTema(r.tema);
      const alias = tema.porId[r.alias_id] || { nombre: r.alias_id, emoji: '🎁' };
      pintar(
        cabeza(),
        h('section', { class: 'boleto-cuerpo destino' },
          h('p', { class: 'destino-titulo' }, 'Le das regalo a'),
          h('p', { class: 'bandera', role: 'img', 'aria-label': 'Bandera de ' + alias.nombre }, alias.emoji),
          h('h2', { class: 'pais' }, alias.nombre),
          r.nombre ? h('p', { class: 'persona' }, r.nombre) : null,
          nota(),
          h('p', { class: 'pista' }, 'Puedes volver a abrir tu enlace cuando quieras: siempre te saldrá la misma persona.'),
          h('button', { class: 'boton', type: 'button', onclick: bienvenida }, 'Ocultar'))
      );
      confeti();
    } catch (e) {
      if (e.estado === 404) error(e.message);
      else {
        boton.disabled = false;
        boton.textContent = 'Descubrir mi amigo secreto';
        boton.after(h('p', { class: 'error' }, e.message));
      }
    }
  }

  function caer(simbolos, cantidad, clase) {
    if (pocoMovimiento || !nieve) return;
    for (let i = 0; i < cantidad; i++) {
      const s = h('span', { class: clase }, simbolos[i % simbolos.length]);
      s.style.left = Math.random() * 100 + '%';
      s.style.animationDuration = (clase === 'copo' ? 7 + Math.random() * 9 : 2.5 + Math.random() * 2.5) + 's';
      s.style.animationDelay = Math.random() * (clase === 'copo' ? 10 : 0.5) + 's';
      s.style.fontSize = (clase === 'copo' ? 0.5 + Math.random() * 0.9 : 1 + Math.random() * 1.1) + 'rem';
      nieve.append(s);
      if (clase !== 'copo') s.addEventListener('animationend', () => s.remove());
    }
  }

  function confeti() {
    caer(['🎉', '⭐', '🎊', '✨', '🎁'], 26, 'confeti');
  }

  caer(['❄', '•', '❅', '•'], 26, 'copo');

  api('GET', '/j/' + token)
    .then((datos) => { info = datos; bienvenida(); })
    .catch((e) => error(e.message));
})();
