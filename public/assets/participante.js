'use strict';

(function () {
  const app = document.getElementById('app');
  const token = location.pathname.split('/')[2] || '';
  const pocoMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let info = null;

  function pintar(...nodos) {
    app.replaceChildren(...nodos);
  }

  function error(mensaje) {
    pintar(
      h('p', { class: 'emoji-grande', 'aria-hidden': 'true' }, '🎅'),
      h('h1', {}, 'Ups'),
      h('p', {}, mensaje)
    );
  }

  function bienvenida() {
    document.title = info.evento;
    pintar(
      h('p', { class: 'emoji-grande', 'aria-hidden': 'true' }, '🎄'),
      h('p', { class: 'evento' }, info.evento),
      h('h1', {}, '¡Hola, ' + info.nombre + '!'),
      h('p', {}, 'Toca el botón para descubrir a quién le das regalo. Que nadie más vea la pantalla 🤫'),
      info.nota ? h('p', { class: 'nota' }, info.nota) : null,
      h('button', { class: 'boton principal', type: 'button', onclick: revelar }, '🎁 Descubrir')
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
        h('p', { class: 'evento' }, tema.revelacion),
        h('p', { class: 'bandera', role: 'img', 'aria-label': alias.nombre }, alias.emoji),
        h('h1', { class: 'resultado' }, alias.nombre),
        r.nombre ? h('p', { class: 'persona' }, r.nombre) : null,
        info.nota ? h('p', { class: 'nota' }, info.nota) : null,
        h('p', { class: 'pista' }, 'Si vuelves a abrir tu enlace, siempre te saldrá el mismo.'),
        h('button', { class: 'boton', type: 'button', onclick: bienvenida }, '🙈 Ocultar')
      );
      confeti();
    } catch (e) {
      if (e.estado === 404) error(e.message);
      else {
        boton.disabled = false;
        boton.textContent = '🎁 Descubrir';
        app.append(h('p', { class: 'error' }, e.message));
      }
    }
  }

  function caer(contenedor, simbolos, cantidad, clase) {
    if (pocoMovimiento) return;
    for (let i = 0; i < cantidad; i++) {
      const s = h('span', { class: clase }, simbolos[i % simbolos.length]);
      s.style.left = Math.random() * 100 + '%';
      s.style.animationDuration = 4 + Math.random() * 6 + 's';
      s.style.animationDelay = Math.random() * (clase === 'copo' ? 8 : 0.6) + 's';
      s.style.fontSize = 0.8 + Math.random() * 1.2 + 'rem';
      contenedor.append(s);
      if (clase !== 'copo') s.addEventListener('animationend', () => s.remove());
    }
  }

  function confeti() {
    caer(document.getElementById('nieve'), ['🎉', '✨', '🎊', '⭐', '🎁'], 28, 'confeti');
  }

  caer(document.getElementById('nieve'), ['❄', '❅', '❆'], 22, 'copo');

  api('GET', '/j/' + token)
    .then((datos) => { info = datos; bienvenida(); })
    .catch((e) => error(e.message));
})();
