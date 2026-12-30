/* Pantallas del prototipo. Cada vista es una función que devuelve HTML; las reglas están en nucleo.js. */
{
const $ = id => document.getElementById(id);
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const VISTAS = { recorrido: 'Recorrido', kiosko: 'Kiosko', sala: 'Pantalla de sala', celular: 'Celular', caja: 'Caja', panel: 'Panel' };
const LLAVE = 'turnero.prototipo.v1', RELOJ = 'turnero.reloj.v1';
const leer = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const escribir = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento: sigue en memoria */ } };

/* ---------- Estado y reloj simulado ---------- */
let S, desfase = 0;
const ahora = () => Date.now() + desfase;
const guardarReloj = () => escribir(RELOJ, { desfase, real: Date.now() });
function reiniciar() {
  const b = new Date(); b.setHours(10, 24, 0, 0);
  desfase = b.getTime() - Date.now();
  S = datosDeEjemplo(b.getTime());
  escribir(LLAVE, S); guardarReloj();
}
const uiInicial = () => ({
  kiosko: 'k1', paso: 'inicio', cat: null, ticket: null, pantalla: 'p1', codigo: null, navegador: 'chrome', aviso: null,
  sesion: { caja: 'u4', panel: null }, acceso: 'entrar', seccion: 'sucursales', cfgSuc: 's1',
  f: {}, e: {}, orden: null, campos: null, cats: null, editar: null, lista: null, reporte: null, menu: false, confirmar: null,
});
let ui = uiInicial();
function primerTurno() { ui.codigo = ordenarFila(S, 's1')[3]?.codigo ?? null; }
S = leer(LLAVE);
if (S?.v) {
  S = actualizarDatos(S);
  const r = leer(RELOJ);
  // Si el prototipo estuvo cerrado, la hora simulada sigue donde quedó.
  if (r) desfase = Date.now() - r.real > 60000 ? r.desfase + r.real - Date.now() : r.desfase;
} else reiniciar();
primerTurno();

/* ---------- Piezas ---------- */
const TRAZOS = {
  pagos: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 11h18M7 15h4"/>',
  consultas: '<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 9h8M8 12h5"/>',
  reclamos: '<path d="M12 4 2.8 20h18.4z"/><path d="M12 10v5M12 17.4v.2"/>',
  prioridad: '<path d="M12 20S4 15 4 9.4A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.4C20 15 12 20 12 20z"/>',
  documentos: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>',
  soporte: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13" width="4" height="6" rx="1.5"/><rect x="17" y="13" width="4" height="6" rx="1.5"/>',
  sinred: '<path d="M3 9a14 14 0 0 1 18 0M6.5 13a9 9 0 0 1 11 0M10 17a3 3 0 0 1 4 0M4 3l16 18"/>',
  campana: '<path d="M6 17V11a6 6 0 0 1 12 0v6l2 1H4zM10 21h4"/>',
};
const NOMBRE_ICONO = { pagos: 'Tarjeta', consultas: 'Conversación', reclamos: 'Alerta', prioridad: 'Corazón', documentos: 'Documento', soporte: 'Auriculares' };
const icono = n => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${TRAZOS[n] ?? TRAZOS.documentos}</svg>`;
const estado = e => `<span class="estado ${e}">${ESTADOS[e]}</span>`;
const nomSuc = id => id ? h(de(S.sucursales, id).nombre) : '<span class="tenue">Sin asignar</span>';
const conSuc = x => `${x.nombre} · ${x.suc ? de(S.sucursales, x.suc).nombre : 'sin sucursal'}`;
const btn = (act, txt, cls = '', x = '', extra = '') => `<button type="button" class="${cls}" data-act="${act}" data-x="${h(x)}" ${extra}>${txt}</button>`;
const opciones = (l, v, primero) => (primero != null ? `<option value="">${h(primero)}</option>` : '') + l.map(([id, t]) => `<option value="${h(id)}" ${id === v ? 'selected' : ''}>${h(t)}</option>`).join('');
const val = (f, n) => ui.f[f]?.[n] ?? '';
const plural = (n, u, v) => `${n} ${n === 1 ? u : v}`;
function campo(f, n, etiqueta, { tipo = 'text', ops, primero = 'Elige una opción', ayuda = '', extra = '' } = {}) {
  const id = `${f}-${n}`, er = ui.e[f]?.[n], a = `id="${id}" name="${n}" data-f="${f}" ${er ? `aria-invalid="true" aria-describedby="${id}-er"` : ''} ${extra}`;
  const control = ops ? `<select ${a}>${opciones(ops, val(f, n), primero)}</select>`
    : tipo === 'file' ? `<input type="file" ${a}>${val(f, n) ? `<small>Elegido: ${h(val(f, n))}</small>` : ''}`
      : `<input type="${tipo}" ${a} value="${h(val(f, n))}" autocomplete="off">`;
  return `<div class="campo"><label for="${id}">${etiqueta}</label>${control}${ayuda ? `<small>${ayuda}</small>` : ''}${er ? `<small class="error" id="${id}-er">${h(er)}</small>` : ''}</div>`;
}
const errorDe = f => ui.e[f]?._ ? `<p class="aviso mal" role="alert">${h(ui.e[f]._)}</p>` : '';
const formulario = (f, titulo, campos, boton) => `<form class="ficha" data-form="${f}" novalidate><h3>${titulo}</h3>${errorDe(f)}<div class="campos">${campos}</div><button class="pri">${boton}</button></form>`;
const tabla = (cab, filas, nada = 'Todavía no hay registros.') => filas.length
  ? `<table class="stack"><thead><tr>${cab.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${filas.map(f => `<tr>${f.map((c, i) => `<td data-l="${cab[i]}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>` : `<p class="tenue">${nada}</p>`;
const eliminados = x => `${x.nombre}${x.eliminado ? ' (eliminada)' : ''}`;
const listaSuc = () => vivos(S.sucursales).map(s => [s.id, s.nombre]);
const tiempoTxt = t => !t.disponible ? 'Aún no hay datos' : t.minutos === 0 ? 'Sin espera' : `${t.minutos} min`;
const qrs = {};
function qr(codigo) {
  if (!qrs[codigo]) { const q = qrcode(0, 'M'); q.addData('TURNERO-DEMO ' + codigo); q.make(); qrs[codigo] = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }
  return `<div class="qr" role="img" aria-label="Código QR del ticket">${qrs[codigo]}</div>`;
}

/* ---------- Kiosko ---------- */
// Teclado en pantalla: solo números para cédula y teléfono, letras para el nombre.
const NUMEROS = ['123', '456', '789'], LETRAS = ['QWERTYUIOP', 'ASDFGHJKLÑ', 'ZXCVBNM'];
function campoActivo() {
  const k = de(S.kioskos, ui.kiosko), vis = Object.entries(de(S.sucursales, k.suc).cfg.campos).filter(([, r]) => r.visible).map(([n]) => n);
  return vis.includes(ui.campoK) ? ui.campoK : vis[0];
}
function vTeclado() {
  const n = campoActivo(); if (!n) return '';
  const num = !!AJUSTES.formatoDatos[n], t = (x, txt = x, cls = '', que = '') => btn('tecla', txt, 'tecla ' + cls, x, que ? `aria-label="${que}"` : ''), linea = l => `<div>${l}</div>`;
  const borrar = t('borrar', 'Borrar', 'ancha', 'Borrar el último carácter');
  return `<div class="teclado ${num ? 'num' : ''}" role="group" aria-label="Teclado para ${AJUSTES.datosCliente[n].toLowerCase()}">${num
    ? NUMEROS.map(f => linea([...f].map(c => t(c)).join(''))).join('') + linea(t('limpiar', 'Limpiar', 'ancha', 'Borrar todo el campo') + t('0') + borrar)
    : LETRAS.map(f => linea([...f].map(c => t(c)).join(''))).join('') + linea(t('tilde', 'Tilde', 'ancha', 'Poner o quitar tilde a la última vocal') + t('espacio', 'Espacio', 'espacio') + borrar)}</div>`;
}
const TILDES = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', A: 'Á', E: 'É', I: 'Í', O: 'Ó', U: 'Ú' };
const SINTILDE = Object.fromEntries(Object.entries(TILDES).map(([a, b]) => [b, a]));
function teclear(x) {
  const n = campoActivo(), v = val('turno', n), fin = v.slice(-1), x1 = String(x);
  const nuevo = x1 === 'borrar' ? v.slice(0, -1) : x1 === 'limpiar' ? '' : x1 === 'espacio' ? (v && fin !== ' ' ? v + ' ' : v)
    : x1 === 'tilde' ? v.slice(0, -1) + (TILDES[fin] ?? SINTILDE[fin] ?? fin) : v + (!v || fin === ' ' ? x1 : x1.toLowerCase());
  (ui.f.turno ??= {})[n] = nuevo.slice(0, AJUSTES.formatoDatos[n]?.largo ?? 60);
  // El cursor queda al final del campo que se está llenando.
  queueMicrotask(() => { const c = $('turno-' + n); if (c) { c.focus({ preventScroll: true }); c.setSelectionRange(c.value.length, c.value.length); } });
}
function vKiosko() {
  if (!ui.kiosko) return '<p class="aviso">No hay kioskos registrados. Crea uno en el Panel.</p>';
  const k = de(S.kioskos, ui.kiosko), suc = k.suc && de(S.sucursales, k.suc);
  const marco = c => `<div class="kiosko"><header><b>${suc ? h(suc.nombre) : h(k.nombre)}</b><span>${hora(ahora())}</span></header><div class="cuerpo">${c}</div></div>`;
  const tope = (ic, t, d, b = '') => marco(`<div class="centro">${icono(ic)}<h3>${t}</h3><p>${d}</p>${b}</div>`);
  if (S.sim.kioskoSinRed) return tope('sinred', 'Kiosko fuera de servicio', 'No hay conexión. Pide tu turno en recepción y te atenderán manualmente.');
  if (!activo(k)) return tope('reclamos', 'Kiosko desactivado', 'Pide tu turno en recepción.');
  if (suc && !activo(suc)) return tope('reclamos', 'Sucursal sin atención', 'Esta sucursal no está atendiendo por ahora.');
  if (!suc) return tope('reclamos', 'Kiosko sin sucursal', 'Un administrador debe asignarlo antes de usarlo.');
  if (ui.paso === 'ticket' && ui.ticket) {
    const t = de(S.turnos, ui.ticket);
    if (t) {
      const c = de(S.categorias, t.cat), n = t.estado === 'en_espera' ? ordenarFila(S, t.suc).indexOf(t) : 0;
      return marco(`<p class="sub">Toma tu ticket</p><div class="ticket"><span>${h(suc.nombre)}</span><strong>${t.numero}</strong><span>${h(c.nombre)}</span>${qr(t.codigo)}<small>${hora(t.creado)} · ${n ? plural(n, 'persona delante', 'personas delante') : 'Eres el siguiente'}</small></div>
      <div class="pie">${btn('escanear', 'Escanear QR con el celular', 'pri', t.codigo)}${btn('kFin', 'Terminar', '')}</div>`);
    }
  }
  if (!abierta(suc, ahora())) return tope('reclamos', 'Sucursal cerrada', suc.abre ? `Atendemos de ${suc.abre} a ${suc.cierra}.` : 'Esta sucursal todavía no tiene horario de atención.');
  if (ui.paso === 'datos') {
    const c = de(S.categorias, ui.cat), vis = Object.entries(suc.cfg.campos).filter(([, r]) => r.visible);
    return marco(`<form data-form="turno" novalidate><p class="sub">${h(c.nombre)}</p><h3>Escribe tus datos</h3>${errorDe('turno')}${vis.map(([n, r]) => campo('turno', n, AJUSTES.datosCliente[n] + (r.requerido ? '' : ' (opcional)'), AJUSTES.formatoDatos[n] ? { extra: `inputmode="none" maxlength="${AJUSTES.formatoDatos[n].largo}" data-num ${n === campoActivo() ? 'data-activo' : ''}` } : { extra: `inputmode="none" maxlength="60" ${n === campoActivo() ? 'data-activo' : ''}` })).join('')}${vTeclado()}<small>Es una demostración: usa datos inventados.</small>
    <div class="pie"><button class="pri">Sacar turno</button>${btn('kFin', 'Volver')}</div></form>`);
  }
  if (ui.paso === 'noprio') return tope('prioridad', 'Atención prioritaria no disponible', 'Este kiosko no la ofrece. Acércate a recepción y te ayudarán con tu turno.', btn('kFin', 'Volver', 'pri'));
  const cats = k.cats.map(i => de(S.categorias, i)).filter(c => !c.vuln && activo(c));
  // Si el kiosko no ofrece atención prioritaria, el botón se muestra igual y explica a dónde ir.
  const suyas = vivos(S.categorias).filter(c => c.vuln && activo(c) && k.cats.includes(c.id)), pr = suyas.length ? suyas : vivos(S.categorias).filter(c => c.vuln && activo(c)).slice(0, 1);
  return marco(`<h3>¿Qué necesitas hoy?</h3>${errorDe('turno')}<div class="cats">${cats.map(c => btn('kCat', `${icono(c.icono)}<span><b>${h(c.nombre)}</b><small>${h(c.desc)}</small></span>`, 'cat', c.id)).join('') || '<p>Este kiosko todavía no tiene categorías.</p>'}</div>
  ${pr.map(c => btn('kCat', `${icono(c.icono)}<span><b>${h(c.nombre)}</b><small>${h(c.desc)}</small></span>`, 'cat prio', c.id)).join('')}`);
}

/* ---------- Pantalla de sala ---------- */
function vSala() {
  if (!ui.pantalla) return '<p class="aviso">No hay pantallas registradas. Crea una en el Panel.</p>';
  const p = de(S.pantallas, ui.pantalla), suc = p.suc && de(S.sucursales, p.suc);
  if (!activo(p)) return `<div class="sala"><div class="centro">${icono('reclamos')}<h3>Pantalla desactivada</h3><p>Un administrador puede volver a activarla desde el panel.</p></div></div>`;
  if (!suc) return `<div class="sala"><div class="centro">${icono('reclamos')}<h3>Pantalla sin vincular</h3><p>${h(p.nombre)} no está asignada a una sucursal, así que no puede mostrar turnos. Avisa a un administrador.</p></div></div>`;
  const ll = S.turnos.filter(t => t.suc === suc.id && t.estado === 'llamado').sort((a, b) => b.ordenLlamado - a.ordenLlamado), t = ll[0];
  const conAds = p.tipo !== 'turnos', conTurnos = p.tipo !== 'publicidad';
  const llamado = t ? `<div class="turno" data-t="${t.id}"><span>${h(de(S.categorias, t.cat).nombre)}</span><strong>${t.numero}</strong><em>${h(t.caja)}</em></div>` : `<div class="turno"><span>${h(suc.nombre)}</span><strong class="calma">En un momento te llamamos</strong></div>`;
  return `<div class="sala ${conTurnos ? '' : 'solo'}"><header><b>${h(suc.nombre)}</b><span>${hora(ahora())}</span></header>
  <div class="arriba ${conAds && conTurnos ? 'mixta' : ''}">${conAds ? vAnuncio(p) : ''}${conTurnos ? `${llamado}<div class="otros"><h4>También en caja</h4>${ll.slice(1, 4).map(x => `<p><b>${x.numero}</b><span>${h(x.caja)}</span></p>`).join('') || '<p class="tenue">Nadie más por ahora</p>'}</div>` : ''}</div>
  ${conTurnos ? `<div class="esperas"><h4>Espera estimada</h4>${esperaPorCategoria(S, suc.id).map(e => `<p><span>${h(e.cat.nombre)}</span><b>${tiempoTxt(e)}</b></p>`).join('')}</div>` : ''}</div>`;
}
const archivos = {}; // archivos subidos en esta sesión: solo viven en memoria
function vAnuncio(p) {
  const l = p.ads.map(i => de(S.publicidad, i)).filter(activo);
  if (!l.length) return '<div class="anuncio"><b>Sin publicidad asignada</b></div>';
  let s = Math.floor(ahora() / 1000) % l.reduce((a, x) => a + x.duracion, 0), i = 0;
  while (s >= l[i].duracion) s -= l[i++].duracion;
  const a = l[i], src = archivos[a.id];
  if (src) return `<div class="anuncio medio">${a.tipo === 'video' ? `<video src="${src}" muted autoplay loop playsinline></video>` : `<img src="${src}" alt="${h(a.nombre)}">`}</div>`;
  return `<div class="anuncio muestra">${icono({ a1: 'pagos', a2: 'documentos', a3: 'consultas' }[a.id] ?? 'campana')}<b>${h(a.nombre)}</b><small>${a.tipo === 'video' ? 'Video' : 'Imagen'} de muestra</small></div>`;
}

/* ---------- Celular ---------- */
function vCelular() {
  let r, mal;
  try { if (ui.codigo) r = seguimiento(S, ui.codigo, ahora()); } catch (e) { mal = e.message; }
  let c;
  if (mal) c = `<div class="centro">${icono('reclamos')}<h3>QR no válido</h3><p>${h(mal)}</p></div>`;
  else if (!r) c = '<div class="centro"><h3>Escanea el QR de tu ticket</h3><p>Saca un turno en el kiosko para seguirlo desde aquí.</p></div>';
  else {
    const { t, suc, cat } = r, e = t.estado, resta = r.limite && Math.ceil((r.limite - ahora()) / MIN);
    const texto = {
      en_espera: () => `<div class="dato"><b>${r.delante ? r.delante : 'Sigues tú'}</b><span>${r.delante ? (r.delante === 1 ? 'persona delante' : 'personas delante') : 'Quédate cerca'}</span></div><div class="dato"><b>${tiempoTxt(r.tiempo)}</b><span>tiempo estimado</span></div><p class="nota">Caja: se asigna cuando te llamen.</p>`,
      llamado: () => `<div class="ir"><span>Es tu turno. Acércate a</span><b>${h(t.caja)}</b></div>`,
      atendido: () => `<p class="nota">Te atendieron en ${h(t.caja)}. Gracias por tu visita.</p>`,
      cancelado: () => '<p class="nota">Cancelaste este turno. Si lo necesitas, saca otro en el kiosko.</p>',
      perdido: () => resta > 0 ? `<p class="nota">Te llamaron y no llegaste. Tienes <b>${resta} min</b> para volver al final de ${h(cat.nombre)}.</p>` : '<p class="nota">Te llamaron y no llegaste. El tiempo para recuperarlo ya pasó: acércate a un administrador.</p>',
    }[e]();
    const avisos = e !== 'en_espera' ? '' : t.avisos ? `<p class="aviso bien">${icono('campana')} Te avisaremos cuando ${suc.cfg.aviso === 1 ? 'falte 1 turno' : `falten ${suc.cfg.aviso} turnos`}</p>` : btn('avisos', `${icono('campana')} Avisarme cuando se acerque`);
    const acc = ui.confirmar === 'cancelar' && e === 'en_espera' ? `<div class="confirma"><p>¿Cancelar el turno ${t.numero}? Perderás tu lugar.</p>${btn('cancelar', 'Sí, cancelar', 'mal')}${btn('noCancelar', 'Seguir en la fila')}</div>`
      : e === 'en_espera' ? btn('pedirCancelar', 'Cancelar turno', 'texto') : e === 'llamado' ? btn('cancelar', 'Cancelar turno', 'texto') : e === 'perdido' ? btn('recuperar', 'Reincorporar turno', 'pri') : '';
    c = `<div class="mio ${e}"><span>${h(suc.nombre)} · ${h(cat.nombre)}</span><strong>${t.numero}</strong>${estado(e)}</div><div class="datos">${texto}</div>${ui.e.celular?._ ? `<p class="aviso mal" role="alert">${h(ui.e.celular._)}</p>` : ''}<div class="acciones">${avisos}${acc}</div>`;
  }
  return `<div class="celular">${ui.aviso ? `<button type="button" class="push ${ui.aviso.tipo}" data-act="cerrarAviso">${icono('campana')}<b>${h(ui.aviso.t)}</b><span>${h(ui.aviso.d)}</span></button>` : ''}<header>${ui.navegador === 'safari' ? 'Safari · iPhone' : 'Chrome'}</header><div class="cuerpo">${c}</div></div>`;
}
let previo = {};
function revisarAvisos() {
  let r; try { r = ui.codigo && seguimiento(S, ui.codigo, ahora()); } catch { return; }
  if (!r) return;
  const { t } = r, mismo = previo.codigo === t.codigo && previo.avisos;
  const tipo = !t.avisos ? null : t.estado === 'llamado' ? 'llamado' : t.estado === 'en_espera' && r.delante <= r.suc.cfg.aviso ? 'cerca' : null;
  const nuevo = tipo && !(mismo && previo.tipo === tipo);
  const texto = tipo === 'llamado' ? { t: `¡Es tu turno, ${t.numero}!`, d: `Acércate a ${t.caja}.` }
    : { t: `Turno ${t.numero}: ya casi`, d: r.delante ? `${r.delante === 1 ? 'Queda' : 'Quedan'} ${plural(r.delante, 'persona', 'personas')} delante. La caja se confirma al llamarte.` : 'Eres el siguiente. La caja se confirma al llamarte.' };
  if (nuevo) ui.aviso = { ...texto, tipo, n: Date.now() };
  else if (!tipo) ui.aviso = null;
  else if (ui.aviso) Object.assign(ui.aviso, texto); // la cuenta se mantiene al día
  previo = { codigo: t.codigo, tipo, avisos: t.avisos };
}
// Si el celular no está a la vista, el aviso también aparece flotando durante 12 segundos.
function avisoFlotante() {
  const a = ui.aviso, c = document.querySelector('.push'), q = c?.getBoundingClientRect();
  const seVe = q && q.top >= 0 && q.bottom <= innerHeight;
  poner('flotante', a && !seVe && Date.now() - a.n < 12000 ? `<div class="${a.tipo}">${icono('campana')}<p><small>Aviso en el celular del cliente</small><b>${h(a.t)}</b><span>${h(a.d)}</span></p><div class="botones">${btn('verCelular', 'Ver celular', 'pri')}${btn('cerrarAviso', 'Cerrar', 'texto')}</div></div>` : '');
}

/* ---------- Caja ---------- */
const cajaDe = u => S.cajas.find(c => c.usuario === u.id)?.caja;
function vCaja() {
  const u = ui.sesion.caja && de(S.usuarios, ui.sesion.caja);
  if (!u || (u.suc && !cajaDe(u))) return vAcceso('caja');
  if (!u.suc) return `<div class="caja"><p class="aviso mal">Tu cuenta todavía no tiene sucursal.</p>${btn('salir', 'Cerrar sesión', '', 'caja')}</div>`;
  const caja = cajaDe(u), f = ordenarFila(S, u.suc), t = turnoDeCaja(S, u.suc, caja), c = t && de(S.categorias, t.cat);
  const datos = t ? Object.entries(t.datos).map(([k, v]) => `${AJUSTES.datosCliente[k]}: ${h(v)}`).join(' · ') : '';
  return `<div class="caja"><header><div><b>${h(u.nombre)}</b><span>${nomSuc(u.suc)}</span></div><label for="caja-sel">Atiendo en <select id="caja-sel" data-set="caja">${opciones(AJUSTES.cajas.map(x => [x, x]), caja)}</select></label>${btn('salir', 'Cerrar sesión', 'texto', 'caja')}</header>
  ${errorDe('caja')}<div class="dos"><div class="actual">${t ? `<span>Atendiendo · ${h(c.nombre)}</span><strong>${t.numero}</strong>${datos ? `<p>${datos}</p>` : ''}${ui.confirmar === 'perdido|' + t.id ? `<div class="confirma"><p>¿Marcar ${t.numero} como perdido? El cliente tendrá ${de(S.sucursales, u.suc).cfg.recuperacion} min para recuperarlo.</p><div class="fila">${btn('perdido', 'Sí, no se presentó', 'mal', t.id)}${btn('noCancelar', 'No, volver')}</div></div>` : `<div class="fila">${btn('atendido', 'Atendido', 'pri', t.id)}${btn('pedirPerdido', 'No se presentó', 'mal', t.id)}</div>`}`
    : `<span>${h(caja)} libre</span><strong class="calma">${f.length ? `Sigue ${f[0].numero}` : 'Fila vacía'}</strong>${btn('llamar', 'Llamar siguiente', 'pri grande')}`}</div>
  <div class="cola"><h4>${f.length ? plural(f.length, 'turno en espera', 'turnos en espera') : 'Sin turnos en espera'}</h4><ol>${f.slice(0, 8).map(x => `<li class="${x.vuln ? 'v' : ''}"><b>${x.numero}</b><span>${h(de(S.categorias, x.cat).nombre)}</span><small>${hora(x.creado)}</small></li>`).join('')}</ol>${f.length > 8 ? `<small>y ${f.length - 8} más</small>` : ''}</div></div></div>`;
}

/* ---------- Acceso ---------- */
function vAcceso(donde) {
  const f = donde === 'caja' ? 'entrarCaja' : 'entrar', demos = vivos(S.usuarios).filter(u => u.clave && u.clave === resumen('demo1234') && (donde !== 'caja' || u.rol === 'cajero'));
  const entrar = `${formulario(f, donde === 'caja' ? 'Entrar a caja' : 'Iniciar sesión', campo(f, 'correo', 'Correo', { tipo: 'email' }) + campo(f, 'contrasena', 'Contraseña', { tipo: 'password' }), 'Entrar')}
  <div class="demo"><h4>Cuentas de prueba</h4><p class="tenue">Todas usan la contraseña demo1234.</p>${demos.map(u => btn('demo', `<b>${ROLES[u.rol]}</b><span>${h(u.nombre)}${u.suc ? ', ' + nomSuc(u.suc) : ''}</span>`, 'cuenta', donde + '|' + u.correo)).join('')}</div>`;
  if (donde === 'caja') return `<div class="caja acceso">${entrar}</div>`;
  const primer = `${formulario('primer', 'Primer ingreso', campo('primer', 'correo', 'Correo', { tipo: 'email' }) + campo('primer', 'otp', 'Clave temporal', { extra: 'inputmode="numeric"' }) + campo('primer', 'nombre', 'Nombre completo', { ayuda: 'Obligatorio para administradores.' }) + campo('primer', 'contrasena', 'Contraseña nueva', { tipo: 'password', ayuda: 'Es una demostración: no uses una contraseña real.' }) + campo('primer', 'confirmacion', 'Repite la contraseña', { tipo: 'password' }), 'Crear contraseña y entrar')}
  <div class="demo"><h4>¿La clave venció o no te llegó?</h4><p class="tenue">Dura ${AJUSTES.otpMinutos} minutos y se usa una sola vez. Escribe tu correo en el formulario y pide otra.</p>${btn('reenviar', 'Reenviar clave')}<h4>Correos enviados (simulados)</h4>${S.correos.map(c => c.ok ? btn('usarOtp', `<b>${h(c.para)}</b><span>Clave ${c.otp}, enviada a las ${hora(c.fecha)}</span>`, 'cuenta', c.para + '|' + c.otp) : `<p class="aviso mal">Alerta al sistema central: no se pudo entregar la clave a ${h(c.para)}.</p>`).join('') || '<p class="tenue">Crea un administrador o un usuario y su clave aparecerá aquí.</p>'}
  ${formulario('central', 'Sistema central: crear administrador', campo('central', 'correo', 'Correo del administrador', { tipo: 'email', ayuda: 'Si el correo contiene la palabra «rebota», el envío falla.' }), 'Crear y enviar clave')}</div>`;
  return `<div class="pest" role="group" aria-label="Tipo de acceso">${btn('acceso', 'Iniciar sesión', '', 'entrar', `aria-pressed="${ui.acceso === 'entrar'}"`)}${btn('acceso', 'Primer ingreso', '', 'primer', `aria-pressed="${ui.acceso === 'primer'}"`)}</div><div class="acceso">${ui.acceso === 'entrar' ? entrar : primer}</div>`;
}

/* ---------- Panel ---------- */
const SECCIONES = {
  sucursales: ['Sucursales', ['administrador']], kioskos: ['Kioskos', ['administrador', 'gerente', 'tecnico']], categorias: ['Categorías', ['administrador']],
  pantallas: ['Pantallas', ['administrador', 'gerente', 'tecnico']], publicidad: ['Publicidad', ['administrador']], usuarios: ['Usuarios', ['administrador']],
  configuracion: ['Configuración', ['administrador', 'gerente']], turnos: ['Turnos perdidos', ['administrador']], reportes: ['Reportes', ['administrador', 'gerente']],
};
const permitidas = u => Object.keys(SECCIONES).filter(k => SECCIONES[k][1].includes(u.rol));
const asignar = (f, col, que) => formulario(f, `Asignar ${que} a una sucursal`, campo(f, 'id', { kioskos: 'Kiosko', pantallas: 'Pantalla', usuarios: 'Usuario' }[col], { ops: vivos(S[col]).filter(x => x.rol !== 'administrador').map(x => [x.id, conSuc(x)]) }) + campo(f, 'suc', 'Sucursal', { ops: listaSuc() }), 'Asignar');
const esAdmin = u => u.rol === 'administrador';
const verDe = (u, l) => esAdmin(u) ? vivos(l) : vivos(l).filter(x => x.suc === u.suc);
const marcaInactivo = x => x.activo === false ? ' <span class="estado inactivo">Inactivo</span>' : '';
// Botones de cada fila: editar, activar o desactivar, quitar de la sucursal y eliminar.
function acciones(col, x) {
  const id = `${col}|${x.id}`, n = h(x.nombre || x.correo), yo = x.id === ui.sesion.panel;
  if (ui.confirmar === id) return `<div class="acc"><p>¿Eliminar ${n}? No se podrá recuperar desde el panel.</p>${btn('eliminar', 'Sí, eliminar', 'chico mal', id)}${btn('noCancelar', 'No', 'chico')}</div>`;
  return `<div class="acc">${btn('editar', 'Editar', 'chico', id, `aria-label="Editar ${n}"`)}${yo ? '' : btn('activar', x.activo === false ? 'Activar' : 'Desactivar', 'chico', id, `aria-label="${x.activo === false ? 'Activar' : 'Desactivar'} ${n}"`)}${x.suc ? btn('quitar', 'Quitar sucursal', 'chico', id, `aria-label="Quitar ${n} de su sucursal"`) : ''}${yo ? '' : btn('pedirEliminar', 'Eliminar', 'chico mal', id, `aria-label="Eliminar ${n}"`)}</div>`;
}
// Muestra el formulario de edición en lugar del de creación.
function oEditar(col, nuevo) {
  if (!ui.editar?.startsWith(col + '|')) return nuevo;
  const x = de(S[col], ui.editar.split('|')[1]), c = (n, t, o) => campo('editar', n, t, o);
  const campos = {
    sucursales: () => c('nombre', 'Nombre') + c('direccion', 'Dirección') + c('abre', 'Abre', { tipo: 'time' }) + c('cierra', 'Cierra', { tipo: 'time' }) + c('zona', 'Zona (opcional)'),
    kioskos: () => c('nombre', 'Nombre') + c('ubicacion', 'Ubicación'),
    categorias: () => c('nombre', 'Nombre visible') + c('prefijo', 'Letra del turno', { extra: 'maxlength="1"' }) + c('desc', 'Descripción (opcional)') + c('icono', 'Ícono', { ops: Object.entries(NOMBRE_ICONO) }) + check('editar', 'vuln', 'Es de atención prioritaria'),
    pantallas: () => c('nombre', 'Nombre') + c('ubicacion', 'Ubicación') + c('tipo', 'Tipo', { ops: Object.entries(AJUSTES.tiposPantalla) }),
    publicidad: () => c('nombre', 'Nombre') + c('duracion', 'Duración en segundos', { ayuda: 'Para cambiar el archivo, sube un contenido nuevo.' }),
    usuarios: () => c('nombre', 'Nombre') + c('correo', 'Correo', { tipo: 'email' }) + (x.rol === 'administrador' ? '' : c('rol', 'Rol', { ops: Object.entries(ROLES).filter(([r]) => r !== 'administrador') })),
  }[col]();
  return formulario('editar', `Editar ${COLECCIONES[col]} ${h(x.nombre || x.correo)}`, campos, 'Guardar cambios').replace('</form>', `${btn('noEditar', 'Cancelar', 'texto')}</form>`);
}
const check = (f, n, t) => `<label class="check"><input type="checkbox" id="${f}-${n}" data-f="${f}" name="${n}" ${val(f, n) ? 'checked' : ''}> ${t}</label>`;
const lugarElegido = t => { const n = filaDeCategoria(S, t.suc, t.cat).length + 1; return Math.min(+val('reinsertar', 'p_' + t.id) || n, n); };
function lugares(t) {
  const n = filaDeCategoria(S, t.suc, t.cat).length + 1;
  return `<select id="lugar-${t.id}" data-f="reinsertar" name="p_${t.id}" aria-label="Lugar de ${t.numero} en su categoría">${opciones(Array.from({ length: n }, (_, i) => [String(i + 1), i + 1 === n ? `${n} (al final)` : String(i + 1)]), String(lugarElegido(t)))}</select>`;
}
// Muestra lo que el sistema calcula por detrás para el tiempo estimado.
function vCalculo(s) {
  const n = cajasAbiertas(S, s.id).length;
  return `<section class="hoja"><h3>Cómo se calcula la espera ahora</h3><p>Se suma el promedio de atención de cada turno que está delante y se divide para las cajas abiertas. En ${h(s.nombre)} ${n === 0 ? 'no hay cajas abiertas, así que se calcula con una' : `hay ${plural(n, 'caja abierta', 'cajas abiertas')}`}.</p>
  ${tabla(['Categoría', 'Promedio de atención', 'Turnos delante', 'Espera de un turno nuevo'], esperaPorCategoria(S, s.id).map(e => [`<b>${h(e.cat.nombre)}</b>`, e.promedio == null ? 'Aún no hay datos' : minutos(e.promedio), e.delante, `<b>${tiempoTxt(e)}</b>`]), 'Ningún kiosko de esta sucursal ofrece categorías.')}</section>`;
}
const COLORES = [['Celeste', '#33a9e0', '#000000'], ['Verde', '#1f9d61', '#0c2b1f'], ['Rojo', '#d7263d', '#1d1d24'], ['Naranja', '#ff8a1f', '#16284a'], ['Morado', '#7a4fd0', '#f1ecfa']];
function estiloMarca({ principal: p, fondo: f }) {
  return { '--azul': p, '--sobre': sobre(p), '--t1': legible(p, '#ffffff'), '--t2': legible(p, '#1c2126'), '--fondo': f, '--sobrefondo': sobre(f) };
}
const PANEL = {
  configuracion: u => `<h3>Reglas de atención</h3>${ui.cfgSuc ? PANEL.atencion(u) : '<p class="aviso">Primero registra una sucursal.</p>'}${esAdmin(u) ? `<h3>Apariencia de la empresa</h3>${PANEL.apariencia()}` : ''}`,
  apariencia: () => {
    const d = ui.f.marca ??= { ...S.marca }, ok = c => /^#[0-9a-f]{6}$/i.test(c) ? c : '#000000';
    return `<p>Se aplican al kiosko, la pantalla de sala, el celular, la caja, el panel y el reporte, en todas las sucursales. El color del texto se ajusta solo para que siempre se lea.</p><div class="par">
    ${formulario('marca', 'Elige los colores', campo('marca', 'principal', 'Color principal', { tipo: 'color', ayuda: 'Botones y turno llamado.' }) + campo('marca', 'fondo', 'Color de fondo', { tipo: 'color', ayuda: 'Encabezados y pantalla de sala.' }) + `<div class="campo ancho"><span>Combinaciones listas</span><div class="muestras">${COLORES.map(([n, a, b]) => btn('combinar', `<i style="background:${a}"></i><i style="background:${b}"></i>${n}`, '', a + '|' + b)).join('')}</div></div>`, 'Guardar colores')}
    <div><h3>Vista previa</h3><div id="previa" style="${Object.entries(estiloMarca({ principal: ok(d.principal), fondo: ok(d.fondo) })).map(x => x.join(':')).join(';')}"><header>Tu empresa</header><div class="turno"><span>Pagos</span><strong>P-023</strong><em>Caja 2</em></div><p>Espera estimada: 5 min</p></div></div></div>`;
  },
  sucursales: () => errorDe('quitar') + tabla(['Nombre', 'Dirección', 'Horario', 'Zona', 'Acciones'], vivos(S.sucursales).map(s => [`<b>${h(s.nombre)}</b>${marcaInactivo(s)}`, h(s.direccion), s.abre ? `${s.abre} a ${s.cierra}` : '<span class="tenue">Sin definir</span>', h(s.zona) || '-', acciones('sucursales', s)]))
    + oEditar('sucursales', formulario('sucursal', 'Nueva sucursal', campo('sucursal', 'nombre', 'Nombre') + campo('sucursal', 'direccion', 'Dirección') + campo('sucursal', 'abre', 'Abre', { tipo: 'time' }) + campo('sucursal', 'cierra', 'Cierra', { tipo: 'time' }) + campo('sucursal', 'zona', 'Zona (opcional)'), 'Guardar sucursal')),
  kioskos: u => errorDe('quitar') + tabla(['Nombre', 'Ubicación', 'Sucursal', 'Categorías', ...(esAdmin(u) ? ['Acciones'] : [])], verDe(u, S.kioskos).map(k => [`<b>${h(k.nombre)}</b>${marcaInactivo(k)}`, h(k.ubicacion), nomSuc(k.suc),
    k.cats.length ? `<span class="chips">${k.cats.map(c => { const n = h(de(S.categorias, c).nombre); return `<span>${n}${esAdmin(u) ? btn('quitarCat', '×', '', `${k.id}|${c}`, `aria-label="Quitar ${n} de ${h(conSuc(k))}"`) : ''}</span>`; }).join('')}</span>` : '<span class="tenue">Ninguna</span>', ...(esAdmin(u) ? [acciones('kioskos', k)] : [])]))
    + (!esAdmin(u) ? '' : `<div class="par">${oEditar('kioskos', formulario('kiosko', 'Nuevo kiosko', campo('kiosko', 'nombre', 'Nombre') + campo('kiosko', 'ubicacion', 'Ubicación') + campo('kiosko', 'suc', 'Sucursal (opcional)', { ops: listaSuc(), primero: 'Asignar después' }), 'Guardar kiosko'))}${asignar('asigK', 'kioskos', 'un kiosko')}
    ${formulario('habilitar', 'Habilitar una categoría', campo('habilitar', 'cat', 'Categoría', { ops: vivos(S.categorias).map(c => [c.id, c.nombre]) }) + `<fieldset><legend>Kioskos</legend>${vivos(S.kioskos).map(k => check('habilitar', 'k_' + k.id, h(conSuc(k)))).join('')}</fieldset>`, 'Habilitar')}</div>`),
  categorias: () => errorDe('quitar') + tabla(['Letra', 'Nombre visible', 'Descripción', 'Sucursales que la usan', 'Acciones'], vivos(S.categorias).map(c => [`<b>${c.prefijo}</b>`, `<b class="conico">${icono(c.icono)}${h(c.nombre)}</b>${marcaInactivo(c)}`, (h(c.desc) || '-') + (c.vuln ? ' <span class="tenue">(prioritaria)</span>' : ''), vivos(S.sucursales).filter(s => s.cfg.cats.includes(c.id)).map(s => h(s.nombre)).join(', ') || '<span class="tenue">Ninguna</span>', acciones('categorias', c)]))
    + `${oEditar('categorias', formulario('nuevaCat', 'Nueva categoría', campo('nuevaCat', 'nombre', 'Nombre visible') + campo('nuevaCat', 'letra', 'Letra del turno', { ayuda: 'Por ejemplo, P da turnos como P-023.', extra: 'maxlength="1"' }) + campo('nuevaCat', 'desc', 'Descripción (opcional)') + campo('nuevaCat', 'icono', 'Ícono (opcional)', { ops: Object.entries(NOMBRE_ICONO) }) + check('nuevaCat', 'vuln', 'Es de atención prioritaria'), 'Crear categoría'))}
    <p class="tenue">Cada sucursal elige cuáles usa en Configuración. Después se habilitan en sus kioskos.</p>`,
  pantallas: u => errorDe('quitar') + tabla(['Nombre', 'Ubicación', 'Tipo', 'Sucursal', 'Publicidad', ...(esAdmin(u) ? ['Acciones'] : [])], verDe(u, S.pantallas).map(p => [`<b>${h(p.nombre)}</b>${marcaInactivo(p)}`, h(p.ubicacion), AJUSTES.tiposPantalla[p.tipo], nomSuc(p.suc), p.tipo === 'turnos' ? '-' : plural(p.ads.length, 'contenido', 'contenidos'), ...(esAdmin(u) ? [acciones('pantallas', p)] : [])]))
    + (!esAdmin(u) ? '' : `<div class="par">${oEditar('pantallas', formulario('pantalla', 'Nueva pantalla', campo('pantalla', 'nombre', 'Nombre') + campo('pantalla', 'ubicacion', 'Ubicación') + campo('pantalla', 'tipo', 'Tipo', { ops: Object.entries(AJUSTES.tiposPantalla), ayuda: 'Mixta muestra turnos y publicidad.' }) + campo('pantalla', 'suc', 'Sucursal (opcional)', { ops: listaSuc(), primero: 'Asignar después' }), 'Guardar pantalla'))}${asignar('asigP', 'pantallas', 'una pantalla')}</div>`),
  publicidad: () => {
    const l = ui.lista ?? [];
    return errorDe('quitar') + tabla(['Nombre', 'Tipo', 'Duración', 'Archivo', 'Acciones'], vivos(S.publicidad).map(a => [`<b>${h(a.nombre)}</b>${marcaInactivo(a)}`, a.tipo === 'video' ? 'Video' : 'Imagen', `${a.duracion} s`, h(a.archivo), acciones('publicidad', a)]))
      + `<div class="par">${oEditar('publicidad', formulario('anuncio', 'Subir contenido', campo('anuncio', 'nombre', 'Nombre') + campo('anuncio', 'archivo', 'Imagen o video', { tipo: 'file', ayuda: `JPG, PNG o MP4, de hasta ${AJUSTES.pesoMaximoMB} MB.`, extra: 'accept=".jpg,.jpeg,.png,.mp4"' }) + campo('anuncio', 'duracion', 'Duración en segundos'), 'Guardar contenido'))}
      ${formulario('programar', 'Programar una pantalla', campo('programar', 'pantalla', 'Pantalla', { ops: vivos(S.pantallas).map(p => [p.id, `${conSuc(p)} (${AJUSTES.tiposPantalla[p.tipo]})`]), extra: 'data-carga="programar"' }) + `<div class="campo"><span>Orden de reproducción</span><ol class="orden">${l.map((i, n) => `<li><span>${h(de(S.publicidad, i).nombre)}</span>${btn('adSube', '↑', '', n, `aria-label="Subir" ${n ? '' : 'disabled'}`)}${btn('adQuita', 'Quitar', 'texto', n)}</li>`).join('') || '<li class="tenue">Sin contenido elegido</li>'}</ol></div><div class="campo"><label for="ad-mas">Agregar contenido</label><select id="ad-mas" data-set="adMas">${opciones(vivos(S.publicidad).filter(a => !l.includes(a.id)).map(a => [a.id, a.nombre]), '', 'Elige un contenido')}</select></div>`, 'Guardar orden')}</div>`;
  },
  usuarios: () => errorDe('quitar') + tabla(['Nombre', 'Correo', 'Rol', 'Sucursal', 'Estado', 'Acciones'], vivos(S.usuarios).map(u => [`<b>${h(u.nombre) || '-'}</b>`, h(u.correo), ROLES[u.rol], u.rol === 'administrador' ? 'Todas' : nomSuc(u.suc), u.activo === false ? '<span class="estado inactivo">Inactivo</span>' : u.estado === 'activo' ? 'Activo' : 'Falta su primer ingreso', acciones('usuarios', u)]))
    + `<div class="par">${oEditar('usuarios', formulario('usuario', 'Nueva cuenta', campo('usuario', 'nombre', 'Nombre') + campo('usuario', 'correo', 'Correo', { tipo: 'email', ayuda: 'Recibirá una clave temporal para su primer ingreso.' }) + campo('usuario', 'rol', 'Rol', { ops: Object.entries(ROLES).filter(([r]) => r !== 'administrador') }) + campo('usuario', 'suc', 'Sucursal (opcional)', { ops: listaSuc(), primero: 'Asignar después' }), 'Crear usuario'))}${asignar('asigU', 'usuarios', 'un usuario')}</div>`,
  atencion: u => {
    const s = de(S.sucursales, u.suc || ui.cfgSuc), cp = ui.campos ?? s.cfg.campos, or = ui.orden ?? s.cfg.prioridad, ct = ui.cats ?? s.cfg.cats;
    return `${u.suc ? '' : `<div class="campo corto"><label for="cfg-suc">Sucursal</label><select id="cfg-suc" data-set="cfgSuc">${opciones(listaSuc(), s.id)}</select></div>`}<div class="par">
    <form class="ficha" data-form="usaCats"><h3>Categorías que usa la sucursal</h3>${errorDe('usaCats')}<div>${vivos(S.categorias).map(c => `<label class="check"><input type="checkbox" id="usa-${c.id}" data-usa="${c.id}" ${ct.includes(c.id) ? 'checked' : ''}> ${h(c.nombre)}</label>`).join('')}</div><small>Si quitas una, sus kioskos dejan de ofrecerla.</small><button class="pri">Guardar categorías</button></form>
    <form class="ficha" data-form="campos"><h3>Datos que pide el kiosko</h3>${errorDe('campos')}<table class="matriz"><thead><tr><th>Dato</th><th>Se muestra</th><th>Obligatorio</th></tr></thead><tbody>${Object.entries(AJUSTES.datosCliente).map(([c, n]) => `<tr><td>${n}</td>${['visible', 'requerido'].map(x => `<td><input type="checkbox" id="c-${c}-${x}" data-campo="${c}|${x}" aria-label="${n}: ${x === 'visible' ? 'se muestra' : 'obligatorio'}" ${cp[c][x] ? 'checked' : ''}></td>`).join('')}</tr>`).join('')}</tbody></table><button class="pri">Guardar datos</button></form>
    <form class="ficha" data-form="prioridad"><h3>Categorías que van primero</h3>${errorDe('prioridad')}<ol class="orden">${or.map((c, n) => `<li><span>${h(de(S.categorias, c).nombre)}</span>${btn('prSube', '↑', '', n, `aria-label="Subir ${h(de(S.categorias, c).nombre)}" ${n ? '' : 'disabled'}`)}</li>`).join('')}</ol><small>La atención prioritaria no se ordena aquí: entra un turno cada ${AJUSTES.regularesPorVulnerable} regulares.</small><button class="pri">Guardar orden</button></form>
    ${formulario('recuperacion', 'Recuperar un turno perdido', campo('recuperacion', 'minutos', 'Minutos permitidos', { extra: 'inputmode="numeric"', ayuda: `Ahora: ${s.cfg.recuperacion} minutos desde que se marca como perdido.` }), 'Guardar tiempo')}
    ${formulario('avisoCfg', 'Avisar al celular del cliente', campo('avisoCfg', 'turnos', 'Turnos que faltan', { extra: 'inputmode="numeric"', ayuda: `Ahora: se avisa cuando ${s.cfg.aviso === 1 ? 'falta 1 turno' : `faltan ${s.cfg.aviso} turnos`}.` }), 'Guardar aviso')}</div>${vCalculo(s)}`;
  },
  turnos: () => {
    const suc = ui.cfgSuc, b = val('buscar', 'numero').trim().toUpperCase(), lim = de(S.sucursales, suc).cfg.recuperacion;
    const l = S.turnos.filter(t => t.suc === suc && dia(t.creado) === dia(ahora()) && (b ? t.numero.includes(b) : t.estado === 'perdido')).reverse().slice(0, 12);
    return `<div class="campos"><div class="campo"><label for="cfg-suc">Sucursal</label><select id="cfg-suc" data-set="cfgSuc">${opciones(listaSuc(), suc)}</select></div>${campo('buscar', 'numero', 'Buscar por número', { ayuda: 'Sin búsqueda se muestran los perdidos de hoy.', extra: 'data-vivo' })}</div>${errorDe('reinsertar')}
    ${tabla(['Número', 'Categoría', 'Estado', 'Perdido', 'Lugar en su categoría', 'Acción'], l.map(t => [`<b>${t.numero}</b>`, h(de(S.categorias, t.cat).nombre), estado(t.estado), t.estado === 'perdido' ? `${hora(t.cerrado)}, ${ahora() > t.cerrado + lim * MIN ? 'vencido' : 'aún lo puede recuperar'}` : '-', t.estado === 'perdido' ? lugares(t) : '-', btn('reinsertar', 'Reincorporar', '', t.id)]), 'No hay turnos que mostrar.')}
    <h3>Fila actual</h3><ol class="tira">${ordenarFila(S, suc).map(t => `<li>${t.numero}</li>`).join('') || '<li class="tenue">Vacía</li>'}</ol>`;
  },
  reportes: u => {
    const r = ui.reporte;
    return formulario('reporte', 'Elige los filtros', campo('reporte', 'suc', 'Sucursal', { ops: S.sucursales.filter(x => esAdmin(u) || x.id === u.suc).map(x => [x.id, eliminados(x)]) }) + campo('reporte', 'desde', 'Desde', { tipo: 'date' }) + campo('reporte', 'hasta', 'Hasta', { tipo: 'date' }) + campo('reporte', 'cat', 'Categoría', { ops: S.categorias.map(c => [c.id, eliminados(c)]), primero: 'Todas' }) + campo('reporte', 'formato', 'Formato', { ops: [['pdf', 'PDF'], ['xlsx', 'Excel (XLSX)']] }), 'Generar reporte')
      + (r ? `<section class="hoja"><h3>${h(r.sucursal)}, del ${fechaCorta(r.desde)} al ${fechaCorta(r.hasta)}</h3>${[['Categoría', r.filas], ['Caja', r.cajas]].map(([t, l]) => tabla([t, 'Turnos', 'Atendidos', 'Perdidos', 'Cancelados', 'En curso', 'Espera', 'Atención'], [...l, r.total].map(f => [`<b>${h(f.nombre)}</b>`, f.emitidos, f.atendidos, f.perdidos, f.cancelados, f.abiertos, minutos(f.espera), minutos(f.atencion)]))).join('')}<p class="tenue">Espera y atención son promedios de los turnos atendidos. «Sin llamar» son turnos en espera o cancelados.</p>${btn('descargar', 'Descargar PDF', 'pri')}</section>` : '');
  },
};
function vPanel() {
  const u = ui.sesion.panel && de(S.usuarios, ui.sesion.panel);
  if (!u) return `<div class="panel fuera">${vAcceso('panel')}</div>`;
  const p = permitidas(u), sec = p.includes(ui.seccion) ? ui.seccion : p[0], libre = !esAdmin(u) && !u.suc;
  return `<div class="panel"><nav aria-label="Secciones del panel">${p.map(k => btn('seccion', SECCIONES[k][0], '', k, k === sec ? 'aria-current="page"' : '')).join('')}</nav><section class="contenido"><header><div><b>${h(u.nombre)}</b><span>${ROLES[u.rol]}${u.suc ? ', ' + nomSuc(u.suc) : ''}</span></div>${btn('salir', 'Cerrar sesión', 'texto', 'panel')}</header>${libre ? '<p class="aviso">Tu cuenta todavía no tiene sucursal. Pide a un administrador que te asigne una.</p>' : sec ? `<h2>${SECCIONES[sec][0]}</h2>${!ui.cfgSuc && sec === 'turnos' ? '<p class="aviso">Primero registra una sucursal.</p>' : PANEL[sec](u)}` : '<p class="aviso">Tu cuenta trabaja desde la vista Caja.</p>'}</section></div>`;
}

/* ---------- Página ---------- */
const selK = () => `<label for="sel-k">Kiosko</label><select id="sel-k" data-set="kiosko">${opciones(vivos(S.kioskos).map(k => [k.id, conSuc(k)]), ui.kiosko)}</select>`;
const selP = () => `<label for="sel-p">Pantalla de sala</label><select id="sel-p" data-set="pantalla">${opciones(vivos(S.pantallas).map(p => [p.id, conSuc(p)]), ui.pantalla)}</select>`;
const selC = () => {
  const l = S.turnos.filter(t => dia(t.creado) === dia(ahora()) && (['en_espera', 'llamado', 'perdido'].includes(t.estado) || t.codigo === ui.codigo)).reverse();
  return `<label for="sel-c">Celular</label><select id="sel-c" data-set="codigo">${opciones([...l.map(t => [t.codigo, `${t.numero} · ${de(S.sucursales, t.suc).nombre} · ${ESTADOS[t.estado]}`]), ['danado', 'QR dañado']], ui.codigo, 'Ningún ticket')}</select>`;
};
const selN = () => `<label for="sel-n">Navegador</label><select id="sel-n" data-set="navegador">${opciones([['chrome', 'Chrome o Edge'], ['safari', 'Safari en iPhone']], ui.navegador)}</select>`;
const REGIONES = {
  recorrido: [['kiosko', selK, vKiosko], ['sala', selP, vSala], ['caja', () => '<span>Caja</span>', vCaja], ['celular', selC, vCelular]],
  kiosko: [['kiosko', selK, vKiosko]], sala: [['sala', selP, vSala]], celular: [['celular', () => selC() + selN(), vCelular]], caja: [['caja', () => '<span>Caja</span>', vCaja]], panel: [['panel', () => '', vPanel]],
};
const vistaActual = () => VISTAS[location.hash.slice(1)] ? location.hash.slice(1) : 'recorrido';
let vista, puesto = {}, marcaPuesta;
function poner(id, html) {
  if (puesto[id] === html) return;
  puesto[id] = html;
  const n = $(id), a = document.activeElement, foco = n.contains(a) && a.id ? a.id : null;
  let ini, fin; if (foco) try { ini = a.selectionStart; fin = a.selectionEnd; } catch { /* sin selección */ }
  n.innerHTML = html;
  if (foco && $(foco)) { $(foco).focus({ preventScroll: true }); if (ini != null) try { $(foco).setSelectionRange(ini, fin); } catch { /* tipo sin selección */ } }
}
// Si se elimina o desactiva algo que estaba en uso, se pasa a lo siguiente disponible.
function revisarSeleccion() {
  for (const [k, col] of [['kiosko', 'kioskos'], ['pantalla', 'pantallas'], ['cfgSuc', 'sucursales']]) if (!vivos(S[col]).some(x => x.id === ui[k])) { ui[k] = vivos(S[col])[0]?.id ?? null; if (k === 'kiosko') ui.paso = 'inicio'; }
  for (const k of ['caja', 'panel']) if (ui.sesion[k] && !activo(de(S.usuarios, ui.sesion[k]))) ui.sesion[k] = null;
  if (ui.paso === 'datos' && !activo(de(S.categorias, ui.cat))) ui.paso = 'inicio';
}
function pintar() {
  revisarSeleccion();
  const v = vistaActual();
  if (v !== vista) {
    vista = v; puesto = { flotante: puesto.flotante };
    $('app').className = 'v-' + v;
    $('app').innerHTML = REGIONES[v].map(([r]) => `<section class="zona z-${r}"><div class="rotulo" id="r-${r}"></div><div id="z-${r}"></div></section>`).join('');
  }
  const m = JSON.stringify(S.marca);
  if (m !== marcaPuesta) { marcaPuesta = m; for (const [k, x] of Object.entries(estiloMarca(S.marca))) document.documentElement.style.setProperty(k, x); }
  revisarAvisos();
  poner('vistas', Object.entries(VISTAS).map(([k, t]) => `<a href="#${k}" ${k === v ? 'aria-current="page"' : ''}>${t}</a>`).join(''));
  poner('simular', `<span class="reloj">Hora simulada <b>${hora(ahora())}</b></span>${btn('hora', '+5 min', '', 5)}${btn('menu', 'Simular', '', '', `aria-expanded="${ui.menu}"`)}${ui.menu ? `<div class="menu"><h4>Prueba situaciones</h4>${[['kioskoSinRed', 'Kiosko sin conexión'], ['sinServidor', 'Falla al guardar en caja y panel'], ['reportesCaidos', 'Servicio de reportes caído']].map(([k, t]) => `<label class="check"><input type="checkbox" id="sim-${k}" data-sim="${k}" ${S.sim[k] ? 'checked' : ''}> ${t}</label>`).join('')}${btn('hora', 'Avanzar 1 hora', '', 60)}${btn('reiniciar', 'Reiniciar datos de ejemplo', 'mal')}</div>` : ''}`);
  for (const [r, rot, f] of REGIONES[v]) { poner('r-' + r, rot()); poner('z-' + r, f()); }
  avisoFlotante();
}
let reloj;
function decir(txt) { $('mensaje').textContent = txt; $('mensaje').hidden = false; clearTimeout(reloj); reloj = setTimeout(() => { $('mensaje').hidden = true; }, 4500); }
function hacer(f, op, bien) {
  delete ui.e[f];
  try { const r = op(); escribir(LLAVE, S); if (bien) decir(typeof bien === 'function' ? bien(r) : bien); return r ?? true; }
  catch (e) { if (!e.codigo) throw e; ui.e[f] = { _: e.message, ...e.campos }; return null; }
}
const limpiar = f => { delete ui.f[f]; };
const usuarioPanel = () => de(S.usuarios, ui.sesion.panel);
function entrarComo(u, donde) {
  if (donde === 'caja' && u.rol !== 'cajero') { ui.e.entrarCaja = { _: 'Esta cuenta no es de cajero.' }; return; }
  if (u.rol === 'cajero' && u.suc && !cajaDe(u)) {
    const libre = AJUSTES.cajas.find(c => !S.cajas.some(x => x.suc === u.suc && x.caja === c));
    if (!libre) { ui.e[donde === 'caja' ? 'entrarCaja' : 'entrar'] = { _: 'Todas las cajas de tu sucursal están abiertas.' }; return; }
    hacer('caja', () => abrirCaja(S, u, libre));
  }
  ui.f = {}; ui.e = {};
  if (u.rol === 'cajero') { ui.sesion.caja = u.id; if (donde !== 'caja') location.hash = 'caja'; } else { ui.sesion.panel = u.id; ui.seccion = permitidas(u)[0]; ui.campos = ui.orden = ui.cats = ui.reporte = null; }
}
function sacarTurno() {
  const t = hacer('turno', () => emitirTurno(S, ui.kiosko, ui.cat, ui.f.turno ?? {}, ahora()));
  if (t) { ui.paso = 'ticket'; ui.ticket = t.id; ui.campoK = null; limpiar('turno'); }
}

const ENVIOS = {
  turno: sacarTurno,
  entrar: d => { const u = hacer('entrar', () => iniciarSesion(S, d)); if (u) entrarComo(u, 'panel'); },
  entrarCaja: d => { const u = hacer('entrarCaja', () => iniciarSesion(S, d)); if (u) entrarComo(u, 'caja'); },
  primer: d => { const u = hacer('primer', () => primerIngreso(S, d, ahora()), 'Contraseña creada'); if (u) entrarComo(u, 'panel'); },
  central: d => { const ok = hacer('central', () => ({ ok: crearAdministrador(S, d, ahora()) }), r => r.ok ? 'Administrador creado. Su clave está en los correos simulados.' : 'La cuenta se creó, pero el correo no llegó.'); if (ok) limpiar('central'); },
  sucursal: d => hacer('sucursal', () => crearSucursal(S, d), r => `Sucursal ${r.nombre} registrada`) && limpiar('sucursal'),
  kiosko: d => hacer('kiosko', () => crearKiosko(S, d), 'Kiosko registrado') && limpiar('kiosko'),
  pantalla: d => hacer('pantalla', () => crearPantalla(S, d), 'Pantalla registrada') && limpiar('pantalla'),
  usuario: d => hacer('usuario', () => ({ ok: crearUsuario(S, d, ahora()) }), r => r.ok ? 'Cuenta creada. Su clave está en Primer ingreso.' : 'La cuenta se creó, pero el correo no llegó.') && limpiar('usuario'),
  asigK: d => hacer('asigK', () => asignarSucursal(S, 'kioskos', d), 'Kiosko asignado') && limpiar('asigK'),
  asigP: d => hacer('asigP', () => asignarSucursal(S, 'pantallas', d), 'Pantalla asignada') && limpiar('asigP'),
  asigU: d => hacer('asigU', () => asignarSucursal(S, 'usuarios', d), 'Usuario asignado') && limpiar('asigU'),
  editar: d => {
    const [col, id] = ui.editar.split('|');
    if (hacer('editar', () => editarRegistro(S, col, id, d), 'Cambios guardados')) { ui.editar = null; limpiar('editar'); }
  },
  nuevaCat: d => hacer('nuevaCat', () => crearCategoria(S, d), r => `Categoría ${r.nombre} creada. Elige qué sucursales la usan en Configuración.`) && limpiar('nuevaCat'),
  marca: d => hacer('marca', () => guardarMarca(S, d), 'Colores guardados') && limpiar('marca'),
  usaCats: () => { const s = usuarioPanel().suc || ui.cfgSuc; if (hacer('usaCats', () => elegirCategorias(S, s, ui.cats ?? de(S.sucursales, s).cfg.cats), 'Categorías de la sucursal guardadas')) ui.cats = ui.orden = null; },
  avisoCfg: d => hacer('avisoCfg', () => guardarAviso(S, usuarioPanel().suc || ui.cfgSuc, d.turnos ?? ''), 'Aviso guardado') && limpiar('avisoCfg'),
  habilitar: d => hacer('habilitar', () => habilitarCategoria(S, d.cat, Object.keys(d).filter(k => k.startsWith('k_') && d[k]).map(k => k.slice(2))), 'Categoría habilitada') && limpiar('habilitar'),
  anuncio: d => { const url = d.url; const p = hacer('anuncio', () => subirPublicidad(S, { nombre: d.nombre, archivo: d.archivo ?? '', peso: d.peso ?? 0, duracion: d.duracion ?? '' }), 'Contenido guardado'); if (p) { if (url) archivos[p.id] = url; limpiar('anuncio'); } },
  programar: d => hacer('programar', () => asignarPublicidad(S, d.pantalla, ui.lista ?? []), 'Orden guardado'),
  campos: () => { const s = usuarioPanel().suc || ui.cfgSuc; if (hacer('campos', () => guardarCampos(S, s, ui.campos ?? de(S.sucursales, s).cfg.campos), 'Datos del kiosko guardados')) ui.campos = null; },
  prioridad: () => { const s = usuarioPanel().suc || ui.cfgSuc; if (hacer('prioridad', () => guardarPrioridad(S, s, ui.orden ?? de(S.sucursales, s).cfg.prioridad), 'Orden guardado')) ui.orden = null; },
  recuperacion: d => hacer('recuperacion', () => guardarRecuperacion(S, usuarioPanel().suc || ui.cfgSuc, d.minutos ?? ''), 'Tiempo guardado') && limpiar('recuperacion'),
  reporte: d => { ui.reporte = hacer('reporte', () => generarReporte(S, d)); },
};
const ACCIONES = {
  kCat: x => {
    delete ui.e.turno; ui.cat = x;
    const k = de(S.kioskos, ui.kiosko);
    if (de(S.categorias, x).vuln && !k.cats.includes(x)) { ui.paso = 'noprio'; return; }
    if (Object.values(de(S.sucursales, k.suc).cfg.campos).some(r => r.visible)) ui.paso = 'datos'; else sacarTurno();
  },
  tecla: teclear,
  kFin: () => { ui.paso = 'inicio'; ui.campoK = null; limpiar('turno'); delete ui.e.turno; },
  escanear: x => { ui.codigo = x; ui.aviso = null; ui.confirmar = null; delete ui.e.celular; ui.paso = 'inicio'; if (vista === 'kiosko') location.hash = 'celular'; else $('z-celular').scrollIntoView({ block: 'nearest' }); },
  avisos: () => {
    if (ui.navegador === 'safari') { ui.e.celular = { _: 'Safari de iPhone no admite estos avisos. Usa Chrome o Edge en otro equipo, o mira la pantalla de la sala.' }; return; }
    hacer('celular', () => { seguimiento(S, ui.codigo, ahora()).t.avisos = true; });
  },
  verCelular: () => { if (vista !== 'recorrido') location.hash = 'celular'; else $('z-celular').scrollIntoView({ block: 'start' }); },
  cerrarAviso: () => { ui.aviso = null; },
  pedirCancelar: () => { ui.confirmar = 'cancelar'; }, noCancelar: () => { ui.confirmar = null; },
  cancelar: () => { hacer('celular', () => cancelarTurno(S, ui.codigo, ahora())); ui.confirmar = null; },
  recuperar: () => hacer('celular', () => recuperarTurno(S, ui.codigo, ahora())),
  llamar: () => hacer('caja', () => llamarSiguiente(S, de(S.usuarios, ui.sesion.caja).suc, cajaDe(de(S.usuarios, ui.sesion.caja)), ahora())),
  atendido: x => hacer('caja', () => cerrarTurno(S, x, 'atendido', ahora())),
  pedirPerdido: x => { ui.confirmar = 'perdido|' + x; },
  perdido: x => { hacer('caja', () => cerrarTurno(S, x, 'perdido', ahora())); ui.confirmar = null; },
  salir: x => {
    if (x === 'caja' && !hacer('caja', () => { cerrarCaja(S, de(S.usuarios, ui.sesion.caja)); })) return;
    ui.sesion[x] = null; ui.f = {}; ui.e = {};
  },
  editar: x => {
    const [col, id] = x.split('|'), r = de(S[col], id), campos = { sucursales: ['nombre', 'direccion', 'abre', 'cierra', 'zona'], kioskos: ['nombre', 'ubicacion'], categorias: ['nombre', 'prefijo', 'desc', 'icono', 'vuln'], pantallas: ['nombre', 'ubicacion', 'tipo'], publicidad: ['nombre', 'duracion'], usuarios: ['nombre', 'correo', 'rol'] }[col];
    ui.editar = x; ui.confirmar = null; ui.e = {}; ui.f.editar = Object.fromEntries(campos.map(c => [c, r[c]]));
    pintar(); $('editar-nombre').focus(); document.querySelector('[data-form=editar]').scrollIntoView({ block: 'center' });
  },
  noEditar: () => { ui.editar = null; limpiar('editar'); delete ui.e.editar; },
  activar: x => { const [col, id] = x.split('|'), r = de(S[col], id), si = r.activo === false; hacer('quitar', () => editarRegistro(S, col, id, { activo: si }), `${r.nombre || r.correo}: ${si ? 'vuelve a estar en uso' : 'queda en pausa'}`); },
  pedirEliminar: x => { ui.confirmar = x; delete ui.e.quitar; },
  eliminar: x => { const [col, id] = x.split('|'), r = de(S[col], id); hacer('quitar', () => eliminarRegistro(S, col, id), `${r.nombre || r.correo} ya no aparece en el sistema`); ui.confirmar = null; if (ui.editar === x) ACCIONES.noEditar(); if (col === 'publicidad') ui.lista = ui.lista?.filter(i => i !== id) ?? null; },
  quitar: x => { const [col, id] = x.split('|'), n = de(S[col], id).nombre; hacer('quitar', () => quitarSucursal(S, col, id), `${n} quedó sin sucursal`); },
  combinar: x => { const [principal, fondo] = x.split('|'); ui.f.marca = { principal, fondo }; delete ui.e.marca; },
  quitarCat: x => { const [k, c] = x.split('|'); hacer('quitar', () => quitarCategoriaDeKiosko(S, k, c), 'Categoría quitada del kiosko'); },
  reenviar: () => hacer('primer', () => reenviarOtp(S, ui.f.primer ?? {}, ahora()), 'Si la cuenta está pendiente, ya le enviamos una clave nueva.'),
  acceso: x => { ui.acceso = x; ui.e = {}; },
  demo: x => { const [donde, correo] = x.split('|'); ENVIOS[donde === 'caja' ? 'entrarCaja' : 'entrar']({ correo, contrasena: 'demo1234' }); },
  usarOtp: x => { const [correo, otp] = x.split('|'); ui.f.primer = { ...ui.f.primer, correo, otp }; },
  seccion: x => { ui.seccion = x; ui.e = {}; ui.editar = ui.confirmar = null; limpiar('marca'); ui.campos = ui.orden = ui.cats = null; if (x === 'reportes' && !ui.f.reporte) ui.f.reporte = { formato: 'pdf' }; },
  adSube: n => { const l = ui.lista; [l[n - 1], l[n]] = [l[n], l[n - 1]]; }, adQuita: n => { ui.lista.splice(n, 1); },
  prSube: n => { const s = de(S.sucursales, usuarioPanel().suc || ui.cfgSuc), l = ui.orden ??= [...s.cfg.prioridad]; [l[n - 1], l[n]] = [l[n], l[n - 1]]; },
  reinsertar: x => { const n = de(S.turnos, x).numero; if (hacer('reinsertar', () => reinsertarTurno(S, x, lugarElegido(de(S.turnos, x))), `${n} volvió a su categoría`)) limpiar('reinsertar'); },
  descargar: async () => {
    const r = ui.reporte, nombre = `reporte-${r.sucursal.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${r.desde}-a-${r.hasta}.pdf`, data = new Blob([reportePdf(r, ahora(), S.marca)], { type: 'application/pdf' });
    try {
      if (window.claude?.use) {
        const d = await window.claude.use('downloads');
        if (!d) return decir('La descarga no está disponible en esta vista.');
        await d.save({ filename: nombre, data });
      } else {
        const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = nombre; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }
      decir('Reporte descargado');
    } catch { decir('No se descargó el reporte.'); }
  },
  hora: x => { desfase += x * MIN; guardarReloj(); }, menu: () => { ui.menu = !ui.menu; },
  reiniciar: () => { reiniciar(); ui = uiInicial(); previo = {}; primerTurno(); decir('Datos de ejemplo restaurados'); },
};
const CAMBIOS = {
  kiosko: v => { ui.kiosko = v; ACCIONES.kFin(); }, pantalla: v => { ui.pantalla = v; }, navegador: v => { ui.navegador = v; delete ui.e.celular; },
  codigo: v => { ui.codigo = v || null; ui.aviso = null; ui.confirmar = null; delete ui.e.celular; }, caja: v => hacer('caja', () => abrirCaja(S, de(S.usuarios, ui.sesion.caja), v)),
  cfgSuc: v => { ui.cfgSuc = v; ui.campos = ui.orden = ui.cats = null; ui.e = {}; limpiar('reinsertar'); }, adMas: v => { if (v) (ui.lista ??= []).push(v); },
};
const CARGAS = {
  programar: v => { ui.lista = v ? [...de(S.pantallas, v).ads] : []; delete ui.e.programar; },
};

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const x = b.dataset.x; ACCIONES[b.dataset.act](x !== '' && !isNaN(x) ? +x : x); pintar();
});
// Tocar una tecla no quita el cursor del campo; tocar un campo cambia el teclado.
document.addEventListener('mousedown', e => { if (e.target.closest('.tecla')) e.preventDefault(); });
document.addEventListener('focusin', e => {
  const c = e.target; if (c.dataset?.f !== 'turno' || c.name === campoActivo()) return;
  ui.campoK = c.name; pintar();
});
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target.dataset.form; ENVIOS[f](ui.f[f] ?? {}); pintar();
  document.querySelector(`[data-form="${f}"] [aria-invalid]`)?.focus();
});
document.addEventListener('input', e => {
  const c = e.target; if (!c.dataset.f || c.type === 'file' || c.tagName === 'SELECT') return;
  if (c.dataset.num != null) { const n = c.value.replace(/\D/g, ''); if (n !== c.value) c.value = n; }
  (ui.f[c.dataset.f] ??= {})[c.name] = c.type === 'checkbox' ? c.checked : c.value;
  // Se escribe sin volver a dibujar, salvo en las búsquedas en vivo.
  if (c.type === 'color') for (const [k, v] of Object.entries(estiloMarca(ui.f.marca))) $('previa').style.setProperty(k, v);
  if (c.dataset.vivo != null) pintar();
  else for (const [r, , f] of REGIONES[vista]) puesto['z-' + r] = f();
});
document.addEventListener('change', e => {
  const c = e.target, d = c.dataset;
  if (d.set) CAMBIOS[d.set](c.value);
  else if (d.sim) { S.sim[d.sim] = c.checked; escribir(LLAVE, S); }
  else if (d.usa) { const s = de(S.sucursales, usuarioPanel().suc || ui.cfgSuc), l = ui.cats ?? s.cfg.cats; ui.cats = c.checked ? [...l, d.usa] : l.filter(i => i !== d.usa); }
  else if (d.campo) { const s = de(S.sucursales, usuarioPanel().suc || ui.cfgSuc), [n, x] = d.campo.split('|'); (ui.campos ??= JSON.parse(JSON.stringify(s.cfg.campos)))[n][x] = c.checked; }
  else if (d.f && c.tagName === 'SELECT') { (ui.f[d.f] ??= {})[c.name] = c.value; if (d.carga) CARGAS[d.carga](c.value); }
  else if (d.f && c.type === 'file') { const a = c.files[0]; ui.f[d.f] = { ...ui.f[d.f], [c.name]: a?.name ?? '', peso: a?.size ?? 0, url: a && /^(image|video)\//.test(a.type) ? URL.createObjectURL(a) : null }; }
  else return;
  pintar();
});
addEventListener('scroll', avisoFlotante, { passive: true });
addEventListener('hashchange', () => { ui.menu = false; pintar(); scrollTo(0, 0); });
// Dos pestañas abiertas comparten la misma fila.
addEventListener('storage', e => {
  if (e.key === LLAVE && e.newValue) S = actualizarDatos(JSON.parse(e.newValue));
  if (e.key === RELOJ && e.newValue) desfase = JSON.parse(e.newValue).desfase;
  pintar();
});
pintar();
setInterval(pintar, 1000);
setInterval(guardarReloj, 10000);
}
