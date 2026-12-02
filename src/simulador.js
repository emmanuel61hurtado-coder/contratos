// Simulador: reproduce escenarios completos contra los contratos reales.
import { esc, num } from './util.js'
import misiones, { CON_PERMISO } from './misiones.js'

const VELOCIDADES = [['Lenta', 3200], ['Normal', 1800], ['Rápida', 600]]
const espera = (ms) => new Promise((r) => setTimeout(r, ms))

const nuevoTurno = (k) => ({ k, hecha: false, form: { actor: '', accion: '', datos: {} } })

export function crearSimulador(casos, app) {
  let caso = casos[0], esc_ = 0, ajustes = {}, velocidad = 1
  let corrida // una corrida nueva invalida a la anterior

  let modo = 'manual' // 'manual': lo resuelve la persona · 'auto': historias que corren solas
  let man = nuevoTurno(0)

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

  // ---- Modo manual: cada acción la elige y la envía la persona ----
  const def = () => misiones[caso.id]
  const mision = () => def().misiones[man.k]
  const campos = () => def().acciones[man.form.accion]?.campos ?? []

  function llenar() { // valores iniciales de los campos de la acción elegida
    man.form.datos = Object.fromEntries(campos().map((f) => [f.k, f.inicial?.(corrida.ctx) ?? '']))
  }

  async function empezarDeNuevo() {
    man = nuevoTurno(0)
    await preparar()
  }

  async function siguiente() {
    man = nuevoTurno(man.k + 1)
    const yo = corrida
    yo.activo = null
    if (mision().segundo) {
      man.ocupada = true
      const ctx = await caso.montar()
      await def().segundo(ctx)
      await caso.refrescar(ctx)
      if (yo !== corrida) return
      yo.ctx = ctx
      man.ocupada = false
    }
    pintar()
    const t = document.getElementById('t-titulo')
    t?.focus({ preventScroll: true })
    if (matchMedia('(max-width: 860px)').matches) t?.scrollIntoView({ block: 'center' })
  }

  async function enviarManual() {
    const yo = corrida, m = mision(), { actor, accion, datos } = man.form
    const avisar = (t) => { man.aviso = t; pintar() }
    if (!actor || !accion) return avisar('Elige quién actúa y qué hace.')
    const d = {}
    for (const f of campos()) {
      const v = datos[f.k]
      if (v === '' || v === undefined) return avisar(`Falta completar: ${f.nombre}.`)
      d[f.k] = f.tipo === 'number' || f.tipo === 'select' ? Number(v) : v
      if (f.tipo === 'number' && (!Number.isFinite(d[f.k]) || d[f.k] < f.min || d[f.k] > f.max)) return avisar(`${f.nombre}: usa un número entre ${f.min} y ${f.max}.`)
      if (f.tipo === 'number') d[f.k] = Math.round(d[f.k] / f.paso) / Math.round(1 / f.paso)
    }
    const a = def().acciones[accion]
    if (accion !== m.accion) return avisar(`«${a.nombre}» no es lo que toca ahora. Lee la tarea otra vez.`)
    const otro = actor !== m.actor
    if (otro && (m.rechazo || !CON_PERMISO.has(accion))) return avisar(`${actor} no es quien hace esto. Piensa a quién le corresponde.`)
    const pega = m.valida?.(d, yo.ctx)
    if (pega) return avisar(pega)

    man.ocupada = true
    man.aviso = ''
    yo.activo = { actor, hace: a.fuera ? 'fuera de la cadena' : accion, texto: `${actor}: ${a.nombre.toLowerCase()}.` }
    pintar()
    await espera(700)
    let res
    try { res = await a.correr(yo.ctx, def().actores[actor], d); await caso.refrescar(yo.ctx) } catch (x) { res = { ok: false, error: x.message } }
    if (yo !== corrida) return
    const dicho = res.texto ?? `${actor}: ${a.nombre.toLowerCase()}.`
    yo.registro.push({ actor, texto: dicho, ok: res.ok, error: res.error, gas: res.gas ?? 0n, fuera: res.fuera })
    yo.activo = { ...yo.activo, texto: dicho, r: res }
    man.ocupada = false
    if (otro && !res.ok) man.aviso = `El contrato respondió: «${res.error}». Prueba con otro actor.`
    else if (res.ok === !m.rechazo) man.hecha = true
    else man.aviso = `No era la respuesta esperada${res.error ? `: «${res.error}»` : ''}. Pulsa «Empezar de nuevo».`
    pintar()
  }

  const opciones = (lista, elegido, vacio) => `<option value="">${vacio}</option>${lista.map(([v, n]) => `<option value="${v}" ${String(v) === String(elegido) ? 'selected' : ''}>${n}</option>`).join('')}`

  function verCampo(f) {
    const v = esc(man.form.datos[f.k] ?? ''), id = `c-${f.k}`
    const rotulo = `<label class="campo" for="${id}">${f.nombre}${f.u ? ` (${f.u})` : ''}</label>`
    if (f.tipo === 'select') return `${rotulo}<select id="${id}" data-dato="${f.k}">${opciones(f.opciones.map((n, i) => [i, n]), man.form.datos[f.k], 'Elige…')}</select>`
    if (f.tipo === 'textarea') return `${rotulo}<textarea id="${id}" data-dato="${f.k}" rows="10" spellcheck="false">${v}</textarea>`
    return `${rotulo}<input class="caja" id="${id}" data-dato="${f.k}" type="${f.tipo}" ${f.tipo === 'number' ? `step="${f.paso}" min="${f.min}" max="${f.max}"` : ''} value="${v}" autocomplete="off">`
  }

  function panelManual() {
    const lista = def().misiones, m = mision(), ultima = man.k === lista.length - 1
    const acciones = Object.entries(def().acciones), off = man.ocupada ? 'disabled' : ''
    const grupo = (n, fuera) => {
      const g = acciones.filter(([, a]) => !!a.fuera === fuera)
      return g.length ? `<optgroup label="${n}">${g.map(([v, a]) => `<option value="${v}" ${v === man.form.accion ? 'selected' : ''}>${a.nombre}</option>`).join('')}</optgroup>` : ''
    }
    const form = m.accion && !man.hecha ? `<form id="m-form" novalidate><p class="termino"><strong>Tu tarea:</strong> ${m.tarea}</p>
        <label class="campo" for="m-actor">1. ¿Quién actúa?</label><select id="m-actor" ${off}>${opciones(Object.keys(def().actores).map((n) => [n, n]), man.form.actor, 'Elige…')}</select>
        <label class="campo" for="m-accion">2. ¿Qué hace?</label><select id="m-accion" ${off}><option value="">Elige…</option>${grupo('En la cadena', false)}${grupo('Fuera de la cadena', true)}</select>
        ${campos().length ? `<p class="campo">3. ¿Con qué datos?</p>${campos().map(verCampo).join('')}` : ''}
        ${man.aviso ? `<div class="resultado mal" role="alert">${esc(man.aviso)}</div>` : ''}
        ${man.pista ? `<p class="pie">Pista: ${m.actor} → ${def().acciones[m.accion].nombre}.</p>` : ''}
        <div class="acciones"><button class="principal" id="m-enviar" ${off}>${man.ocupada ? 'Enviando…' : 'Enviar'}</button><button type="button" class="suave" id="m-pista" ${off}>Pista</button></div></form>` : ''
    return `<p class="pie">Paso ${man.k + 1} de ${lista.length}</p><progress max="${lista.length}" value="${man.k + 1}" aria-label="Avance"></progress>
      <h2 id="t-titulo" tabindex="-1">${m.t}</h2><p>${m.x}</p>${form}
      <div aria-live="polite">${man.hecha ? `<div class="resultado bien"><strong>${m.rechazo ? 'El contrato lo rechazó, como debe.' : '¡Bien hecho!'}</strong><p>${m.ok}</p></div>` : ''}</div>
      <div class="acciones">${(man.hecha || !m.accion) && !ultima ? `<button type="button" class="principal" id="m-sig" ${off}>${man.k ? 'Siguiente paso' : 'Empezar'}</button>` : ''}
        <button type="button" class="suave" id="m-cero" ${off}>Empezar de nuevo</button></div>`
  }

  const valor = (a) => `${num(ajustes[a.k], Number.isInteger(a.paso) ? 0 : 1)} ${a.u}`

  function pintar() {
    if (!visible()) return
    document.body.dataset.caso = caso.id
    const foco = document.activeElement?.id
    const y = scrollY, c = corrida, s = escenario()
    const fin = modo === 'auto' && c.guion.length > 0 && c.i >= c.guion.length
    const actores = modo === 'manual' ? Object.keys(def().actores) : [...new Set(c.guion.map((a) => a.actor))]
    const r = c.activo?.r, bien = c.registro.filter((x) => x.ok).length
    const gas = c.registro.reduce((t, x) => t + x.gas, 0n)
    app.innerHTML = `<section class="hero"><div class="ancho"><h1>Simulador</h1><p class="lema">Resuelve cada contrato con tus manos: elige quién actúa, qué hace y con qué datos.</p></div></section>
    <div class="ancho"><section class="sim">
      <div class="sim-control" id="sim-panel">
        <div class="modos" role="group" aria-label="Modo del simulador"><button type="button" id="modo-manual" class="${modo === 'manual' ? 'principal' : 'suave'}" aria-pressed="${modo === 'manual'}">Hacerlo yo</button><button type="button" id="modo-auto" class="${modo === 'auto' ? 'principal' : 'suave'}" aria-pressed="${modo === 'auto'}">Verlo solo</button></div>
        <fieldset class="sim-casos"><legend>Contrato</legend>${casos.map((k) => `<label for="s-${k.id}"><input type="radio" id="s-${k.id}" name="caso" value="${k.id}" ${k === caso ? 'checked' : ''}><span>${k.menu}</span></label>`).join('')}</fieldset>
        ${modo === 'manual' ? panelManual() : `<form id="sim-form">
        <label class="campo" for="s-esc">Historia</label><select id="s-esc" name="esc">${caso.simulaciones.map((x, i) => `<option value="${i}" ${i === esc_ ? 'selected' : ''}>${x.titulo}</option>`).join('')}</select>
        <p class="pie">${s.dice}</p>
        ${(s.ajustes ?? []).map((a) => `<label class="campo" for="a-${a.k}">${a.nombre}<output id="o-${a.k}">${valor(a)}</output></label><input type="range" id="a-${a.k}" name="${a.k}" data-ajuste min="${a.min}" max="${a.max}" step="${a.paso}" value="${ajustes[a.k]}">`).join('')}
        <label class="campo" for="s-vel">Velocidad</label><select id="s-vel" name="vel">${VELOCIDADES.map(([n], i) => `<option value="${i}" ${i === velocidad ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <div class="acciones"><button type="button" class="principal" id="s-play" ${fin || !c.ctx ? 'disabled' : ''}>${c.marcha ? 'Pausar' : c.i ? 'Continuar' : 'Reproducir'}</button>
          <button type="button" class="suave" id="s-paso" ${fin || c.marcha || c.ocupada || !c.ctx ? 'disabled' : ''}>Una acción</button><button type="button" class="suave" id="s-cero">Reiniciar</button></div>
      </form>`}
      </div>
      <div class="sim-vista">
        <div class="flujo"><ul class="sim-actores">${actores.map((n) => `<li class="${c.activo?.actor === n ? 'activo' : ''}">${n}</li>`).join('')}</ul>
          <div class="via" aria-hidden="true">${c.activo ? `<span class="sobre ${r ? (r.ok ? 'ok' : 'no') : 'va'}">${c.activo.hace}</span>` : ''}</div>
          <div class="sim-contrato ${r && !r.fuera ? (r.ok ? 'ok' : 'no') : ''}"><strong>Contrato</strong><span>${!c.activo ? 'En espera' : !r ? 'Revisando reglas' : r.fuera && r.ok ? 'No participa' : r.ok ? 'Aceptó' : 'Rechazó'}</span></div></div>
        <div class="narra" aria-live="polite"><p>${c.activo ? esc(c.activo.texto) : `${modo === 'manual' ? 'Elige la acción en el panel y pulsa Enviar.' : 'Pulsa Reproducir para empezar.'}`}</p>${r && !r.ok ? `<p class="alerta">Motivo: ${esc(r.error)}</p>` : ''}</div>
        ${modo === 'auto' ? `<progress max="${c.guion.length || 1}" value="${c.i}" aria-label="Avance de la historia"></progress>` : ''}
        <div class="escena sim-escena">${c.ctx ? caso.escena(c.ctx) : ''}</div>
      </div></section>
      ${fin ? `<section class="sim-fin" role="status"><h2>Resultado</h2><p>Aceptadas: ${bien}. Rechazadas: ${c.registro.length - bien}. Gas de ejecución: ${gas.toLocaleString('es-CO')}.</p></section>` : ''}
      <section><h2>Registro</h2>${c.registro.length ? `<div class="tabla"><table><thead><tr><th>#</th><th>Quién</th><th>Qué pasó</th><th>Respuesta</th></tr></thead><tbody>${c.registro.map((x, i) => `<tr><td>${i + 1}</td><td>${x.actor}</td><td>${esc(x.texto)}</td><td class="${x.ok ? 'si' : 'no'}">${x.ok ? (x.fuera ? 'Hecha fuera de la cadena' : 'Aceptada') : `Rechazada: ${esc(x.error)}`}</td></tr>`).join('')}</tbody></table></div>` : '<p class="vacio">Cada acción quedará anotada aquí.</p>'}</section></div>`
    if (foco) document.getElementById(foco)?.focus({ preventScroll: true })
    scrollTo({ top: y, behavior: 'instant' })
  }

  app.addEventListener('change', (ev) => {
    if (!visible() || !ev.target.closest('#sim-panel')) return
    const { name, value, id } = ev.target
    if (id === 'm-actor') { man.form.actor = value; man.aviso = ''; return pintar() }
    if (id === 'm-accion') { man.form.accion = value; man.aviso = ''; llenar(); return pintar() }
    if (ev.target.dataset.dato) { man.form.datos[ev.target.dataset.dato] = value; return }
    if (name === 'vel') { velocidad = Number(value); return }
    if (name === 'caso') { caso = casos.find((k) => k.id === value); esc_ = 0; ajustes = {}; man = nuevoTurno(0) }
    else if (name === 'esc') { esc_ = Number(value); ajustes = {} }
    else ajustes[name] = Number(value)
    preparar()
  })
  app.addEventListener('input', (ev) => {
    if (visible() && ev.target.dataset.dato) man.form.datos[ev.target.dataset.dato] = ev.target.value
    if (!visible() || !('ajuste' in ev.target.dataset)) return
    const a = escenario().ajustes.find((x) => x.k === ev.target.name)
    ajustes[a.k] = Number(ev.target.value)
    document.getElementById(`o-${a.k}`).textContent = valor(a)
  })
  app.addEventListener('submit', (ev) => {
    if (!visible()) return
    ev.preventDefault()
    if (ev.target.id === 'm-form' && !man.ocupada) enviarManual()
  })
  app.addEventListener('click', (ev) => {
    if (!visible()) return
    const id = ev.target.closest('button')?.id
    if (id === 'm-sig' && !man.ocupada) siguiente()
    if (id === 'm-cero' && !man.ocupada) empezarDeNuevo()
    if (id === 'm-pista') { man.pista = true; pintar() }
    if (id === 'modo-manual' || id === 'modo-auto') { modo = id.slice(5); man = nuevoTurno(0); corrida.marcha = false; preparar() }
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
