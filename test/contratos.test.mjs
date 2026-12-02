import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Wallet, getBytes, keccak256, toUtf8Bytes } from 'ethers'
import { Cadena, direccionDe } from '../src/cadena.js'
import { crearIdentidad, huellaDe, marcaDe, probar } from '../src/anillo.js'

const [lab, camion, hospital, otro] = ['lab', 'camion', 'hospital', 'otro'].map(direccionDe)
const ok = (r) => assert.ok(r.ok, r.error)
const falla = (r, motivo) => { assert.equal(r.ok, false); assert.equal(r.error, motivo) }

async function frio() {
  const c = await Cadena.crear()
  const k = await c.desplegar('CadenaFrio', lab)
  const sonda = Wallet.createRandom()
  ok(await c.enviar(lab, k, 'crearLote', [1, camion, hospital, sonda.address]))
  ok(await c.enviar(camion, k, 'recoger', [1]))
  let t = 1000
  const firmar = async (d, quien = sonda, momento = ++t) => {
    const n = (await c.leer(k, 'lecturasDe', [1])).length
    const m = await c.leer(k, 'mensajeLectura', [1, n, d, momento])
    return [1, d, momento, await quien.signMessage(getBytes(m))]
  }
  const leer = async (d, quien, momento) => c.enviar(otro, k, 'registrarLectura', await firmar(d, quien, momento))
  return { c, k, sonda, firmar, leer, estado: async () => Number((await c.leer(k, 'lotes', [1])).estado) }
}

test('frío: los bordes 2,0 y 8,0 pasan y el hospital recibe', async () => {
  const f = await frio()
  ok(await f.leer(20)); ok(await f.leer(80))
  ok(await f.c.enviar(hospital, f.k, 'recibir', [1]))
  assert.equal(await f.estado(), 4)
})

for (const d of [19, 81, -30]) {
  test(`frío: ${d / 10} °C manda a cuarentena y no sale`, async () => {
    const f = await frio()
    ok(await f.leer(d))
    assert.equal(await f.estado(), 3)
    falla(await f.c.enviar(hospital, f.k, 'recibir', [1]), 'Lote en cuarentena: no sale')
    falla(await f.leer(50), 'El lote no esta en transito')
    falla(await f.c.enviar(camion, f.k, 'recoger', [1]), 'El lote no esta listo para recoger')
  })
}

test('frío: rechaza firma ajena, dato alterado, repetición y desorden', async () => {
  const f = await frio()
  falla(await f.leer(50, Wallet.createRandom()), 'La firma no es de la sonda')
  const args = await f.firmar(120)
  falla(await f.c.enviar(camion, f.k, 'registrarLectura', [1, 50, args[2], args[3]]), 'La firma no es de la sonda')
  const buena = await f.firmar(50)
  ok(await f.c.enviar(otro, f.k, 'registrarLectura', buena))
  falla(await f.c.enviar(otro, f.k, 'registrarLectura', buena), 'La firma no es de la sonda')
  falla(await f.leer(50, undefined, 1), 'Lectura fuera de orden')
})

test('frío: permisos y entrega sin lecturas', async () => {
  const f = await frio()
  falla(await f.c.enviar(otro, f.k, 'crearLote', [2, camion, hospital, otro]), 'Solo el laboratorio crea lotes')
  falla(await f.c.enviar(lab, f.k, 'crearLote', [1, camion, hospital, otro]), 'Ese lote ya existe')
  falla(await f.c.enviar(camion, f.k, 'recibir', [1]), 'Solo el hospital recibe')
  falla(await f.c.enviar(hospital, f.k, 'recibir', [1]), 'Falta al menos una lectura')
})

const informe = toUtf8Bytes('informe completo')
async function miel(h, hmf, d) {
  const [coop, comprador] = ['coop', 'comprador'].map(direccionDe)
  const c = await Cadena.crear()
  const k = await c.desplegar('Miel', otro, [lab])
  ok(await c.enviar(coop, k, 'registrarLote', [1, comprador]))
  falla(await c.enviar(coop, k, 'emitirDictamen', [1, h, hmf, d, keccak256(informe)]), 'Solo el laboratorio dictamina')
  ok(await c.enviar(lab, k, 'emitirDictamen', [1, h, hmf, d, keccak256(informe)]))
  return { c, k, coop, comprador, lote: () => c.leer(k, 'lotes', [1]) }
}

test('miel: justo en los límites aprueba, y el certificado pasa al comprador', async () => {
  const m = await miel(2000, 4000, -2450)
  assert.equal((await m.lote()).titular.toLowerCase(), m.coop)
  falla(await m.c.enviar(otro, m.k, 'aceptarLote', [1]), 'Solo el comprador acepta')
  ok(await m.c.enviar(m.comprador, m.k, 'aceptarLote', [1]))
  assert.equal((await m.lote()).titular.toLowerCase(), m.comprador)
  falla(await m.c.enviar(m.comprador, m.k, 'aceptarLote', [1]), 'El lote no tiene certificado')
  assert.equal(await m.c.leer(m.k, 'informeCoincide', [1, informe]), true)
  assert.equal(await m.c.leer(m.k, 'informeCoincide', [1, toUtf8Bytes('retocado')]), false)
})

for (const v of [[2001, 4000, -2450], [2000, 4001, -2450], [2000, 4000, -2449]]) {
  test(`miel: ${v} rechaza y no hay certificado`, async () => {
    const m = await miel(...v)
    assert.equal(Number((await m.lote()).estado), 3)
    assert.equal(BigInt((await m.lote()).titular), 0n)
    falla(await m.c.enviar(m.comprador, m.k, 'aceptarLote', [1]), 'El lote no tiene certificado')
    falla(await m.c.enviar(lab, m.k, 'emitirDictamen', [1, 1800, 2000, -2500, keccak256(informe)]), 'El lote no espera dictamen')
  })
}

async function voto() {
  const c = await Cadena.crear()
  const k = await c.desplegar('Votacion', lab)
  const gente = Array.from({ length: 5 }, crearIdentidad)
  const grupo = gente.map((g) => g.clave)
  ok(await c.enviar(lab, k, 'crearProceso', ['Pregunta', 3, huellaDe(grupo)]))
  const preparar = async (indice, opcion, id = 1, quien = gente[indice]) => {
    const base = await c.leer(k, 'baseDe', [id])
    const mensaje = await c.leer(k, 'mensajeVoto', [id, opcion, marcaDe(quien.secreto, base)])
    const p = probar({ mensaje, secreto: quien.secreto, indice, grupo, base })
    return [id, opcion, grupo, p.marca, p.c0, p.s]
  }
  return { c, k, gente, grupo, preparar, votar: async (...a) => c.enviar(otro, k, 'votar', await preparar(...a)) }
}

test('voto: todos votan una vez, se cuenta bien y no se repite', async () => {
  const v = await voto()
  for (const [i, o] of [[0, 0], [1, 2], [2, 0], [3, 1], [4, 0]]) ok(await v.votar(i, o))
  const total = await Promise.all([0, 1, 2].map((o) => v.c.leer(v.k, 'conteo', [1, o])))
  assert.deepEqual(total.map(Number), [3, 1, 1])
  falla(await v.votar(1, 0), 'Esta identidad ya voto en este proceso')
})

test('voto: la misma identidad vota en otro proceso con otra marca', async () => {
  const v = await voto()
  ok(await v.c.enviar(lab, v.k, 'crearProceso', ['Otra', 2, huellaDe(v.grupo)]))
  const a = await v.preparar(0, 0, 1), b = await v.preparar(0, 0, 2)
  assert.notEqual(a[3].x, b[3].x)
  ok(await v.c.enviar(otro, v.k, 'votar', a)); ok(await v.c.enviar(otro, v.k, 'votar', b))
})

test('voto: rechaza intrusos, cambios de opción, marca inventada y proceso cerrado', async () => {
  const v = await voto()
  falla(await v.votar(0, 0, 1, crearIdentidad()), 'Prueba invalida')
  const a = await v.preparar(0, 0)
  falla(await v.c.enviar(otro, v.k, 'votar', [1, 1, ...a.slice(2)]), 'Prueba invalida')
  falla(await v.c.enviar(otro, v.k, 'votar', [1, 0, a[2], crearIdentidad().clave, a[4], a[5]]), 'Prueba invalida')
  falla(await v.c.enviar(otro, v.k, 'votar', [1, 0, a[2], { x: 0, y: 0 }, a[4], a[5]]), 'Prueba invalida')
  falla(await v.c.enviar(otro, v.k, 'votar', [1, 0, a[2], { x: 5, y: 5 }, a[4], a[5]]), 'Punto invalido')
  falla(await v.c.enviar(otro, v.k, 'votar', [1, 0, [...a[2], crearIdentidad().clave], a[3], a[4], [...a[5], 1n]]), 'El grupo no es el del proceso')
  falla(await v.votar(0, 7), 'Esa opcion no existe')
  falla(await v.c.enviar(otro, v.k, 'cerrar', [1]), 'Solo el organizador cierra')
  ok(await v.c.enviar(lab, v.k, 'cerrar', [1]))
  falla(await v.c.enviar(otro, v.k, 'votar', a), 'El proceso no esta abierto')
})
