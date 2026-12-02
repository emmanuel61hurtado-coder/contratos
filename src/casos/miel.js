import { keccak256, toUtf8Bytes } from 'ethers'
import { Cadena, direccionDe } from '../cadena.js'
import { num, esc, corto } from '../util.js'

const coop = direccionDe('cooperativa'), lab = direccionDe('laboratorio miel'), comp = direccionDe('comprador')
const admin = direccionDe('administrador miel')
const ESTADOS = ['Sin lote', 'Espera dictamen', 'Aprobado', 'Rechazado', 'Entregado']
const MEDIDAS = {
  humedad: { nombre: 'Humedad', unidad: '%', min: 14, max: 26, limite: 20, d: 1, paso: 0.1, dice: 'Con demasiada agua, la miel puede fermentar.' },
  hmf: { nombre: 'HMF', unidad: 'mg/kg', min: 0, max: 80, limite: 40, d: 0, paso: 1, dice: 'Sustancia que sube con el calor y el tiempo.' },
  delta: { nombre: 'Delta de carbono', unidad: '‰', min: -28, max: -18, limite: -24.5, d: 1, paso: 0.1, dice: 'Un valor más alto puede indicar azúcar de caña o maíz.' },
}
const informeDe = (m) => JSON.stringify({
  informe: 'Ejemplo de aula', lote: 1, muestra: 'Tambor 3, 250 g',
  resultados: { humedad_porcentaje: m.humedad, hmf_mg_kg: m.hmf, delta_carbono_por_mil: m.delta },
  observaciones: 'Color ámbar claro. Sin restos visibles.',
}, null, 2)
const cent = (n) => Math.round(n * 100)
const huella = (t) => keccak256(toUtf8Bytes(t))
const cumple = (k, v) => v <= MEDIDAS[k].limite

const montar = async () => ({ cadena: await Cadena.crear(), m: { humedad: 18.2, hmf: 12, delta: -25.6 }, vista: { estado: 0 } })
const desplegar = async (c) => { c.k = await c.cadena.desplegar('Miel', admin, [lab]); return c.cadena.bloques.at(-1) }
const registrar = (c) => c.cadena.enviar(coop, c.k, 'registrarLote', [1, comp])
async function dictaminar(c, m, de = lab) {
  const informe = informeDe(m)
  const b = await c.cadena.enviar(de, c.k, 'emitirDictamen', [1, cent(m.humedad), cent(m.hmf), cent(m.delta), huella(informe)])
  if (b.ok) { c.informe = informe; c.medido = { ...m } }
  return b
}
const aceptar = (c) => c.cadena.enviar(comp, c.k, 'aceptarLote', [1])
async function registrado() { const c = await montar(); await desplegar(c); await registrar(c); return c }
const BUENA = { humedad: 18.2, hmf: 12, delta: -25.6 }

const nombreDe = (d) => ({ [coop]: 'Cooperativa', [comp]: 'Comprador' })[d?.toLowerCase()] ?? 'Nadie'
const medidor = (k, v, medido) => {
  const x = MEDIDAS[k], pos = (n) => ((n - x.min) / (x.max - x.min)) * 100
  return `<div class="medidor" data-medidor="${k}"><div class="med-cab"><span>${x.nombre}</span><strong class="${cumple(k, v) ? 'si' : 'no'}" data-valor>${num(v, x.d)} ${x.unidad}</strong></div>
    <div class="barra"><span class="permitido" style="width:${pos(x.limite)}%"></span><span class="aguja" style="left:${pos(v)}%"></span></div>
    <div class="med-pie"><span>${num(x.min, 0)}</span><span class="tope" style="left:${pos(x.limite)}%">máx. ${num(x.limite, k === 'delta' ? 1 : 0)}</span><span>${num(x.max, 0)}</span></div></div>`
}

export default {
  id: 'miel', contrato: 'Miel', nombre: 'Certificado de miel', menu: 'Miel',
  lema: 'Un certificado que solo existe si el análisis cumple las tres medidas',
  problema: 'La miel se puede estirar con jarabe y a simple vista se ve igual. El comprador necesita saber que el análisis existe, que lo hizo el laboratorio acordado y que nadie cambió el informe después.',
  analogia: 'Piensa en un examen con tres preguntas obligatorias: hay que pasar las tres. El laboratorio escribe las respuestas, pero la nota la pone el contrato.',
  actores: [
    { nombre: 'Cooperativa', dir: coop, rol: 'Registra su lote de miel.' },
    { nombre: 'Laboratorio', dir: lab, rol: 'Mide y emite el dictamen.' },
    { nombre: 'Comprador', dir: comp, rol: 'Acepta el lote certificado.' },
  ],
  regla: 'Humedad hasta <strong>20 %</strong>, HMF hasta <strong>40 mg/kg</strong> y delta de carbono igual o menor que <strong>−24,5 ‰</strong>. Las tres a la vez.',
  dentro: 'Dictamen y certificado del lote.', fueraTexto: 'Informe completo del laboratorio.',
  limite: 'Los umbrales del ejercicio no certifican la calidad de un alimento. El contrato confía en lo que mide el laboratorio: si la muestra no salió de ese lote, el contrato no puede saberlo.',
  montar,
  async refrescar(c) {
    if (!c.k) return
    const l = await c.cadena.leer(c.k, 'lotes', [1])
    c.vista = { estado: Number(l.estado), titular: l.titular, huella: l.huellaInforme }
  },
  pasos: [
    {
      titulo: 'Publicar el contrato', quien: 'Administrador de la red', fn: 'constructor', boton: 'Publicar contrato',
      explica: 'Al publicar se fija qué laboratorio puede dictaminar. Queda escrito para siempre: así la cooperativa no puede elegir un evaluador amigo.',
      termino: ['Inmutable', 'un dato que se escribe una sola vez y no se puede cambiar.'],
      ejecutar: desplegar,
    },
    {
      titulo: 'Registrar el lote', quien: 'Cooperativa', fn: 'registrarLote', boton: 'Registrar lote 1',
      explica: 'La cooperativa registra el lote 1 y nombra al comprador. Todavía no hay certificado: el lote queda esperando dictamen.',
      termino: ['Estado', 'la etapa en que está el lote. El contrato solo permite avanzar en el orden correcto.'],
      ejecutar: registrar,
    },
    {
      titulo: 'Emitir el dictamen', quien: 'Laboratorio', fn: 'emitirDictamen', boton: 'Emitir dictamen',
      explica: 'Ajusta lo que midió el laboratorio. Las tres medidas entran al contrato, y del informe completo entra solo su huella. El contrato decide si aprueba o rechaza.',
      termino: ['Oráculo', 'quien trae a la cadena un dato del mundo real. Aquí es el laboratorio, porque el contrato no puede probar la miel.'],
      controles: (c) => Object.entries(MEDIDAS).map(([k, x]) => `<label class="campo" for="m-${k}">${x.nombre} <output id="sal-${k}">${num(c.m[k], x.d)} ${x.unidad}</output></label>
        <input type="range" id="m-${k}" name="${k}" min="${x.min}" max="${x.max}" step="${x.paso}" value="${c.m[k]}" data-vivo="${k}"><p class="ayuda">${x.dice}</p>`).join(''),
      async ejecutar(c, f) {
        for (const k in MEDIDAS) c.m[k] = Number(f.get(k))
        return dictaminar(c, c.m)
      },
      nota: (b) => b.eventos.some((e) => e.nombre === 'CertificadoEmitido')
        ? 'Las tres medidas cumplen. El certificado nació a nombre de la cooperativa.'
        : 'Al menos una medida no cumple: el lote quedó rechazado y no hay certificado. El dictamen no se puede repetir.',
    },
    {
      titulo: 'Aceptar el lote', quien: 'Comprador', fn: 'aceptarLote', boton: 'Aceptar lote',
      explica: 'El comprador acepta y el certificado cambia de dueño. Si el dictamen fue negativo, el contrato cancela el intento.',
      termino: ['Titular', 'el dueño actual del certificado. Cualquiera puede consultarlo.'],
      ejecutar: aceptar,
      nota: () => 'El certificado ahora es del comprador.',
      notaError: (b) => b.error.includes('certificado') ? 'Sin certificado no hay entrega. Reinicia y prueba con medidas que cumplan.' : '',
    },
    {
      titulo: 'Comprobar el informe', quien: 'Cualquier persona', fn: 'informeCoincide', boton: 'Comparar con la huella', repetible: true,
      explica: 'Este es el informe que viajó por correo, fuera de la cadena. Compáralo tal cual. Luego cambia un solo número y compara otra vez.',
      termino: ['Huella (hash)', 'un resumen de largo fijo. Si cambia una letra del documento, la huella cambia por completo.'],
      controles: (c) => `<label class="campo" for="informe">Informe recibido</label><textarea id="informe" name="informe" rows="11" spellcheck="false">${esc(c.recibido ?? c.informe ?? 'Primero emite el dictamen en el paso 3.')}</textarea>`,
      async ejecutar(c, f) {
        c.recibido = f.get('informe').replace(/\r\n/g, '\n')
        const igual = await c.cadena.leer(c.k, 'informeCoincide', [1, toUtf8Bytes(c.recibido)])
        return { consulta: true, ok: igual, texto: igual ? 'Coincide: es exactamente el informe que vio el laboratorio.' : 'No coincide: este texto no es el que selló el laboratorio.',
          detalle: `Huella de este texto: ${corto(huella(c.recibido))}. Huella en la cadena: ${corto(c.vista.huella)}.` }
      },
    },
  ],
  escena(c) {
    const { estado, titular } = c.vista
    const v = c.medido ?? c.m
    return `<div class="miel-panel"><div class="frasco estado-${estado}" aria-hidden="true"><span class="tapa"></span><span class="vaso"><span class="contenido"></span><span class="rotulo">${estado === 2 || estado === 4 ? 'CERTIFICADO' : estado === 3 ? 'RECHAZADO' : 'SIN SELLO'}<small>Lote 1</small></span></span></div>
      <div class="miel-datos"><p class="placa estado-${estado}">${ESTADOS[estado]}</p>${Object.keys(MEDIDAS).map((k) => medidor(k, v[k])).join('')}
      <p class="pie">Dueño del certificado: <strong>${nombreDe(titular)}</strong></p></div></div>`
  },
  fuera(c) {
    return c.informe ? `<p>Informe completo en el archivo del laboratorio:</p><pre class="papel">${esc(c.informe)}</pre><p class="pie">Su huella completa: <code class="largo">${c.vista.huella}</code></p>`
      : '<p class="vacio">El informe aparece aquí cuando el laboratorio emita el dictamen. En la cadena solo quedará su huella.</p>'
  },
  vivo(c, k, valor, raiz) {
    c.m[k] = Number(valor)
    const x = MEDIDAS[k]
    raiz.querySelector(`#sal-${k}`).textContent = `${num(c.m[k], x.d)} ${x.unidad}`
    if (!c.medido) raiz.querySelector(`[data-medidor="${k}"]`).outerHTML = medidor(k, c.m[k])
  },
  simulaciones: (() => {
    const inicio = [
      { actor: 'Administrador', hace: 'publicar', texto: 'Se publica el contrato y queda fijo el laboratorio.', correr: desplegar },
      { actor: 'Cooperativa', hace: 'registrarLote', texto: 'La cooperativa registra el lote 1.', correr: registrar },
    ]
    const dictamen = (m) => ({ actor: 'Laboratorio', hace: 'emitirDictamen', antes: (c) => { c.m = { ...m } }, correr: (c) => dictaminar(c, m),
      texto: `El laboratorio mide: humedad ${num(m.humedad)} %, HMF ${num(m.hmf, 0)} mg/kg, delta ${num(m.delta)} ‰.` })
    const fin = { actor: 'Comprador', hace: 'aceptarLote', texto: 'El comprador intenta aceptar el lote.', correr: aceptar }
    return [
      { titulo: 'Miel que cumple', dice: 'Las tres medidas están dentro del límite.', guion: () => [...inicio, dictamen(BUENA), fin] },
      { titulo: 'Miel con jarabe', dice: 'Humedad y HMF bien, pero el delta de carbono delata azúcar.', guion: () => [...inicio, dictamen({ ...BUENA, delta: -19.5 }), fin] },
      { titulo: 'Cooperativa tramposa', dice: 'La cooperativa intenta ponerse la nota y luego repetir el examen.', guion: () => [...inicio,
        { actor: 'Cooperativa', hace: 'emitirDictamen', texto: 'La cooperativa envía su propio dictamen perfecto.', correr: (c) => dictaminar(c, BUENA, coop) },
        dictamen({ ...BUENA, humedad: 23 }),
        { ...dictamen(BUENA), texto: 'Piden al laboratorio un segundo dictamen, ahora bueno.', antes: undefined }, fin] },
      { titulo: 'A tu medida', dice: 'Escoge los tres resultados del laboratorio.',
        ajustes: Object.entries(MEDIDAS).map(([k, x]) => ({ k, nombre: x.nombre, min: x.min, max: x.max, paso: x.paso, v: BUENA[k], u: x.unidad })),
        guion: (a) => [...inicio, dictamen(a), fin] },
    ]
  })(),
  experimentos: [
    { titulo: 'Calificarse a sí mismo', pregunta: 'La cooperativa envía su propio dictamen con medidas perfectas.',
      async correr() { return dictaminar(await registrado(), BUENA, coop) },
      porque: 'Solo la dirección del laboratorio, fijada al publicar, puede dictaminar.' },
    { titulo: 'Repetir hasta aprobar', pregunta: 'El lote salió con 23 % de humedad. El laboratorio quiere enviar otro dictamen mejor.',
      async correr() { const c = await registrado(); await dictaminar(c, { ...BUENA, humedad: 23 }); return dictaminar(c, BUENA) },
      porque: 'Cada lote recibe un solo dictamen. Después ya no está «esperando dictamen».' },
    { titulo: 'Entregar sin certificado', pregunta: 'El delta salió en −20,0 ‰ y el comprador intenta aceptar igual.',
      async correr() { const c = await registrado(); await dictaminar(c, { ...BUENA, delta: -20 }); return aceptar(c) },
      porque: 'Dos medidas buenas no compensan una mala. Sin las tres no hay certificado.' },
    { titulo: 'Copiar un lote', pregunta: 'Otra persona intenta registrar de nuevo el lote 1.',
      async correr() { return registrar(await registrado()) },
      porque: 'El número de lote es único: no se puede sobrescribir.' },
  ],
}
export { coop, lab, comp, admin, informeDe, huella, MEDIDAS }
