import { Wallet, getBytes } from 'ethers'
import { Cadena, direccionDe } from '../cadena.js'
import { num, hora } from '../util.js'

const lab = direccionDe('laboratorio frío'), camion = direccionDe('transportista'), hosp = direccionDe('hospital')
const ESTADOS = ['Sin lote', 'Creado', 'En tránsito', 'En cuarentena', 'Entregado']
const ahora = () => Math.floor(Date.now() / 1000)

const montar = async () => ({ cadena: await Cadena.crear(), sonda: Wallet.createRandom(), temp: 5, vista: { estado: 0, lecturas: [] } })
const desplegar = async (c) => { c.k = await c.cadena.desplegar('CadenaFrio', lab); return c.cadena.bloques.at(-1) }
const crear = (c) => c.cadena.enviar(lab, c.k, 'crearLote', [1, camion, hosp, c.sonda.address])
const recoger = (c) => c.cadena.enviar(camion, c.k, 'recoger', [1])
const recibir = (c) => c.cadena.enviar(hosp, c.k, 'recibir', [1])
async function firmar(c, decimas, quien = c.sonda) {
  const n = (await c.cadena.leer(c.k, 'lecturasDe', [1])).length
  const t = ahora()
  const m = await c.cadena.leer(c.k, 'mensajeLectura', [1, n, decimas, t])
  return [1, decimas, t, await quien.signMessage(getBytes(m))]
}
const registrar = (c, args) => c.cadena.enviar(camion, c.k, 'registrarLectura', args)
async function enTransito() { const c = await montar(); await desplegar(c); await crear(c); await recoger(c); return c }

const Y = (t) => 150 - ((t + 5) / 25) * 140 // escala de −5 a 20 °C

export default {
  id: 'frio', contrato: 'CadenaFrio', nombre: 'Cadena de frío', menu: 'Cadena de frío',
  lema: 'Vacunas que solo se entregan si nunca salieron de 2 a 8 °C',
  problema: 'Una vacuna que se calienta puede perder su efecto y verse igual por fuera. Si cada empresa guarda su propio registro, cualquiera podría corregirlo después. Aquí la regla y las lecturas quedan en un registro común, y el lote que se sale del rango queda bloqueado.',
  analogia: 'Piensa en un sello de seguridad en la caja: si la temperatura se sale, el sello se rompe y nadie puede volver a pegarlo.',
  actores: [
    { nombre: 'Laboratorio', dir: lab, rol: 'Crea el lote y nombra a los demás.' },
    { nombre: 'Transportista', dir: camion, rol: 'Recoge el lote y envía las lecturas.' },
    { nombre: 'Hospital', dir: hosp, rol: 'Recibe el lote, si la regla lo permite.' },
  ],
  regla: 'Temperatura entre <strong>2,0 y 8,0 °C</strong>. Fuera de ahí, el lote entra en cuarentena y no sale.',
  dentro: 'Estado del lote y lecturas firmadas.', fueraTexto: 'Historial detallado, reportes y alertas.',
  limite: 'El contrato no sustituye la vigilancia sanitaria ni prueba que la sonda estaba bien ubicada. La firma demuestra qué sonda habló, no que midiera el sitio correcto. Tampoco puede obligar a nadie a enviar una lectura que decidió callar.',
  montar,
  async refrescar(c) {
    if (!c.k) return
    c.vista = { estado: Number((await c.cadena.leer(c.k, 'lotes', [1])).estado), lecturas: (await c.cadena.leer(c.k, 'lecturasDe', [1])).map((l) => ({ t: Number(l.decimas) / 10, m: l.momento })) }
  },
  pasos: [
    {
      titulo: 'Publicar el contrato', quien: 'Laboratorio', fn: 'constructor', boton: 'Publicar contrato',
      explica: 'El laboratorio sube el programa a la cadena. Desde ese momento las reglas son públicas y nadie puede editarlas, ni siquiera quien lo subió. El contrato anota quién es el laboratorio.',
      termino: ['Contrato inteligente', 'un programa guardado en la cadena que aplica sus reglas solo, igual para todos.'],
      ejecutar: desplegar,
    },
    {
      titulo: 'Crear el lote', quien: 'Laboratorio', fn: 'crearLote', boton: 'Crear lote 1',
      explica: 'El laboratorio registra el lote 1 y dice quién lo lleva, quién lo recibe y qué sonda lo mide. El contrato revisa que quien llama sea el laboratorio.',
      termino: ['Dirección', 'el número que identifica a cada actor, como una cuenta bancaria. Empieza por 0x.'],
      ejecutar: crear,
    },
    {
      titulo: 'Recoger el lote', quien: 'Transportista', fn: 'recoger', boton: 'Recoger lote',
      explica: 'El transportista firma que ya tiene la caja. El estado pasa a «En tránsito» y desde aquí se aceptan lecturas.',
      termino: ['Transacción', 'una orden enviada al contrato. Queda escrita en un bloque, con quién la envió.'],
      ejecutar: recoger,
    },
    {
      titulo: 'Firmar y registrar lecturas', quien: 'Sonda y transportista', fn: 'registrarLectura', boton: 'Firmar y registrar', repetible: true,
      explica: 'Mueve la temperatura. La sonda firma el dato y el transportista lo envía. El contrato comprueba la firma y después aplica la regla. Registra varias, y prueba también una por fuera de 2 a 8 °C.',
      termino: ['Firma digital', 'un sello matemático que solo puede poner quien tiene la clave. Si alguien cambia un número, el sello deja de coincidir.'],
      controles: (c) => `<label class="campo" for="temp">Temperatura que mide la sonda <output id="temp-sal">${num(c.temp)} °C</output></label>
        <input type="range" id="temp" name="temp" min="-5" max="20" step="0.1" value="${c.temp}" data-vivo="temp">
        <div class="atajos"><button type="button" class="suave" data-temp="5">5,0 normal</button><button type="button" class="suave" data-temp="8">8,0 al borde</button><button type="button" class="suave" data-temp="8.1">8,1 se pasa</button></div>`,
      async ejecutar(c, f) {
        c.temp = Number(f.get('temp'))
        return registrar(c, await firmar(c, Math.round(c.temp * 10)))
      },
      nota: (b) => b.eventos.some((e) => e.nombre === 'LoteEnCuarentena')
        ? 'La lectura es auténtica, pero está fuera de rango: el lote quedó en cuarentena para siempre. Sigue al último paso para ver qué pasa en el hospital.'
        : 'Firma correcta y temperatura en rango: la lectura quedó guardada.',
    },
    {
      titulo: 'Recibir en el hospital', quien: 'Hospital', fn: 'recibir', boton: 'Recibir lote',
      explica: 'El hospital intenta recibir. El contrato no le pregunta a nadie: mira el estado y las lecturas. Si hubo cuarentena, la transacción se cancela completa.',
      termino: ['Revertir', 'cancelar una transacción que rompe una regla. Nada cambia, como si no hubiera pasado.'],
      ejecutar: recibir,
      nota: () => 'Todas las lecturas cumplieron. El hospital recibió el lote.',
      notaError: (b) => b.error.includes('cuarentena') ? 'El contrato hizo su trabajo: protegió a los pacientes de un lote dañado. Reinicia para hacer un viaje en buen estado.' : '',
    },
  ],
  escena(c) {
    const { estado, lecturas } = c.vista
    const ult = lecturas.slice(-10)
    const X = (i) => 34 + (ult.length < 2 ? 0 : (i * 250) / (ult.length - 1))
    const pts = ult.map((l, i) => `${X(i)},${Y(l.t)}`).join(' ')
    return `<div class="frio-panel">
      <figure class="termo" aria-label="Termómetro en ${num(c.temp)} grados">
        <svg viewBox="0 0 90 190" role="img" aria-hidden="true">
          <rect x="30" y="${Y(8)}" width="54" height="${Y(2) - Y(8)}" class="banda"/>
          ${[-5, 0, 2, 8, 15, 20].map((t) => `<line x1="48" x2="56" y1="${Y(t)}" y2="${Y(t)}" class="raya"/><text x="60" y="${Y(t) + 4}">${t < 0 ? '−' + -t : t}</text>`).join('')}
          <rect x="22" y="4" width="18" height="158" rx="9" class="vidrio"/><circle cx="31" cy="168" r="17" class="vidrio"/>
          <rect id="mercurio" x="26" width="10" rx="5" y="${Y(c.temp)}" height="${166 - Y(c.temp)}" class="${c.temp < 2 || c.temp > 8 ? 'mal' : ''}"/><circle id="bulbo" cx="31" cy="168" r="12" class="${c.temp < 2 || c.temp > 8 ? 'mal' : ''}"/>
        </svg><figcaption>Sonda: <span id="temp-fig">${num(c.temp)} °C</span></figcaption>
      </figure>
      <div class="frio-datos"><p class="placa estado-${estado}">${ESTADOS[estado]}</p>
        <svg viewBox="0 0 300 170" class="grafica" role="img" aria-label="${lecturas.length} lecturas registradas">
          <rect x="26" y="${Y(8)}" width="266" height="${Y(2) - Y(8)}" class="banda"/>
          ${[2, 8].map((t) => `<line x1="26" x2="292" y1="${Y(t)}" y2="${Y(t)}" class="raya"/><text x="4" y="${Y(t) + 4}">${t} °C</text>`).join('')}
          <polyline points="${pts}" class="linea"/>
          ${ult.map((l, i) => `<circle cx="${X(i)}" cy="${Y(l.t)}" r="5" class="punto ${l.t < 2 || l.t > 8 ? 'mal' : ''}"><title>${num(l.t)} °C</title></circle>`).join('')}
          ${ult.length ? '' : '<text x="90" y="40">Aún no hay lecturas</text>'}
        </svg><p class="pie">${lecturas.length} lecturas guardadas en la cadena${lecturas.length > 10 ? '; se ven las últimas 10' : ''}. La franja marca 2 a 8 °C.</p></div></div>`
  },
  fuera(c) {
    const l = c.vista.lecturas
    if (!l.length) return '<p class="vacio">Cuando registres lecturas, aquí verás el historial y las alertas que guardaría el sistema del hospital.</p>'
    const mal = l.filter((x) => x.t < 2 || x.t > 8)
    return `${mal.length ? `<p class="alerta">Alerta enviada: lectura de ${num(mal[0].t)} °C fuera de rango.</p>` : '<p class="bien">Sin alertas.</p>'}
      <div class="tabla"><table><thead><tr><th>Hora</th><th>Temperatura</th><th>Distancia al borde</th></tr></thead><tbody>${l.map((x) => `<tr><td>${hora(x.m)}</td><td>${num(x.t)} °C</td><td>${num(Math.min(x.t - 2, 8 - x.t))} °C</td></tr>`).join('')}</tbody></table></div>`
  },
  vivo(c, nombre, valor, raiz) {
    c.temp = Number(valor)
    const mal = c.temp < 2 || c.temp > 8
    const $ = (s) => raiz.querySelector(s)
    $('#temp-sal').textContent = $('#temp-fig').textContent = `${num(c.temp)} °C`
    $('#mercurio').setAttribute('y', Y(c.temp)); $('#mercurio').setAttribute('height', 166 - Y(c.temp))
    for (const s of ['#mercurio', '#bulbo']) $(s).classList.toggle('mal', mal)
  },
  simulaciones: (() => {
    const leer = (valor) => ({ actor: 'Sonda', hace: 'registrarLectura', texto: (c) => `La sonda firma ${num(c.temp)} °C.`, antes: (c) => { c.temp = typeof valor === 'function' ? valor() : valor },
      si: (c) => c.vista.estado === 2, correr: async (c) => registrar(c, await firmar(c, Math.round(c.temp * 10))) })
    const inicio = [
      { actor: 'Laboratorio', hace: 'publicar', texto: 'El laboratorio publica el contrato.', correr: desplegar },
      { actor: 'Laboratorio', hace: 'crearLote', texto: 'El laboratorio crea el lote 1.', correr: crear },
      { actor: 'Transportista', hace: 'recoger', texto: 'El transportista recoge la caja.', correr: recoger },
    ]
    const fin = { actor: 'Hospital', hace: 'recibir', texto: 'El hospital intenta recibir el lote.', correr: recibir }
    return [
      { titulo: 'Viaje normal', dice: 'Todas las lecturas quedan entre 2 y 8 °C.', guion: () => [...inicio, ...[4.8, 5.1, 5.6, 5.2, 4.9].map(leer), fin] },
      { titulo: 'Falla del refrigerador', dice: 'El equipo se daña y la caja se calienta poco a poco.', guion: () => [...inicio, ...[5, 5.9, 6.8, 7.7, 8.6, 9.5].map(leer), fin] },
      { titulo: 'Transportista tramposo', dice: 'La caja está a 12 °C y el transportista cambia el dato por 5 °C.', guion: () => [...inicio, leer(5),
        { actor: 'Transportista', hace: 'registrarLectura', texto: 'La sonda firmó 12 °C, pero el transportista envía 5 °C.', antes: (c) => { c.temp = 12 }, correr: async (c) => { const a = await firmar(c, 120); return registrar(c, [1, 50, a[2], a[3]]) } },
        leer(12), fin] },
      { titulo: 'A tu medida', dice: 'Elige cómo es el viaje. Cada lectura varía al azar.',
        ajustes: [{ k: 'n', nombre: 'Lecturas', min: 1, max: 12, paso: 1, v: 6, u: '' }, { k: 'media', nombre: 'Temperatura media', min: -2, max: 12, paso: 0.5, v: 5, u: '°C' }, { k: 'var', nombre: 'Variación', min: 0, max: 5, paso: 0.5, v: 2, u: '°C' }],
        guion: (a) => [...inicio, ...Array.from({ length: a.n }, () => leer(() => Math.round((a.media + (Math.random() * 2 - 1) * a.var) * 10) / 10)), fin] },
    ]
  })(),
  experimentos: [
    { titulo: 'Maquillar la temperatura', pregunta: 'La sonda firmó 12,0 °C. El transportista envía 5,0 °C con esa misma firma.',
      async correr() { const c = await enTransito(); const a = await firmar(c, 120); return registrar(c, [1, 50, a[2], a[3]]) },
      porque: 'La firma cubre el número. Al cambiarlo, la firma ya no corresponde a la sonda.' },
    { titulo: 'Usar otra sonda', pregunta: 'Alguien firma una lectura perfecta con un aparato que no es el registrado.',
      async correr() { const c = await enTransito(); return registrar(c, await firmar(c, 50, Wallet.createRandom())) },
      porque: 'El contrato recupera quién firmó y lo compara con la sonda del lote.' },
    { titulo: 'Repetir una lectura buena', pregunta: 'El transportista reenvía la lectura de 5,0 °C que ya se guardó.',
      async correr() { const c = await enTransito(); const a = await firmar(c, 50); await registrar(c, a); return registrar(c, a) },
      porque: 'Cada firma incluye el número de lectura. La número 0 no sirve como número 1.' },
    { titulo: 'Sacar de cuarentena', pregunta: 'Tras una lectura de 9,0 °C, el hospital intenta recibir el lote.',
      async correr() { const c = await enTransito(); await registrar(c, await firmar(c, 90)); return recibir(c) },
      porque: 'Ninguna función del contrato saca un lote de cuarentena.' },
  ],
}
export { firmar, lab, camion, hosp }
