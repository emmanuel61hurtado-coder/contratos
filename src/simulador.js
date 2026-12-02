// Simulador: reproduce escenarios completos contra los contratos reales.
import { esc, num } from './util.js'

const VELOCIDADES = [['Lenta', 3200], ['Normal', 1800], ['Rápida', 600]]
const espera = (ms) => new Promise((r) => setTimeout(r, ms))

export function crearSimulador(casos, app) {
  let caso = casos[0], esc_ = 0, ajustes = {}, velocidad = 1
  let corrida // una corrida nueva invalida a la anterior

  const escenario = () => caso.simulaciones[esc_]
  const visible = () => location.hash === '#simulador'
  const texto = (a, c) => (typeof a.texto === 'function' ? a.texto(c) : a.texto)

  async function preparar() {
    const yo = (corrida = { i: 0, marcha: false, ocupada: false, registro: [], guion: [], ctx: null, activo: null })
    const s = escenario()
    for (const a of s.ajustes ?? []) ajustes[a.k] ??= a.v
    const ctx = await caso.montar()
    if (corrida !== yo) return
    yo.ctx = ctx
    yo.guion = s.guion({ ...ajustes })
    pintar()
  }

  async function avanzar(yo) {
    if (yo.ocupada || yo !== corrida) return
    yo.ocupada = true
    try {
      while (yo.i < yo.guion.length && yo.guion[yo.i].si && !yo.guion[yo.i].si(yo.ctx)) yo.i++
      if (yo.i >= yo.guion.length) return
      const a = yo.guion[yo.i]
      a.antes?.(yo.ctx)
      const t = texto(a, yo.ctx)
      yo.activo = { actor: a.actor, hace: a.hace, texto: t }
      pintar()
      await espera(Math.min(700, VELOCIDADES[velocidad][1] / 2))
      let r
      try { r = await a.correr(yo.ctx); await caso.refrescar(yo.ctx) } catch (x) { r = { ok: false, error: x.message, gas: 0n } }
      if (yo !== corrida) return
      yo.registro.push({ actor: a.actor, hace: a.hace, texto: t, ok: r.ok, error: r.error, gas: r.gas })
      yo.activo = { ...yo.activo, r }
      yo.i++
      while (yo.i < yo.guion.length && yo.guion[yo.i].si && !yo.guion[yo.i].si(yo.ctx)) yo.i++
    } finally {
      yo.ocupada = false
      if (yo.i >= yo.guion.length) yo.marcha = false
      if (yo === corrida) pintar()
    }
  }

  async function reproducir() {
    const yo = corrida
    while (yo.marcha && yo === corrida && visible() && yo.i < yo.guion.length) {
      await avanzar(yo)
      await espera(VELOCIDADES[velocidad][1])
    }
    yo.marcha = false
    if (yo === corrida) pintar()
  }

  const valor = (a) => `${num(ajustes[a.k], Number.isInteger(a.paso) ? 0 : 1)} ${a.u}`

  function pintar() {
    if (!visible()) return
    document.body.dataset.caso = caso.id
    const foco = document.activeElement?.id
    const y = scrollY, c = corrida, s = escenario()
    const fin = c.guion.length > 0 && c.i >= c.guion.length
    const actores = [...new Set(c.guion.map((a) => a.actor))]
    const r = c.activo?.r, bien = c.registro.filter((x) => x.ok).length
    const gas = c.registro.reduce((t, x) => t + x.gas, 0n)
    app.innerHTML = `<section class="hero"><div class="ancho"><h1>Simulador</h1><p class="lema">Elige un contrato y mira una historia completa, acción por acción.</p></div></section>
    <div class="ancho"><section class="sim">
      <form class="sim-control" id="sim-form">
        <fieldset class="sim-casos"><legend>Contrato</legend>${casos.map((k) => `<label for="s-${k.id}"><input type="radio" id="s-${k.id}" name="caso" value="${k.id}" ${k === caso ? 'checked' : ''}><span>${k.menu}</span></label>`).join('')}</fieldset>
        <label class="campo" for="s-esc">Historia</label><select id="s-esc" name="esc">${caso.simulaciones.map((x, i) => `<option value="${i}" ${i === esc_ ? 'selected' : ''}>${x.titulo}</option>`).join('')}</select>
        <p class="pie">${s.dice}</p>
        ${(s.ajustes ?? []).map((a) => `<label class="campo" for="a-${a.k}">${a.nombre}<output id="o-${a.k}">${valor(a)}</output></label><input type="range" id="a-${a.k}" name="${a.k}" data-ajuste min="${a.min}" max="${a.max}" step="${a.paso}" value="${ajustes[a.k]}">`).join('')}
        <label class="campo" for="s-vel">Velocidad</label><select id="s-vel" name="vel">${VELOCIDADES.map(([n], i) => `<option value="${i}" ${i === velocidad ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <div class="acciones"><button type="button" class="principal" id="s-play" ${fin || !c.ctx ? 'disabled' : ''}>${c.marcha ? 'Pausar' : c.i ? 'Continuar' : 'Reproducir'}</button>
          <button type="button" class="suave" id="s-paso" ${fin || c.marcha || c.ocupada || !c.ctx ? 'disabled' : ''}>Una acción</button><button type="button" class="suave" id="s-cero">Reiniciar</button></div>
      </form>
      <div class="sim-vista">
        <div class="flujo"><ul class="sim-actores">${actores.map((n) => `<li class="${c.activo?.actor === n ? 'activo' : ''}">${n}</li>`).join('')}</ul>
          <div class="via" aria-hidden="true">${c.activo ? `<span class="sobre ${r ? (r.ok ? 'ok' : 'no') : 'va'}">${c.activo.hace}</span>` : ''}</div>
          <div class="sim-contrato ${r ? (r.ok ? 'ok' : 'no') : ''}"><strong>Contrato</strong><span>${!c.activo ? 'En espera' : !r ? 'Revisando reglas' : r.ok ? 'Aceptó' : 'Rechazó'}</span></div></div>
        <div class="narra" aria-live="polite"><p>${c.activo ? esc(c.activo.texto) : 'Pulsa Reproducir para empezar.'}</p>${r && !r.ok ? `<p class="alerta">Motivo: ${esc(r.error)}</p>` : ''}</div>
        <progress max="${c.guion.length || 1}" value="${c.i}" aria-label="Avance de la historia"></progress>
        <div class="escena sim-escena">${c.ctx ? caso.escena(c.ctx) : ''}</div>
      </div></section>
      ${fin ? `<section class="sim-fin" role="status"><h2>Resultado</h2><p>Aceptadas: ${bien}. Rechazadas: ${c.registro.length - bien}. Gas de ejecución: ${gas.toLocaleString('es-CO')}.</p></section>` : ''}
      <section><h2>Registro</h2>${c.registro.length ? `<div class="tabla"><table><thead><tr><th>#</th><th>Quién</th><th>Qué pasó</th><th>Respuesta</th></tr></thead><tbody>${c.registro.map((x, i) => `<tr><td>${i + 1}</td><td>${x.actor}</td><td>${esc(x.texto)}</td><td class="${x.ok ? 'si' : 'no'}">${x.ok ? 'Aceptada' : `Rechazada: ${esc(x.error)}`}</td></tr>`).join('')}</tbody></table></div>` : '<p class="vacio">Cada acción quedará anotada aquí.</p>'}</section></div>`
    if (foco) document.getElementById(foco)?.focus({ preventScroll: true })
    scrollTo({ top: y, behavior: 'instant' })
  }

  app.addEventListener('change', (ev) => {
    if (!visible() || !ev.target.closest('#sim-form')) return
    const { name, value } = ev.target
    if (name === 'vel') { velocidad = Number(value); return }
    if (name === 'caso') { caso = casos.find((k) => k.id === value); esc_ = 0; ajustes = {} }
    else if (name === 'esc') { esc_ = Number(value); ajustes = {} }
    else ajustes[name] = Number(value)
    preparar()
  })
  app.addEventListener('input', (ev) => {
    if (!visible() || !('ajuste' in ev.target.dataset)) return
    const a = escenario().ajustes.find((x) => x.k === ev.target.name)
    ajustes[a.k] = Number(ev.target.value)
    document.getElementById(`o-${a.k}`).textContent = valor(a)
  })
  app.addEventListener('click', (ev) => {
    if (!visible()) return
    const id = ev.target.closest('button')?.id
    if (id === 's-cero') preparar()
    if (id === 's-paso') avanzar(corrida)
    if (id === 's-play') {
      const estaba = corrida.marcha
      corrida.marcha = !estaba
      pintar()
      if (!estaba && !corrida.bucle) { const yo = corrida; yo.bucle = true; reproducir().finally(() => { yo.bucle = false }) }
    }
  })

  return { abrir: () => (corrida?.ctx ? pintar() : preparar()) }
}
