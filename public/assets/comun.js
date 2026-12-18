'use strict';

/** Crea un elemento sin usar innerHTML (evita inyección de HTML). */
function h(etiqueta, props, ...hijos) {
  const el = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === false || v === null || v === undefined) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const hijo of hijos.flat(Infinity)) {
    if (hijo === null || hijo === undefined || hijo === false) continue;
    el.append(hijo.nodeType ? hijo : document.createTextNode(String(hijo)));
  }
  return el;
}

async function api(metodo, ruta, cuerpo) {
  const opciones = { method: metodo, headers: { 'X-PJ': '1' }, credentials: 'same-origin' };
  if (cuerpo !== undefined) {
    opciones.headers['Content-Type'] = 'application/json';
    opciones.body = JSON.stringify(cuerpo);
  }
  let respuesta;
  try {
    respuesta = await fetch('/api' + ruta, opciones);
  } catch (e) {
    throw Object.assign(new Error('No hay conexión. Revisa tu internet e intenta de nuevo.'), { estado: 0 });
  }
  let datos = {};
  try { datos = await respuesta.json(); } catch (e) { /* sin cuerpo */ }
  if (!respuesta.ok) {
    throw Object.assign(new Error(datos.error || 'Algo salió mal. Intenta de nuevo.'), { estado: respuesta.status });
  }
  return datos;
}

const temas = {};
async function cargarTema(id) {
  if (!temas[id]) {
    const r = await fetch('/assets/temas/' + encodeURIComponent(id) + '.json');
    const tema = await r.json();
    tema.porId = Object.fromEntries(tema.alias.map((a) => [a.id, a]));
    temas[id] = tema;
  }
  return temas[id];
}

/**
 * Bandera (o ícono) de un alias. Usa la imagen del tema, porque Windows no dibuja
 * los emojis de banderas; si la imagen no carga, deja el emoji.
 */
function bandera(tema, id, clase) {
  const a = (tema && tema.porId[id]) || { nombre: id, emoji: '🏳️' };
  const emoji = () => h('span', { class: clase, 'aria-hidden': 'true' }, a.emoji);
  if (!tema || !tema.imagenes) return emoji();
  const img = h('img', { class: clase + ' bandera-img', src: tema.imagenes.replace('{id}', String(id).toLowerCase()), alt: '', decoding: 'async' });
  img.addEventListener('error', () => img.replaceWith(emoji()));
  return img;
}

function sinTildes(texto) {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
