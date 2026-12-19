'use strict';

(function () {
  const app = document.getElementById('app');
  const nieve = document.getElementById('nieve');
  const token = location.pathname.split('/')[2] || '';
  const pocoMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let info = null;
  let tema = null;
  let resultado = null;

  const alias = (id) => (tema && tema.porId[id]) || { nombre: id, emoji: '🎁' };

  function cabeza() {
    return h('header', { class: 'boleto-cabeza' },
      h('p', { class: 'marca' }, 'JPlay Club'),
      h('h1', {}, info.evento),
      h('p', { class: 'para' }, 'Boleto de ', h('strong', {}, info.nombre)));
  }

  function nota() {
    return info.nota ? h('p', { class: 'nota' }, h('span', { 'aria-hidden': 'true' }, '🎁 '), info.nota) : null;
  }

  // Ideas de regalo de la persona a la que se le regala.
  function ideasPara(nombre) {
    const ideas = resultado.deseos || [];
    const quien = nombre || 'tu amigo secreto';
    return h('div', { class: 'ideas' },
      h('h3', {}, 'Ideas de regalo para ' + quien),
      ideas.length
        ? h('ul', {}, ideas.map((i) => h('li', {}, i)))
        : h('p', { class: 'pista' }, 'Todavía no ha dejado ideas. Vuelve a abrir tu enlace más tarde: aparecen aquí cuando las escriba.'));
  }

  // Las ideas propias: las verá quien le da regalo a esta persona.
  function misIdeas() {
    const caja = h('div', { class: 'mis-ideas' });
    const ver = () => {
      const ideas = info.deseos || [];
      caja.replaceChildren(
        h('h3', {}, 'Tus ideas de regalo'),
        ideas.length ? h('ul', {}, ideas.map((i) => h('li', {}, i))) : h('p', { class: 'pista' }, 'Cuéntale a quien te regala qué te gustaría recibir.'),
        h('button', { class: 'boton secundario', type: 'button', onclick: editar }, ideas.length ? 'Cambiar mis ideas' : 'Escribir mis ideas'));
    };
    const editar = () => {
      const texto = h('textarea', { rows: 4, maxLength: 1000, placeholder: 'Un libro\nChocolates\nTalla M', value: (info.deseos || []).join('\n'), 'aria-label': 'Tus ideas de regalo, una por línea' });
      const error = h('p', { class: 'error' });
      const guardar = h('button', {
        class: 'boton primario', type: 'button',
        onclick: async () => {
          guardar.disabled = true;
          try {
            const r = await api('PUT', '/j/' + token + '/deseos', { deseos: texto.value });
            info.deseos = r.deseos;
            ver();
          } catch (e) { guardar.disabled = false; error.textContent = e.message; }
        },
      }, 'Guardar mis ideas');
      caja.replaceChildren(
        h('h3', {}, 'Tus ideas de regalo'),
        h('p', { class: 'pista' }, 'Una idea por línea, hasta 8. Solo las ve quien te da regalo.'),
        texto, error, guardar,
        h('button', { class: 'boton secundario', type: 'button', onclick: ver }, 'Cancelar'));
      texto.focus();
    };
    ver();
    return caja;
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

  function ruletaQuieta() {
    return h('div', { class: 'ruleta', 'aria-hidden': 'true' },
      h('div', { class: 'ruleta-ventana' }, h('div', { class: 'ruleta-ficha' }, h('span', { class: 'ruleta-bandera' }, '🌎'), h('span', { class: 'ruleta-pais' }, '¿A qué país?'))));
  }

  // Primera visita: la ruleta espera a que la persona la gire.
  function bienvenida() {
    document.title = info.evento;
    pintar(
      cabeza(),
      h('section', { class: 'boleto-cuerpo' },
        ruletaQuieta(),
        h('p', { class: 'guia' }, 'Gira la ruleta para saber a quién le das regalo. Antes, revisa que nadie más esté mirando la pantalla.'),
        h('button', { class: 'boton primario', type: 'button', onclick: girar }, 'Girar la ruleta'),
        nota(),
        misIdeas())
    );
  }

  // Oculto: ya se sabe el resultado, pero no se muestra hasta que la persona lo pida.
  function oculto() {
    pintar(
      cabeza(),
      h('section', { class: 'boleto-cuerpo' },
        h('div', { class: 'sellado', 'aria-hidden': 'true' }, h('span', {}, '🙈')),
        h('p', { class: 'guia' }, 'Tu amigo secreto está oculto.'),
        h('button', { class: 'boton primario', type: 'button', onclick: () => mostrar(false) }, 'Ver de nuevo'),
        nota(),
        misIdeas())
    );
  }

  async function pedirResultado() {
    if (!resultado) {
      resultado = await api('POST', '/j/' + token + '/revelar');
      tema = await cargarTema(resultado.tema);
    }
    return resultado;
  }

  async function girar(evento) {
    const boton = evento.currentTarget;
    boton.disabled = true;
    boton.textContent = 'Girando…';
    try {
      await pedirResultado();
    } catch (e) {
      if (e.estado === 404) { error(e.message); return; }
      boton.disabled = false;
      boton.textContent = 'Girar la ruleta';
      boton.after(h('p', { class: 'error' }, e.message));
      return;
    }
    if (pocoMovimiento) { mostrar(true); return; }
    if (tema.imagenes) (info.alias || []).concat(resultado.alias_id).forEach((id) => { new Image().src = tema.imagenes.replace('{id}', String(id).toLowerCase()); });

    const ficha = app.querySelector('.ruleta-ficha');
    const ruleta = app.querySelector('.ruleta');
    ruleta.classList.add('girando');
    const candidatos = (info.alias || []).filter((id) => id !== resultado.alias_id);
    let anterior = null;
    let espera = 70;
    const paso = () => {
      if (espera > 460) {
        ruleta.classList.remove('girando');
        ponerFicha(ficha, resultado.alias_id);
        ruleta.classList.add('gano');
        setTimeout(() => mostrar(true), 900);
        return;
      }
      let id = anterior;
      for (let i = 0; i < 5 && id === anterior && candidatos.length > 1; i++) {
        id = candidatos[Math.floor(Math.random() * candidatos.length)];
      }
      anterior = id || resultado.alias_id;
      ponerFicha(ficha, anterior);
      espera *= 1.13;
      setTimeout(paso, espera);
    };
    paso();
  }

  function ponerFicha(ficha, id) {
    const a = alias(id);
    ficha.replaceChildren(bandera(tema, id, 'ruleta-bandera'), h('span', { class: 'ruleta-pais' }, a.nombre));
    ficha.classList.remove('entra');
    void ficha.offsetWidth;
    ficha.classList.add('entra');
  }

  async function mostrar(conFiesta) {
    try {
      if (!conFiesta) resultado = null;
      await pedirResultado();
    } catch (e) { error(e.message); return; }
    const a = alias(resultado.alias_id);
    pintar(
      cabeza(),
      h('section', { class: 'boleto-cuerpo destino' },
        h('p', { class: 'destino-titulo' }, 'Le das regalo a'),
        h('p', { class: 'bandera' + (conFiesta ? ' llega' : ''), role: 'img', 'aria-label': 'Bandera de ' + a.nombre }, bandera(tema, resultado.alias_id, 'bandera-grande')),
        h('h2', { class: 'pais' }, a.nombre),
        resultado.nombre ? h('p', { class: 'persona' }, resultado.nombre) : null,
        ideasPara(resultado.nombre),
        nota(),
        h('p', { class: 'pista' }, 'Cada vez que abras tu enlace verás a esta misma persona.'),
        h('button', { class: 'boton', type: 'button', onclick: oculto }, 'Ocultar'),
        misIdeas())
    );
    if (conFiesta) confeti();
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
    caer(['🎉', '⭐', '🎊', '✨', '🎁'], 28, 'confeti');
  }

  caer(['❄', '•', '❅', '•'], 26, 'copo');

  api('GET', '/j/' + token)
    .then(async (datos) => {
      info = datos;
      document.title = info.evento;
      tema = await cargarTema(info.tema);
      // Quien ya giró la ruleta ve directamente a su amigo secreto.
      if (info.consulto) mostrar(false); else bienvenida();
    })
    .catch((e) => error(e.message));
})();
