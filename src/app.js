import frio from './casos/frio.js'
import miel from './casos/miel.js'
import votacion from './casos/votacion.js'
import { crearSimulador } from './simulador.js'
import { esc, corto, codigoDe, pintar, fuenteDe } from './util.js'

const casos = [frio, miel, votacion]
const estados = {} // una sesión por contrato: cambiar de pestaña no borra el avance
const app = document.getElementById('app')
const menu = document.getElementById('menu')
let ocupado = false
const simulador = crearSimulador(casos, app)

const nuevo = async (caso) => (estados[caso.id] = { ctx: await caso.montar(), paso: 0, hechos: new Set(), resultado: {}, pruebas: {} })
const nombreDe = (caso, dir) => caso.actores.find((a) => a.dir === dir)?.nombre ?? (caso.id === 'votacion' ? 'Relevo' : 'Administrador')

const caja = (tipo, titulo, texto, detalle) =>
  `<div class="resultado ${tipo}" role="status"><strong>${esc(titulo)}</strong>${texto ? `<p>${esc(texto)}</p>` : ''}${detalle ? `<p class="detalle">${esc(detalle)}</p>` : ''}</div>`

function verResultado(paso, r, ctx) {
  if (!r) return ''
  if (r.fallo) return caja('mal', 'No se pudo ejecutar', r.fallo)
  if (r.consulta) return caja(r.ok ? 'bien' : 'mal', r.texto, '', r.detalle)
  const gas = `Bloque ${r.numero} · gas de ejecución ${r.gas.toLocaleString('es-CO')}`
  if (r.ok) return caja('bien', 'Transacción aceptada', paso.nota?.(r, ctx) ?? '', gas)
  return caja(paso.esperaRechazo ? 'bien' : 'mal', `Transacción rechazada: «${r.error}»`, paso.notaError?.(r) ?? '', gas)
}

function verPaso(caso, e, p, i) {
  const abierto = i === e.paso, hecho = e.hechos.has(i)
  const cod = p.fn ? `<details class="codigo"><summary>Ver el código que se ejecuta</summary><pre><code>${pintar(codigoDe(caso.contrato, p.fn))}</code></pre></details>` : ''
  return `<li class="paso ${abierto ? 'abierto' : ''} ${hecho ? 'hecho' : ''}">
    <button type="button" class="paso-cab" data-ir="${i}" aria-expanded="${abierto}" ${i > 0 && !e.hechos.has(i - 1) && !abierto ? 'disabled' : ''}>
      <span class="n">${i + 1}</span><span><span class="paso-t">${p.titulo}</span><span class="paso-q">${p.quien}${hecho ? ' · hecho' : ''}</span></span></button>
    ${abierto ? `<div class="paso-cuerpo"><p>${p.explica}</p>
      <p class="termino"><strong>${p.termino[0]}:</strong> ${p.termino[1]}</p>
      <form data-paso="${i}">${p.controles?.(e.ctx) ?? ''}<div class="acciones">
        <button class="principal" ${hecho && !p.repetible && !p.libre ? 'disabled' : ''}>${p.boton}</button>
        ${hecho && i < caso.pasos.length - 1 ? `<button type="button" class="suave" data-ir="${i + 1}">Siguiente paso</button>` : ''}</div></form>
      <div aria-live="polite">${verResultado(p, e.resultado[i], e.ctx)}</div>${cod}</div>` : ''}</li>`
}

const verBloques = (caso, e) => e.ctx.cadena.bloques.length
  ? `<ol class="bloques">${[...e.ctx.cadena.bloques].reverse().map((b) => `<li class="${b.ok ? '' : 'mal'}"><div class="b-cab"><strong>Bloque ${b.numero}</strong><span>${b.ok ? 'aceptada' : 'rechazada'}</span></div>
      <p>${nombreDe(caso, b.de)} llamó <code>${b.accion}</code></p>${b.eventos.length ? `<p class="pie">Avisos: ${b.eventos.map((v) => v.nombre).join(', ')}</p>` : ''}${b.error ? `<p class="pie">${esc(b.error)}</p>` : ''}
      <p class="pie"><code>${corto(b.hash)}</code> enlaza con <code>${corto(b.previo)}</code></p></li>`).join('')}</ol>`
  : '<p class="vacio">La cadena está vacía. El primer bloque aparece al publicar el contrato.</p>'

const verPrueba = (caso, e, x, i) => {
  const r = e.pruebas[i]
  return `<li class="prueba"><h3>${x.titulo}</h3><p>${x.pregunta}</p><button type="button" class="suave" data-prueba="${i}">Probar</button>
    <div aria-live="polite">${r ? (r.fallo ? caja('mal', 'No se pudo ejecutar', r.fallo) : caja(r.ok === !!x.seAcepta ? 'bien' : 'mal', r.ok ? 'El contrato lo aceptó' : `El contrato lo rechazó: «${r.error}»`, x.porque)) : ''}</div></li>`
}

function pintarCaso(caso) {
  const e = estados[caso.id]
  app.innerHTML = `<section class="hero"><div class="ancho"><h1>${caso.nombre}</h1><p class="lema">${caso.lema}</p><p>${caso.problema}</p></div></section>
  <div class="ancho">
    <section class="resumen"><div><h2>Para entenderlo</h2><p>${caso.analogia}</p></div><div><h2>La regla</h2><p>${caso.regla}</p></div>
      <div><h2>Quiénes participan</h2><ul class="actores">${caso.actores.map((a) => `<li><strong>${a.nombre}</strong> ${a.rol}<code>${corto(a.dir)}</code></li>`).join('')}</ul></div></section>
    <section class="taller"><div class="col"><div class="titulo"><h2>Paso a paso</h2><button type="button" class="suave" data-reiniciar>Reiniciar</button></div>
      <ol class="pasos">${caso.pasos.map((p, i) => verPaso(caso, e, p, i)).join('')}</ol></div>
      <aside class="col escena" aria-label="Estado actual">${caso.escena(e.ctx)}</aside></section>
    <section class="mundos"><div class="mundo dentro"><h2>Dentro de la cadena</h2><p>${caso.dentro}</p>${verBloques(caso, e)}</div>
      <div class="mundo"><h2>Fuera de la cadena</h2><p>${caso.fueraTexto}</p>${caso.fuera(e.ctx)}</div></section>
    <section><h2>Intenta romper la regla</h2><p class="intro">Cada intento corre en una cadena aparte, así que no altera tu avance.</p><ul class="pruebas">${caso.experimentos.map((x, i) => verPrueba(caso, e, x, i)).join('')}</ul></section>
    <section class="limite"><h2>Hasta dónde llega</h2><p>${caso.limite}</p></section>
    <section><details class="codigo todo"><summary>Ver el contrato completo en Solidity</summary><pre><code>${pintar(fuenteDe(caso.contrato))}</code></pre></details></section>
  </div>`
}

function pintarInicio() {
  app.innerHTML = `<div class="ancho inicio"><h1>Elige un contrato inteligente</h1>
    <p class="lema">Un contrato inteligente es como una máquina expendedora: la regla está dentro, es igual para todos y se cumple sola. Aquí manejas tres.</p>
    <ul class="puertas">${casos.map((c) => `<li><a class="puerta p-${c.id}" href="#${c.id}"><span class="dibujo" aria-hidden="true"></span><strong>${c.nombre}</strong><span>${c.lema}</span><em>Abrir contrato</em></a></li>`).join('')}</ul>
    <p><a class="al-sim" href="#simulador">Abrir el simulador</a> Reproduce historias completas de los tres contratos.</p>
    <section class="antes"><h2>Cómo se usa</h2><ol><li>Elige un contrato y sigue sus pasos en orden. Tú haces el papel de cada actor.</li><li>Mira cómo cada acción se vuelve un bloque, y qué información se queda fuera.</li><li>Intenta hacer trampa y lee por qué el contrato no te deja.</li></ol>
    <p class="pie">Los contratos son Solidity compilado y se ejecutan en una máquina virtual de Ethereum dentro de esta página. La red de nodos está simulada: no se usa dinero, billetera ni internet.</p></section></div>`
}

async function navegar() {
  const caso = casos.find((c) => c.id === location.hash.slice(1))
  document.body.dataset.caso = caso?.id ?? 'inicio'
  document.documentElement.toggleAttribute('data-sim', location.hash === '#simulador')
  document.title = caso ? `${caso.nombre} · Tres contratos inteligentes` : 'Tres contratos inteligentes'
  menu.innerHTML = casos.map((c) => `<a href="#${c.id}" class="m-${c.id}" ${c === caso ? 'aria-current="page"' : ''}>${c.menu}</a>`).join('') + `<a href="#simulador" ${location.hash === '#simulador' ? 'aria-current="page"' : ''}>Simulador</a>`
  if (location.hash === '#simulador') {
    document.title = 'Simulador · Tres contratos inteligentes'
    return simulador.abrir()
  }
  if (!caso) return pintarInicio()
  if (!estados[caso.id]) await nuevo(caso)
  if (document.body.dataset.caso === caso.id) pintarCaso(caso)
}

const actual = () => location.hash !== '#simulador' && casos.find((c) => c.id === document.body.dataset.caso)

async function trabajar(boton, tarea) {
  if (ocupado) return
  ocupado = true
  boton.disabled = true
  boton.textContent = 'Procesando…'
  await new Promise((r) => setTimeout(r, 30)) // deja que el botón se repinte
  try { await tarea() } finally { ocupado = false }
}

const repintar = (caso) => { if (actual() === caso) { const y = scrollY; pintarCaso(caso); scrollTo({ top: y, behavior: 'instant' }) } }

app.addEventListener('submit', (ev) => {
  ev.preventDefault()
  const caso = actual()
  if (!caso) return
  const e = estados[caso.id], i = Number(ev.target.dataset.paso), p = caso.pasos[i]
  const datos = new FormData(ev.target)
  trabajar(ev.target.querySelector('.principal'), async () => {
    try {
      const r = await p.ejecutar(e.ctx, datos)
      e.resultado[i] = r
      const avanza = r.ok || p.esperaRechazo && r.error || (p.repetible && r.consulta)
      if (avanza) e.hechos.add(i)
      await caso.refrescar(e.ctx)
    } catch (x) { e.resultado[i] = { fallo: x.message } }
    repintar(caso)
  })
})

app.addEventListener('click', (ev) => {
  const b = ev.target.closest('button')
  if (!b) return
  const caso = actual(), e = caso && estados[caso.id], d = b.dataset
  if (!e || ocupado) return
  if (d.ir) { e.paso = Number(d.ir); repintar(caso); app.querySelector('.paso.abierto .paso-cab').focus({ preventScroll: true }) }
  if (d.temp) { const r = app.querySelector('#temp'); r.value = d.temp; caso.vivo(e.ctx, 'temp', d.temp, app) }
  if ('reiniciar' in d) nuevo(caso).then(() => repintar(caso))
  if (d.prueba) trabajar(b, async () => {
    try { e.pruebas[d.prueba] = await caso.experimentos[d.prueba].correr() } catch (x) { e.pruebas[d.prueba] = { fallo: x.message } }
    repintar(caso)
  })
})

app.addEventListener('input', (ev) => {
  const k = ev.target.dataset.vivo
  if (k) actual().vivo(estados[actual().id].ctx, k, ev.target.value, app)
})

addEventListener('hashchange', () => { navegar(); scrollTo(0, 0) })
navegar()
