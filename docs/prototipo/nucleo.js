/* Reglas del Turnero con datos simulados. No toca la pantalla: aquí solo hay datos y operaciones.
   Los códigos de error son los mismos de la especificación OpenAPI. */

// Valores provisionales: cambian aquí y se aplican en todo el prototipo.
const AJUSTES = {
  regularesPorVulnerable: 2,   // RN-07
  avisoInicial: 3,             // turnos que faltan para avisar, si la sucursal no lo cambia
  otpMinutos: 15,              // vigencia de la clave temporal
  recuperacionInicial: 10,     // minutos para recuperar en una sucursal nueva
  datosCliente: { cedula: 'Cédula', nombre: 'Nombre', telefono: 'Teléfono' },
  formatoDatos: {               // se revisan en el kiosko al sacar el turno
    cedula: { patron: /^\d{10}$/, largo: 10, mensaje: 'La cédula debe tener 10 números, sin letras ni espacios.' },
    telefono: { patron: /^\d{9,10}$/, largo: 10, mensaje: 'El teléfono debe tener 9 o 10 números, sin letras ni espacios.' },
  },
  tiposPantalla: { turnos: 'Turnos', publicidad: 'Publicidad', mixta: 'Mixta' },
  formatos: { imagen: ['jpg', 'jpeg', 'png'], video: ['mp4'] },
  pesoMaximoMB: 50,
  marca: { principal: '#33a9e0', fondo: '#000000' }, // colores de la empresa; se cambian en el panel
  cajas: ['Caja 1', 'Caja 2', 'Caja 3', 'Caja 4'],
};
const ROLES = { administrador: 'Administrador', gerente: 'Gerente', tecnico: 'Técnico', cajero: 'Cajero' };
const ESTADOS = { en_espera: 'En espera', llamado: 'Llamado', atendido: 'Atendido', perdido: 'Perdido', cancelado: 'Cancelado' };
const MIN = 60000;

function falla(codigo, mensaje, campos = {}) {
  const e = new Error(mensaje); e.codigo = codigo; e.campos = campos; return e;
}
const vacio = v => !String(v ?? '').trim();
const igual = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
const correoValido = c => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(c).trim());
const dia = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const hora = t => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const resumen = s => { let h = 5381; for (const c of String(s)) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
const aleatorio = (n, abc) => Array.from(crypto.getRandomValues(new Uint32Array(n)), x => abc[x % abc.length]).join('');
const codigoQr = () => aleatorio(22, 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789');
const nuevoId = (S, p) => p + (++S.ids);
const de = (lista, id) => lista.find(x => x.id === id);
// Eliminar es lógico: el registro se conserva para el historial, pero deja de aparecer.
const vivos = lista => lista.filter(x => !x.eliminado);
const activo = x => !!x && !x.eliminado && x.activo !== false;

function exigir(datos, campos) {
  const faltan = {};
  for (const [k, etiqueta] of Object.entries(campos)) if (vacio(datos[k])) faltan[k] = `Completa ${etiqueta}.`;
  if (Object.keys(faltan).length) throw falla('ERROR_VALIDACION', 'Faltan datos obligatorios.', faltan);
}
function conServidor(S) {
  if (S.sim.sinServidor) throw falla('ERROR_INTERNO', 'Se perdió la conexión al guardar. No se cambió nada; intenta de nuevo.');
}

/* ---------- Fila ---------- */

// Orden: prioridad de categorías de la sucursal, luego llegada. Un vulnerable entra cada dos regulares.
function ordenarFila(S, idSuc, extra) {
  const suc = de(S.sucursales, idSuc), prio = suc.cfg.prioridad;
  const lugar = t => { const i = prio.indexOf(t.cat); return i < 0 ? 99 : i; };
  const espera = S.turnos.filter(t => t.suc === idSuc && t.estado === 'en_espera');
  if (extra) espera.push(extra);
  const reg = espera.filter(t => !t.vuln).sort((a, b) => lugar(a) - lugar(b) || a.orden - b.orden);
  const vul = espera.filter(t => t.vuln).sort((a, b) => a.orden - b.orden);
  let cuenta = 0;
  if (vul.length) {
    const ll = S.llamadas.filter(l => l.suc === idSuc);
    const desde = Math.max(vul[0].orden, ...ll.filter(l => l.vuln).map(l => l.orden));
    cuenta = ll.filter(l => !l.vuln && l.orden > desde).length;
  }
  const sale = [];
  while (reg.length || vul.length) {
    if (vul.length && (cuenta >= AJUSTES.regularesPorVulnerable || !reg.length)) { sale.push(vul.shift()); cuenta = 0; }
    else { sale.push(reg.shift()); cuenta++; }
  }
  return sale;
}
const filaDeCategoria = (S, idSuc, idCat) => S.turnos.filter(t => t.suc === idSuc && t.cat === idCat && t.estado === 'en_espera').sort((a, b) => a.orden - b.orden);

/* ---------- Tiempo estimado ---------- */

// Espera = suma del promedio de atención de cada turno que está delante, dividida para las cajas abiertas.
// Una caja está abierta mientras su cajero tiene la sesión iniciada. Si no hay ninguna, se calcula con una.
const cajasAbiertas = (S, idSuc) => S.cajas.filter(c => c.suc === idSuc);

function promedios(S, idSuc) {
  const suma = {}; let total = 0, n = 0;
  for (const t of S.turnos) if (t.suc === idSuc && t.estado === 'atendido') {
    const m = (t.cerrado - t.llamado) / MIN, c = suma[t.cat] ??= [0, 0];
    c[0] += m; c[1]++; total += m; n++;
  }
  if (!n) return null;
  return cat => suma[cat] ? suma[cat][0] / suma[cat][1] : total / n;
}
function estimar(S, idSuc, delante) {
  const prom = promedios(S, idSuc);
  if (!prom) return { disponible: false };
  const cajas = cajasAbiertas(S, idSuc).length || 1;
  return { disponible: true, minutos: Math.ceil(delante.reduce((s, t) => s + prom(t.cat), 0) / cajas) };
}
function esperaPorCategoria(S, idSuc) {
  const usadas = new Set(vivos(S.kioskos).filter(k => k.suc === idSuc && activo(k)).flatMap(k => k.cats));
  return vivos(S.categorias).filter(c => usadas.has(c.id) && activo(c)).map(c => {
    const yo = { cat: c.id, vuln: c.vuln, orden: S.orden + 1, estado: 'en_espera', suc: idSuc };
    const f = ordenarFila(S, idSuc, yo);
    return { cat: c, delante: f.indexOf(yo), promedio: promedios(S, idSuc)?.(c.id) ?? null, ...estimar(S, idSuc, f.slice(0, f.indexOf(yo))) };
  });
}
function seguimiento(S, codigo, ahora) {
  const t = S.turnos.find(x => x.codigo === codigo);
  if (!t) throw falla('QR_INVALIDO', 'No reconocemos este código QR. Acércate a recepción con tu ticket.');
  const suc = de(S.sucursales, t.suc), r = { t, suc, cat: de(S.categorias, t.cat) };
  if (t.estado === 'en_espera') {
    const f = ordenarFila(S, t.suc), i = f.indexOf(t);
    r.delante = i; r.tiempo = estimar(S, t.suc, f.slice(0, i));
  }
  if (t.estado === 'perdido') r.limite = t.cerrado + suc.cfg.recuperacion * MIN;
  return r;
}

/* ---------- Turnos ---------- */

function abierta(suc, ahora) {
  return !!(suc.abre && suc.cierra) && hora(ahora) >= suc.abre && hora(ahora) < suc.cierra;
}
function emitirTurno(S, idKiosko, idCat, datos, ahora) {
  if (S.sim.kioskoSinRed) throw falla('SERVICIO_NO_DISPONIBLE', 'Este kiosko no tiene conexión. Pide tu turno en recepción.');
  const k = de(S.kioskos, idKiosko), suc = de(S.sucursales, k.suc), cat = de(S.categorias, idCat);
  if (!activo(k)) throw falla('SERVICIO_NO_DISPONIBLE', 'Este kiosko está desactivado. Acércate a recepción.');
  if (!suc) throw falla('SIN_SUCURSAL', 'Este kiosko todavía no está asignado a una sucursal.');
  if (!activo(suc)) throw falla('SERVICIO_NO_DISPONIBLE', 'Esta sucursal no está atendiendo por ahora.');
  if (!abierta(suc, ahora)) throw falla('FUERA_DE_HORARIO', 'La sucursal está cerrada en este momento.');
  if (!k.cats.includes(idCat) || !activo(cat)) throw falla('CATEGORIA_NO_DISPONIBLE', 'Esta atención no está disponible en este kiosko. Acércate a recepción.');
  const oblig = {}, visibles = {};
  for (const [c, r] of Object.entries(suc.cfg.campos)) if (r.visible) {
    if (r.requerido) oblig[c] = AJUSTES.datosCliente[c].toLowerCase();
    if (!vacio(datos[c])) visibles[c] = datos[c].trim();
  }
  exigir(datos, oblig);
  const malos = {};
  for (const [c, v] of Object.entries(visibles)) if (AJUSTES.formatoDatos[c] && !AJUSTES.formatoDatos[c].patron.test(v)) malos[c] = AJUSTES.formatoDatos[c].mensaje;
  if (Object.keys(malos).length) throw falla('ERROR_VALIDACION', 'Revisa los datos marcados.', malos);
  const clave = `${suc.id}|${cat.prefijo}|${dia(ahora)}`;
  S.numeros[clave] = (S.numeros[clave] || 0) + 1;
  const t = {
    id: nuevoId(S, 't'), numero: `${cat.prefijo}-${String(S.numeros[clave]).padStart(3, '0')}`, codigo: codigoQr(),
    suc: suc.id, cat: cat.id, vuln: cat.vuln, datos: visibles, creado: ahora, orden: ++S.orden, estado: 'en_espera',
  };
  S.turnos.push(t);
  return t;
}
function abrirCaja(S, u, caja) {
  const otra = S.cajas.find(c => c.suc === u.suc && c.caja === caja && c.usuario !== u.id);
  if (otra) throw falla('CONFLICTO', `${caja} ya está abierta por ${de(S.usuarios, otra.usuario).nombre}.`);
  cerrarCaja(S, u);
  S.cajas.push({ suc: u.suc, caja, usuario: u.id });
}
function cerrarCaja(S, u) {
  const c = S.cajas.find(x => x.usuario === u.id);
  if (c && turnoDeCaja(S, c.suc, c.caja)) throw falla('CONFLICTO', `Cierra el turno ${turnoDeCaja(S, c.suc, c.caja).numero} antes de dejar ${c.caja}.`);
  S.cajas = S.cajas.filter(x => x !== c);
}
const turnoDeCaja = (S, idSuc, caja) => S.turnos.find(t => t.suc === idSuc && t.caja === caja && t.estado === 'llamado');
function llamarSiguiente(S, idSuc, caja, ahora) {
  conServidor(S);
  if (vacio(caja)) throw falla('ERROR_VALIDACION', 'Elige tu caja antes de llamar.');
  if (turnoDeCaja(S, idSuc, caja)) throw falla('CONFLICTO', 'Cierra el turno actual antes de llamar a otro.');
  const t = ordenarFila(S, idSuc)[0];
  if (!t) throw falla('SIN_TURNOS_EN_ESPERA', 'No hay turnos en espera.');
  Object.assign(t, { estado: 'llamado', caja, llamado: ahora });
  S.llamadas.push({ suc: idSuc, vuln: t.vuln, orden: ++S.orden });
  S.llamadas = S.llamadas.slice(-200);
  t.ordenLlamado = S.orden;
  return t;
}
function cerrarTurno(S, idTurno, estado, ahora) {
  conServidor(S);
  const t = de(S.turnos, idTurno);
  if (t.estado !== 'llamado') throw falla('TURNO_NO_LLAMADO', 'Solo se puede cerrar un turno que ya fue llamado.');
  Object.assign(t, { estado, cerrado: ahora });
}
function cancelarTurno(S, codigo, ahora) {
  const { t } = seguimiento(S, codigo, ahora);
  if (t.estado !== 'en_espera') throw falla('TURNO_NO_CANCELABLE', t.estado === 'llamado'
    ? 'Ya te llamaron, así que el turno no se puede cancelar.' : 'Este turno ya está cerrado y no se puede cancelar.');
  Object.assign(t, { estado: 'cancelado', cerrado: ahora });
}
function reabrir(S, t) {
  t.orden = ++S.orden; t.estado = 'en_espera';
  delete t.caja; delete t.llamado; delete t.cerrado; delete t.ordenLlamado;
}
function recuperarTurno(S, codigo, ahora) {
  const { t, limite } = seguimiento(S, codigo, ahora);
  if (t.estado !== 'perdido') throw falla('TURNO_NO_PERDIDO', 'Solo se puede recuperar un turno perdido.');
  if (ahora > limite) throw falla('TIEMPO_RECUPERACION_VENCIDO', 'Ya pasó el tiempo para recuperarlo. Acércate a un administrador de la sucursal.');
  reabrir(S, t);
}
// El turno vuelve a su categoría, en el lugar que elige el administrador.
function reinsertarTurno(S, idTurno, posicion) {
  conServidor(S);
  const t = de(S.turnos, idTurno);
  if (t.estado === 'atendido') throw falla('TURNO_CERRADO', `El turno ${t.numero} ya fue atendido y no se puede modificar.`);
  if (t.estado !== 'perdido') throw falla('TURNO_NO_PERDIDO', `El turno ${t.numero} no está perdido.`);
  const f = filaDeCategoria(S, t.suc, t.cat), n = f.length + 1, p = Number(posicion);
  if (!Number.isInteger(p) || p < 1 || p > n) throw falla('ERROR_VALIDACION', `Elige una posición entre 1 y ${n}.`);
  reabrir(S, t);
  if (p < n) t.orden = p === 1 ? f[0].orden - .5 : (f[p - 2].orden + f[p - 1].orden) / 2;
}

/* ---------- Acceso y cuentas ---------- */

function enviarOtp(S, u, ahora) {
  const otp = aleatorio(6, '0123456789');
  u.otp = resumen(otp); u.otpVence = ahora + AJUSTES.otpMinutos * MIN;
  const ok = !/rebota/i.test(u.correo);
  S.correos.unshift({ para: u.correo, otp: ok ? otp : null, fecha: ahora, ok });
  S.correos = S.correos.slice(0, 8);
  return ok;
}
function crearAdministrador(S, d, ahora) {
  conServidor(S);
  exigir(d, { correo: 'el correo' });
  if (!correoValido(d.correo)) throw falla('ERROR_VALIDACION', 'El correo no es válido.', { correo: 'Escribe un correo como nombre@empresa.com.' });
  if (vivos(S.usuarios).some(u => igual(u.correo, d.correo))) throw falla('REGISTRO_DUPLICADO', 'Ese correo ya está en uso.', { correo: 'Ya existe una cuenta con este correo.' });
  const u = { id: nuevoId(S, 'u'), nombre: '', correo: d.correo.trim(), rol: 'administrador', suc: null, estado: 'pendiente' };
  S.usuarios.push(u);
  return enviarOtp(S, u, ahora);
}
// La respuesta es la misma aunque la cuenta no exista, para no revelar correos.
function reenviarOtp(S, d, ahora) {
  conServidor(S);
  exigir(d, { correo: 'el correo' });
  if (!correoValido(d.correo)) throw falla('ERROR_VALIDACION', 'El correo no es válido.', { correo: 'Escribe un correo como nombre@empresa.com.' });
  const u = vivos(S.usuarios).find(x => igual(x.correo, d.correo));
  if (u?.estado === 'pendiente') enviarOtp(S, u, ahora);
}
function primerIngreso(S, d, ahora) {
  conServidor(S);
  const u = vivos(S.usuarios).find(x => igual(x.correo, d.correo ?? ''));
  const oblig = { correo: 'el correo', otp: 'la clave temporal', contrasena: 'la contraseña', confirmacion: 'la confirmación' };
  if (!u || u.rol === 'administrador') oblig.nombre = 'el nombre';
  exigir(d, oblig);
  if (!u || !u.otp || u.otp !== resumen(d.otp.trim())) throw falla('OTP_INVALIDO', 'La clave temporal no es correcta.', { otp: 'Revisa la clave que llegó a tu correo.' });
  if (ahora > u.otpVence) throw falla('OTP_INVALIDO', 'La clave temporal ya venció.', { otp: 'Pide una clave nueva.' });
  if (d.contrasena !== d.confirmacion) throw falla('CONTRASENAS_NO_COINCIDEN', 'Las contraseñas no coinciden.', { confirmacion: 'Escribe la misma contraseña.' });
  if (!vacio(d.nombre)) u.nombre = d.nombre.trim();
  u.clave = resumen(d.contrasena); u.estado = 'activo'; delete u.otp; delete u.otpVence;
  return u;
}
function iniciarSesion(S, d) {
  exigir(d, { correo: 'el correo', contrasena: 'la contraseña' });
  const u = vivos(S.usuarios).find(x => igual(x.correo, d.correo));
  if (!u || u.estado !== 'activo' || u.clave !== resumen(d.contrasena)) throw falla('CREDENCIALES_INVALIDAS', 'El correo o la contraseña no son correctos.');
  if (!activo(u)) throw falla('SIN_PERMISO', 'Tu cuenta está desactivada. Habla con un administrador.');
  return u;
}
function crearUsuario(S, d, ahora) {
  conServidor(S);
  exigir(d, { nombre: 'el nombre', correo: 'el correo', rol: 'el rol' });
  if (!correoValido(d.correo)) throw falla('ERROR_VALIDACION', 'El correo no es válido.', { correo: 'Escribe un correo como nombre@empresa.com.' });
  if (vivos(S.usuarios).some(u => igual(u.correo, d.correo))) throw falla('REGISTRO_DUPLICADO', 'Ese correo ya está en uso.', { correo: 'Ya existe una cuenta con este correo.' });
  const u = { id: nuevoId(S, 'u'), nombre: d.nombre.trim(), correo: d.correo.trim(), rol: d.rol, suc: d.suc || null, estado: 'pendiente' };
  S.usuarios.push(u);
  return enviarOtp(S, u, ahora);
}

/* ---------- Sucursales, dispositivos y contenido ---------- */

function crearSucursal(S, d) {
  conServidor(S);
  exigir(d, { nombre: 'el nombre', direccion: 'la dirección' });
  if (vacio(d.abre) !== vacio(d.cierra)) throw falla('HORARIO_INVALIDO', 'Completa la apertura y el cierre.', { [vacio(d.abre) ? 'abre' : 'cierra']: 'Falta esta hora.' });
  if (!vacio(d.abre) && d.cierra <= d.abre) throw falla('HORARIO_INVALIDO', 'El horario no es válido.', { cierra: 'El cierre debe ser después de la apertura.' });
  for (const [c, m] of [['nombre', 'ese nombre'], ['direccion', 'esa dirección']])
    if (vivos(S.sucursales).some(s => igual(s[c], d[c]))) throw falla('REGISTRO_DUPLICADO', `Ya existe una sucursal con ${m}.`, { [c]: 'Está repetido.' });
  const s = {
    id: nuevoId(S, 's'), nombre: d.nombre.trim(), direccion: d.direccion.trim(), abre: d.abre || '', cierra: d.cierra || '', zona: (d.zona || '').trim(),
    cfg: configuracionInicial(),
  };
  S.sucursales.push(s);
  return s;
}
function configuracionInicial() {
  return {
    campos: Object.fromEntries(Object.keys(AJUSTES.datosCliente).map(c => [c, { visible: false, requerido: false }])),
    recuperacion: AJUSTES.recuperacionInicial, aviso: AJUSTES.avisoInicial, cats: [], prioridad: [],
  };
}
const repetidoEn = (lista, nombre, suc, yo) => suc && vivos(lista).some(x => x.id !== yo && x.suc === suc && igual(x.nombre, nombre));
function crearKiosko(S, d) {
  conServidor(S);
  exigir(d, { nombre: 'el nombre', ubicacion: 'la ubicación' });
  if (repetidoEn(S.kioskos, d.nombre, d.suc)) throw falla('REGISTRO_DUPLICADO', 'Ya hay un kiosko con ese nombre en la sucursal.', { nombre: 'Está repetido.' });
  S.kioskos.push({ id: nuevoId(S, 'k'), nombre: d.nombre.trim(), ubicacion: d.ubicacion.trim(), suc: d.suc || null, cats: [] });
}
function crearPantalla(S, d) {
  conServidor(S);
  exigir(d, { nombre: 'el nombre', ubicacion: 'la ubicación', tipo: 'el tipo de pantalla' });
  if (repetidoEn(S.pantallas, d.nombre, d.suc)) throw falla('REGISTRO_DUPLICADO', 'Ya hay una pantalla con ese nombre en la sucursal.', { nombre: 'Está repetido.' });
  S.pantallas.push({ id: nuevoId(S, 'p'), nombre: d.nombre.trim(), ubicacion: d.ubicacion.trim(), tipo: d.tipo, suc: d.suc || null, ads: [] });
}
function asignarSucursal(S, coleccion, d) {
  conServidor(S);
  const que = { kioskos: 'un kiosko', pantallas: 'una pantalla', usuarios: 'un usuario' }[coleccion];
  const faltan = {};
  if (vacio(d.id)) faltan.id = `Elige ${que}.`;
  if (vacio(d.suc)) faltan.suc = 'Elige una sucursal.';
  if (Object.keys(faltan).length) throw falla('ERROR_VALIDACION', 'Falta información para asignar.', faltan);
  const x = de(S[coleccion], d.id);
  if (x.suc) throw falla('YA_ASIGNADO', `${x.nombre} ya está en la sucursal ${de(S.sucursales, x.suc).nombre}.`);
  if (coleccion !== 'usuarios' && repetidoEn(S[coleccion], x.nombre, d.suc, x.id)) throw falla('REGISTRO_DUPLICADO', `Ya existe ${x.nombre} en esa sucursal.`);
  x.suc = d.suc;
  if (coleccion === 'kioskos') x.cats = x.cats.filter(c => de(S.sucursales, d.suc).cfg.cats.includes(c));
}
function quitarSucursal(S, coleccion, id) {
  conServidor(S);
  if (coleccion === 'usuarios') cerrarCaja(S, de(S.usuarios, id));
  de(S[coleccion], id).suc = null;
}
function crearCategoria(S, d) {
  conServidor(S);
  exigir(d, { nombre: 'el nombre', letra: 'la letra' });
  const letra = d.letra.trim().toUpperCase();
  if (!/^[A-Z]$/.test(letra)) throw falla('ERROR_VALIDACION', 'La letra no es válida.', { letra: 'Escribe una sola letra, de la A a la Z.' });
  if (vivos(S.categorias).some(c => igual(c.nombre, d.nombre))) throw falla('REGISTRO_DUPLICADO', 'Ya hay una categoría con ese nombre.', { nombre: 'Está repetido.' });
  const ya = vivos(S.categorias).find(c => c.prefijo === letra);
  if (ya) throw falla('REGISTRO_DUPLICADO', `La letra ${letra} ya la usa ${ya.nombre}.`, { letra: 'Está repetida.' });
  const c = { id: nuevoId(S, 'c'), prefijo: letra, nombre: d.nombre.trim(), desc: (d.desc || '').trim(), icono: d.icono || 'documentos', vuln: !!d.vuln };
  S.categorias.push(c);
  return c;
}
// La lista reemplaza a la anterior. Los kioskos de la sucursal dejan de ofrecer lo que se quite.
function elegirCategorias(S, idSuc, ids) {
  conServidor(S);
  const { cfg } = de(S.sucursales, idSuc), normales = ids.filter(i => !de(S.categorias, i).vuln);
  cfg.cats = [...ids];
  cfg.prioridad = [...cfg.prioridad.filter(c => normales.includes(c)), ...normales.filter(c => !cfg.prioridad.includes(c))];
  for (const k of S.kioskos) if (k.suc === idSuc) k.cats = k.cats.filter(c => ids.includes(c));
}
function quitarCategoriaDeKiosko(S, idKiosko, idCat) { conServidor(S); const k = de(S.kioskos, idKiosko); k.cats = k.cats.filter(c => c !== idCat); }
function habilitarCategoria(S, idCat, ids) {
  conServidor(S);
  if (vacio(idCat)) throw falla('ERROR_VALIDACION', 'Falta información para asignar.', { cat: 'Elige una categoría.' });
  if (!ids.length) throw falla('ERROR_VALIDACION', 'Elige al menos un kiosko.');
  const ks = ids.map(i => de(S.kioskos, i)), ya = ks.filter(k => k.cats.includes(idCat));
  if (ya.length) throw falla('YA_ASIGNADO', `La categoría ya está habilitada en ${ya.map(k => k.nombre).join(', ')}. No se cambió nada.`);
  const libres = ks.filter(k => !k.suc);
  if (libres.length) throw falla('SIN_SUCURSAL', `Primero asigna una sucursal a ${libres.map(k => k.nombre).join(', ')}. No se cambió nada.`);
  const sinUso = ks.map(k => de(S.sucursales, k.suc)).find(s => !s.cfg.cats.includes(idCat));
  if (sinUso) throw falla('CATEGORIA_NO_DISPONIBLE', `La sucursal ${sinUso.nombre} no usa esta categoría. Elígela primero en Reglas de atención.`);
  ks.forEach(k => k.cats.push(idCat));
}
function subirPublicidad(S, d) {
  conServidor(S);
  exigir(d, { nombre: 'el nombre', archivo: 'el archivo', duracion: 'la duración' });
  const ext = d.archivo.includes('.') ? d.archivo.split('.').pop().toLowerCase() : '';
  const tipo = Object.keys(AJUSTES.formatos).find(t => AJUSTES.formatos[t].includes(ext));
  if (!tipo) throw falla('FORMATO_NO_PERMITIDO', 'El formato del archivo no está permitido.', { archivo: 'Usa JPG, PNG o MP4.' });
  if (d.peso > AJUSTES.pesoMaximoMB * 1024 * 1024) throw falla('ARCHIVO_DEMASIADO_GRANDE', `El archivo no puede superar los ${AJUSTES.pesoMaximoMB} MB.`, { archivo: 'Elige un archivo más liviano.' });
  if (!/^\d+$/.test(d.duracion.trim()) || +d.duracion < 1) throw falla('ERROR_VALIDACION', 'La duración no es válida.', { duracion: 'Escribe los segundos con números, por ejemplo 15.' });
  const p = { id: nuevoId(S, 'a'), nombre: d.nombre.trim(), tipo, duracion: +d.duracion, archivo: d.archivo };
  S.publicidad.push(p);
  return p;
}
function asignarPublicidad(S, idPantalla, ids) {
  conServidor(S);
  if (vacio(idPantalla)) throw falla('ERROR_VALIDACION', 'Elige una pantalla.', { pantalla: 'Elige una pantalla.' });
  if (de(S.pantallas, idPantalla).tipo === 'turnos') throw falla('TIPO_PANTALLA_INCOMPATIBLE', 'Esta pantalla es de tipo Turnos y no muestra publicidad.', { pantalla: 'Elige una de tipo Publicidad o Mixta.' });
  if (!ids.length) throw falla('ERROR_VALIDACION', 'Elige al menos un contenido.');
  de(S.pantallas, idPantalla).ads = [...ids];
}
function guardarCampos(S, idSuc, campos) {
  conServidor(S);
  for (const [c, r] of Object.entries(campos)) if (r.requerido && !r.visible)
    throw falla('CONFIGURACION_INCONSISTENTE', `${AJUSTES.datosCliente[c]} no puede ser un dato obligatorio si el kiosko no lo muestra.`);
  de(S.sucursales, idSuc).cfg.campos = JSON.parse(JSON.stringify(campos));
}
function guardarRecuperacion(S, idSuc, minutos) {
  conServidor(S);
  if (!/^\d+$/.test(String(minutos).trim()) || +minutos < 1) throw falla('ERROR_VALIDACION', 'El tiempo no es válido.', { minutos: 'Escribe los minutos con números, por ejemplo 10.' });
  de(S.sucursales, idSuc).cfg.recuperacion = +minutos;
}
function guardarAviso(S, idSuc, turnos) {
  conServidor(S);
  if (!/^\d+$/.test(String(turnos).trim()) || +turnos < 1) throw falla('ERROR_VALIDACION', 'La cantidad no es válida.', { turnos: 'Escribe los turnos con números, por ejemplo 3.' });
  de(S.sucursales, idSuc).cfg.aviso = +turnos;
}
function guardarPrioridad(S, idSuc, orden) { conServidor(S); de(S.sucursales, idSuc).cfg.prioridad = [...orden]; }

/* ---------- Editar, desactivar y eliminar ---------- */

const COLECCIONES = { sucursales: 'la sucursal', kioskos: 'el kiosko', categorias: 'la categoría', pantallas: 'la pantalla', publicidad: 'el contenido', usuarios: 'el usuario' };
// Como PATCH: solo cambia lo que se envía.
function editarRegistro(S, col, id, d) {
  conServidor(S);
  const x = de(S[col], id), n = { ...x, ...d }, otros = vivos(S[col]).filter(o => o.id !== id);
  const obligatorios = {
    sucursales: { nombre: 'el nombre', direccion: 'la dirección' }, kioskos: { nombre: 'el nombre', ubicacion: 'la ubicación' }, categorias: { nombre: 'el nombre', prefijo: 'la letra' },
    pantallas: { nombre: 'el nombre', ubicacion: 'la ubicación', tipo: 'el tipo' }, publicidad: { nombre: 'el nombre', duracion: 'la duración' }, usuarios: { ...(x.nombre ? { nombre: 'el nombre' } : {}), correo: 'el correo', rol: 'el rol' },
  }[col];
  exigir(n, obligatorios);
  for (const k of ['nombre', 'direccion', 'ubicacion', 'zona', 'desc', 'correo']) if (typeof n[k] === 'string') n[k] = n[k].trim();
  const unico = (campo, mensaje, grupo = otros) => { if (grupo.some(o => igual(o[campo], n[campo]))) throw falla('REGISTRO_DUPLICADO', mensaje, { [campo]: 'Está repetido.' }); };
  if (col === 'sucursales') {
    if (vacio(n.abre) !== vacio(n.cierra)) throw falla('HORARIO_INVALIDO', 'Completa la apertura y el cierre.', { [vacio(n.abre) ? 'abre' : 'cierra']: 'Falta esta hora.' });
    if (!vacio(n.abre) && n.cierra <= n.abre) throw falla('HORARIO_INVALIDO', 'El horario no es válido.', { cierra: 'El cierre debe ser después de la apertura.' });
    unico('nombre', 'Ya existe una sucursal con ese nombre.'); unico('direccion', 'Ya existe una sucursal con esa dirección.');
  }
  if ((col === 'kioskos' || col === 'pantallas') && n.suc) unico('nombre', `Ya existe ${n.nombre} en esa sucursal.`, otros.filter(o => o.suc === n.suc));
  if (col === 'categorias') {
    n.prefijo = n.prefijo.trim().toUpperCase(); n.vuln = !!n.vuln;
    if (!/^[A-Z]$/.test(n.prefijo)) throw falla('ERROR_VALIDACION', 'La letra no es válida.', { prefijo: 'Escribe una sola letra, de la A a la Z.' });
    unico('nombre', 'Ya hay una categoría con ese nombre.'); unico('prefijo', `La letra ${n.prefijo} ya está en uso.`);
  }
  if (col === 'publicidad') {
    if (!/^\d+$/.test(String(n.duracion).trim()) || +n.duracion < 1) throw falla('ERROR_VALIDACION', 'La duración no es válida.', { duracion: 'Escribe los segundos con números, por ejemplo 15.' });
    n.duracion = +n.duracion;
  }
  if (col === 'usuarios') {
    if (!correoValido(n.correo)) throw falla('ERROR_VALIDACION', 'El correo no es válido.', { correo: 'Escribe un correo como nombre@empresa.com.' });
    unico('correo', 'Ese correo ya está en uso.');
    if (n.rol !== 'cajero' || n.activo === false) cerrarCaja(S, x);
  }
  const cambiaVuln = col === 'categorias' && n.vuln !== x.vuln;
  Object.assign(x, n);
  if (cambiaVuln) for (const s of S.sucursales) if (s.cfg.cats.includes(id)) s.cfg.prioridad = x.vuln ? s.cfg.prioridad.filter(c => c !== id) : [...s.cfg.prioridad, id];
}
function eliminarRegistro(S, col, id) {
  conServidor(S);
  const x = de(S[col], id);
  if (col === 'sucursales') {
    const tiene = [['kioskos', 'kioskos'], ['pantallas', 'pantallas'], ['usuarios', 'usuarios']].filter(([c]) => vivos(S[c]).some(o => o.suc === id)).map(([, n]) => n);
    if (tiene.length) throw falla('CONFLICTO', `No se puede eliminar ${x.nombre} porque todavía tiene ${tiene.join(', ').replace(/, ([^,]*)$/, ' y $1')}. Quítalos primero.`);
  }
  if (col === 'usuarios') cerrarCaja(S, x);
  if (col === 'categorias') {
    for (const s of S.sucursales) { s.cfg.cats = s.cfg.cats.filter(c => c !== id); s.cfg.prioridad = s.cfg.prioridad.filter(c => c !== id); }
    for (const k of S.kioskos) k.cats = k.cats.filter(c => c !== id);
  }
  if (col === 'publicidad') for (const p of S.pantallas) p.ads = p.ads.filter(a => a !== id);
  x.eliminado = true;
}

/* ---------- Colores de la empresa ---------- */

const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const luz = c => { const [r, g, b] = rgb(c).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
const contraste = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
const sobre = c => contraste(c, '#ffffff') >= contraste(c, '#06141c') ? '#ffffff' : '#06141c';
const mezcla = (a, b, p) => '#' + rgb(a).map((v, i) => Math.round(v * (1 - p) + rgb(b)[i] * p).toString(16).padStart(2, '0')).join('');
// Acerca el color a negro o blanco hasta que se lea bien como texto sobre ese fondo.
function legible(c, fondo) { const hacia = luz(fondo) > .5 ? '#000000' : '#ffffff'; let p = 0; while (contraste(mezcla(c, hacia, p), fondo) < 5.5 && p < 1) p += .05; return mezcla(c, hacia, Math.min(p, 1)); }
function guardarMarca(S, d) {
  conServidor(S);
  const malos = {};
  for (const k of ['principal', 'fondo']) if (!/^#[0-9a-f]{6}$/i.test(d[k] ?? '')) malos[k] = 'Elige un color.';
  if (Object.keys(malos).length) throw falla('ERROR_VALIDACION', 'Falta elegir un color.', malos);
  if (contraste(d.principal, d.fondo) < 1.5) throw falla('ERROR_VALIDACION', 'Los dos colores se parecen demasiado y no se distinguirían en la sala.', { fondo: 'Elige uno más claro o más oscuro.' });
  S.marca = { principal: d.principal.toLowerCase(), fondo: d.fondo.toLowerCase() };
}

/* ---------- Reportes ---------- */

function generarReporte(S, d) {
  exigir(d, { suc: 'la sucursal', desde: 'la fecha de inicio', hasta: 'la fecha de fin' });
  if (d.hasta < d.desde) throw falla('RANGO_FECHAS_INVALIDO', 'Las fechas están al revés.', { hasta: 'La fecha de fin debe ser igual o posterior al inicio.' });
  if (d.formato !== 'pdf') throw falla('FORMATO_NO_PERMITIDO', 'El reporte solo se puede descargar en PDF.', { formato: 'Elige PDF.' });
  if (S.sim.reportesCaidos) throw falla('SERVICIO_NO_DISPONIBLE', 'El servicio de reportes no responde. Intenta más tarde.');
  const ts = S.turnos.filter(t => t.suc === d.suc && dia(t.creado) >= d.desde && dia(t.creado) <= d.hasta && (!d.cat || t.cat === d.cat));
  const fila = (nombre, l) => {
    const at = l.filter(t => t.estado === 'atendido'), n = e => l.filter(t => t.estado === e).length;
    const med = f => at.length ? at.reduce((s, t) => s + f(t), 0) / at.length / MIN : null;
    return { nombre, emitidos: l.length, atendidos: at.length, perdidos: n('perdido'), cancelados: n('cancelado'), abiertos: n('en_espera') + n('llamado'), espera: med(t => t.llamado - t.creado), atencion: med(t => t.cerrado - t.llamado) };
  };
  const cajas = [...new Set(ts.map(t => t.caja).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
  const sinCaja = ts.filter(t => !t.caja);
  return {
    sucursal: de(S.sucursales, d.suc).nombre, desde: d.desde, hasta: d.hasta, categoria: d.cat ? de(S.categorias, d.cat).nombre : 'Todas',
    filas: S.categorias.filter(c => !d.cat || c.id === d.cat).map(c => fila(c.nombre, ts.filter(t => t.cat === c.id))).filter(f => d.cat || f.emitidos || de(S.sucursales, d.suc).cfg.cats.some(i => de(S.categorias, i).nombre === f.nombre)),
    cajas: [...cajas.map(c => fila(c, ts.filter(t => t.caja === c))), ...(sinCaja.length ? [fila('Sin llamar', sinCaja)] : [])], total: fila('Total', ts),
  };
}
const minutos = m => m == null ? '-' : `${m.toFixed(1).replace('.', ',')} min`;
const fechaCorta = f => f.split('-').reverse().join('/');

// PDF mínimo de una página, sin librerías.
function reportePdf(r, ahora, marca = AJUSTES.marca) {
  const pdfColor = c => rgb(c).map(v => (v / 255).toFixed(3)).join(' '), claro = pdfColor(sobre(marca.fondo));
  const esc = s => String(s).replace(/[^\x00-\xff]/g, '?').replace(/[\\()]/g, '\\$&');
  const tx = (x, y, s, tam = 10, f = 'F1', color = '0 0 0') => `BT ${color} rg /${f} ${tam} Tf ${x} ${y} Td (${esc(s)}) Tj ET\n`;
  let c = `${pdfColor(marca.fondo)} rg 0 752 595 90 re f\n${pdfColor(marca.principal)} rg 0 746 595 6 re f\n`;
  c += tx(40, 800, 'Reporte de atención', 20, 'F2', claro) + tx(40, 776, 'Turnero SACODE (datos de ejemplo)', 10, 'F1', claro);
  c += tx(40, 716, `Sucursal: ${r.sucursal}`, 12, 'F2') + tx(40, 698, `Fechas: ${fechaCorta(r.desde)} al ${fechaCorta(r.hasta)}`) + tx(40, 683, `Categoría: ${r.categoria}`);
  const xs = [40, 160, 215, 275, 330, 395, 448, 505];
  // Las filas se juntan si hay muchas, para que todo entre en una página.
  const paso = Math.min(22, 500 / (r.filas.length + r.cajas.length + 6));
  let y = 645;
  const cuadro = (titulo, filas) => {
    [titulo, 'Turnos', 'Atendidos', 'Perdidos', 'Cancelados', 'En curso', 'Espera', 'Atención'].forEach((h, i) => { c += tx(xs[i], y, h, 9, 'F2'); });
    c += `0 0 0 RG 1 w 40 ${y - 6} m 555 ${y - 6} l S\n`;
    y -= paso + 3;
    for (const f of [...filas, r.total]) {
      const b = f === r.total ? 'F2' : 'F1';
      if (f === r.total) c += `0.6 0.6 0.6 RG 40 ${y + paso * .62} m 555 ${y + paso * .62} l S\n`;
      [f.nombre.slice(0, 26), f.emitidos, f.atendidos, f.perdidos, f.cancelados, f.abiertos, minutos(f.espera), minutos(f.atencion)].forEach((v, i) => { c += tx(xs[i], y, v, 10, b); });
      y -= paso;
    }
  };
  cuadro('Categoría', r.filas); y -= paso; cuadro('Caja', r.cajas);
  c += tx(40, y - 14, 'Espera y atención son promedios de los turnos atendidos. «Sin llamar» son turnos en espera o cancelados.', 9, 'F1', '0.35 0.35 0.35');
  c += tx(40, 40, `Generado el ${fechaCorta(dia(ahora))} a las ${hora(ahora)}`, 9, 'F1', '0.35 0.35 0.35');
  const obj = [
    '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 6 0 R /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Length ${c.length} >>\nstream\n${c}endstream`,
  ];
  let s = '%PDF-1.4\n'; const pos = [];
  obj.forEach((o, i) => { pos.push(s.length); s += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const ini = s.length;
  s += `xref\n0 7\n0000000000 65535 f \n${pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${ini}\n%%EOF`;
  return Uint8Array.from(s, ch => ch.charCodeAt(0));
}

/* ---------- Datos de ejemplo ---------- */

function datosDeEjemplo(ahora) {
  let semilla = 7; const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
  const S = {
    v: 2, ids: 100, orden: 0, numeros: {}, llamadas: [], correos: [], turnos: [], sim: { kioskoSinRed: false, sinServidor: false, reportesCaidos: false },
    categorias: [
      { id: 'c1', prefijo: 'P', nombre: 'Pagos', desc: 'Pagar facturas y servicios', icono: 'pagos', vuln: false },
      { id: 'c2', prefijo: 'C', nombre: 'Consultas', desc: 'Dudas e información', icono: 'consultas', vuln: false },
      { id: 'c3', prefijo: 'R', nombre: 'Reclamos', desc: 'Reportar un problema', icono: 'reclamos', vuln: false },
      { id: 'c4', prefijo: 'V', nombre: 'Atención prioritaria', desc: 'Adultos mayores, embarazo o discapacidad', icono: 'prioridad', vuln: true },
    ],
    publicidad: [
      { id: 'a1', nombre: 'Paga desde tu celular', tipo: 'imagen', duracion: 8, archivo: 'paga-celular.png' },
      { id: 'a2', nombre: 'Actualiza tus datos', tipo: 'imagen', duracion: 6, archivo: 'actualiza-datos.png' },
      { id: 'a3', nombre: 'Conoce nuestras sucursales', tipo: 'video', duracion: 10, archivo: 'sucursales.mp4' },
    ],
  };
  S.sucursales = [
    { id: 's1', nombre: 'Centro', direccion: 'Av. Principal 100', abre: '08:00', cierra: '17:00', zona: 'Centro' },
    { id: 's2', nombre: 'Norte', direccion: 'Calle Norte 250', abre: '09:00', cierra: '18:00', zona: 'Norte' },
    { id: 's3', nombre: 'Sur', direccion: 'Av. del Sur 80', abre: '08:00', cierra: '17:00', zona: 'Sur' },
  ].map(s => ({ ...s, cfg: configuracionInicial() }));
  elegirCategorias(Object.assign(S, { kioskos: [] }), 's1', ['c1', 'c2', 'c3', 'c4']);
  elegirCategorias(S, 's2', ['c1', 'c2', 'c4']);
  elegirCategorias(S, 's3', ['c1', 'c2', 'c3', 'c4']);
  S.sucursales[0].cfg.campos = { cedula: { visible: true, requerido: true }, nombre: { visible: true, requerido: false }, telefono: { visible: false, requerido: false } };
  S.kioskos = [
    { id: 'k1', nombre: 'K1', ubicacion: 'Entrada principal', suc: 's1', cats: ['c1', 'c2', 'c3', 'c4'] },
    { id: 'k2', nombre: 'K2', ubicacion: 'Segundo piso', suc: 's1', cats: ['c1', 'c2'] },
    { id: 'k3', nombre: 'K1', ubicacion: 'Entrada', suc: 's2', cats: ['c1', 'c2', 'c4'] },
    { id: 'k4', nombre: 'K1', ubicacion: 'Entrada', suc: 's3', cats: ['c1', 'c2', 'c3', 'c4'] },
    { id: 'k5', nombre: 'K5', ubicacion: 'Bodega', suc: null, cats: [] },
  ];
  S.pantallas = [
    { id: 'p1', nombre: 'Pantalla 1', ubicacion: 'Sala de espera', tipo: 'mixta', suc: 's1', ads: ['a1', 'a2', 'a3'] },
    { id: 'p2', nombre: 'Pantalla 1', ubicacion: 'Sala de espera', tipo: 'turnos', suc: 's2', ads: [] },
    { id: 'p3', nombre: 'Pantalla 1', ubicacion: 'Sala de espera', tipo: 'mixta', suc: 's3', ads: ['a2'] },
    { id: 'p4', nombre: 'Pantalla 4', ubicacion: 'Bodega', tipo: 'mixta', suc: null, ads: [] },
  ];
  const clave = resumen('demo1234');
  S.usuarios = [
    { id: 'u1', nombre: 'Andrea Vega', correo: 'admin@turnero.example', rol: 'administrador', suc: null },
    { id: 'u2', nombre: 'Marcos Paredes', correo: 'gerente@turnero.example', rol: 'gerente', suc: 's1' },
    { id: 'u3', nombre: 'Lucía Mora', correo: 'tecnico@turnero.example', rol: 'tecnico', suc: 's1' },
    { id: 'u4', nombre: 'Diego Salas', correo: 'caja@turnero.example', rol: 'cajero', suc: 's1' },
    { id: 'u5', nombre: 'Rosa Intriago', correo: 'caja.norte@turnero.example', rol: 'cajero', suc: 's2' },
    { id: 'u6', nombre: 'Karla Ponce', correo: 'caja1@turnero.example', rol: 'cajero', suc: 's1' },
    { id: 'u7', nombre: 'Iván Reyes', correo: 'caja3@turnero.example', rol: 'cajero', suc: 's1' },
  ].map(u => ({ ...u, estado: 'activo', clave }));

  S.marca = { ...AJUSTES.marca };
  S.cajas = [['s1', 'Caja 1', 'u6'], ['s1', 'Caja 2', 'u4'], ['s1', 'Caja 3', 'u7'], ['s2', 'Caja 1', 'u5']].map(([suc, caja, usuario]) => ({ suc, caja, usuario }));

  const media = { c1: 4, c2: 6, c3: 9, c4: 7 };
  const poner = (suc, cat, creado, extra = {}) => {
    const c = de(S.categorias, cat), k = `${suc}|${c.prefijo}|${dia(creado)}`;
    S.numeros[k] = (S.numeros[k] || 0) + 1;
    const t = { id: nuevoId(S, 't'), numero: `${c.prefijo}-${String(S.numeros[k]).padStart(3, '0')}`, codigo: codigoQr(), suc, cat, vuln: c.vuln, datos: {}, creado, orden: ++S.orden, estado: 'en_espera', ...extra };
    S.turnos.push(t); return t;
  };
  const elegir = () => { const x = azar(); return x < .42 ? 'c1' : x < .72 ? 'c2' : x < .88 ? 'c3' : 'c4'; };
  const pasado = (suc, creado) => {
    const cat = elegir(), x = azar(), espera = (3 + azar() * 12) * MIN;
    const estado = x < .85 ? 'atendido' : x < .93 ? 'perdido' : 'cancelado';
    const llamado = creado + espera, dura = media[cat] * (.6 + azar() * .8) * MIN;
    poner(suc, cat, creado, estado === 'cancelado' ? { estado, cerrado: creado + espera / 2 }
      : { estado, llamado, cerrado: llamado + (estado === 'atendido' ? dura : 2 * MIN), caja: AJUSTES.cajas[Math.floor(azar() * 3)] });
  };
  for (let d = 9; d >= 1; d--) for (const [suc, n, h] of [['s1', 14, 8], ['s2', 9, 9]]) for (let i = 0; i < n; i++) {
    const b = new Date(ahora); b.setDate(b.getDate() - d); b.setHours(h, 5 + i * 30 + Math.floor(azar() * 15), 0, 0);
    pasado(suc, b.getTime());
  }
  const hace = m => ahora - m * MIN;
  for (let i = 0; i < 9; i++) pasado('s1', hace(135 - i * 9));
  for (let i = 0; i < 4; i++) pasado('s2', hace(70 - i * 9));
  poner('s1', 'c2', hace(50), { estado: 'perdido', caja: 'Caja 1', llamado: hace(27), cerrado: hace(25) });
  poner('s1', 'c1', hace(24), { estado: 'perdido', caja: 'Caja 3', llamado: hace(6), cerrado: hace(4) });
  poner('s1', 'c1', hace(19), { estado: 'llamado', caja: 'Caja 1', llamado: hace(3) });
  poner('s1', 'c2', hace(17), { estado: 'llamado', caja: 'Caja 3', llamado: hace(1) });
  for (const [cat, m] of [['c1', 14], ['c2', 12], ['c1', 9], ['c4', 7], ['c3', 5], ['c1', 3]]) poner('s1', cat, hace(m));
  for (const [cat, m] of [['c2', 8], ['c1', 4]]) poner('s2', cat, hace(m));
  S.turnos.filter(t => t.llamado).sort((a, b) => a.llamado - b.llamado).forEach(t => { t.ordenLlamado = ++S.orden; });
  // La numeración de llegada debe quedar después de las llamadas ya hechas.
  S.turnos.filter(t => t.estado === 'en_espera').sort((a, b) => a.creado - b.creado).forEach(t => { t.orden = ++S.orden; });
  return S;
}
// Lo guardado con la primera versión del prototipo se convierte, para no perderlo.
function actualizarDatos(S) {
  S.marca ??= { ...AJUSTES.marca };
  S.cajas ??= S.usuarios.filter(u => u.id === 'u4' && u.suc).map(u => ({ suc: u.suc, caja: 'Caja 2', usuario: u.id }));
  if (S.v !== 1) return S;
  const tipos = { 'Turnos y publicidad': 'mixta', 'Solo turnos': 'turnos', 'Solo publicidad': 'publicidad' };
  for (const s of S.sucursales) { s.cfg.aviso = AJUSTES.avisoInicial; s.cfg.cats = S.categorias.map(c => c.id); }
  for (const p of S.pantallas) p.tipo = tipos[p.tipo] ?? 'mixta';
  for (const t of S.turnos) delete t.fijo;
  S.v = 2;
  return S;
}
if (typeof module !== 'undefined') module.exports = { vivos, editarRegistro, eliminarRegistro, guardarMarca, contraste, sobre, legible, abrirCaja, cerrarCaja, cajasAbiertas, actualizarDatos, reenviarOtp, quitarSucursal, crearCategoria, elegirCategorias, quitarCategoriaDeKiosko, guardarAviso, filaDeCategoria, AJUSTES, MIN, datosDeEjemplo, ordenarFila, emitirTurno, llamarSiguiente, cerrarTurno, cancelarTurno, recuperarTurno, reinsertarTurno, seguimiento, estimar, esperaPorCategoria, crearSucursal, crearKiosko, crearPantalla, asignarSucursal, crearUsuario, crearAdministrador, primerIngreso, iniciarSesion, habilitarCategoria, subirPublicidad, asignarPublicidad, guardarCampos, guardarRecuperacion, guardarPrioridad, generarReporte, reportePdf, hora, dia };
