import { Cadena, direccionDe } from '../cadena.js'
import { crearIdentidad, huellaDe, marcaDe, probar } from '../anillo.js'
import { corto, esc } from '../util.js'

const org = direccionDe('organizador'), relevo = direccionDe('relevo'), obs = direccionDe('observador')
const NOMBRES = ['Ana', 'Beto', 'Carla', 'Diego', 'Elisa']
const OPCIONES = ['Parque', 'Biblioteca', 'Ciclovía']
const PREGUNTA = '¿Qué obra hacemos primero en el barrio?'
const hex = (n) => '0x' + BigInt(n).toString(16)

const montar = async () => ({ cadena: await Cadena.crear(), elegido: 0, opcion: 0, vista: { conteo: [0, 0, 0], abierto: false, existe: false } })
const desplegar = async (c) => { c.k = await c.cadena.desplegar('Votacion', org); return c.cadena.bloques.at(-1) }
const censar = (c) => { c.gente = NOMBRES.map(crearIdentidad); c.grupo = c.gente.map((g) => g.clave) }
const abrir = (c) => c.cadena.enviar(org, c.k, 'crearProceso', [PREGUNTA, 3, huellaDe(c.grupo)])
async function preparar(c, i, opcion, id = 1, quien = c.gente[i]) {
  const base = await c.cadena.leer(c.k, 'baseDe', [id])
  const mensaje = await c.cadena.leer(c.k, 'mensajeVoto', [id, opcion, marcaDe(quien.secreto, base)])
  return probar({ mensaje, secreto: quien.secreto, indice: i, grupo: c.grupo, base })
}
const enviar = (c, opcion, p, id = 1) => c.cadena.enviar(relevo, c.k, 'votar', [id, opcion, c.grupo, p.marca, p.c0, p.s])
async function abierto() { const c = await montar(); await desplegar(c); censar(c); await abrir(c); return c }

export default {
  id: 'votacion', contrato: 'Votacion', nombre: 'Votación anónima', menu: 'Votación',
  lema: 'Demuestra que puedes votar sin decir quién eres',
  problema: 'Una votación necesita dos cosas que parecen opuestas: que nadie sepa qué votaste, y que nadie vote dos veces. Este contrato logra ambas con una prueba matemática y una marca contra la repetición.',
  analogia: 'Piensa en la tinta del dedo: muestra que alguien ya votó, pero no dice por quién. Aquí la tinta además no revela de quién es el dedo.',
  actores: [
    { nombre: 'Organizador', dir: org, rol: 'Arma el censo, abre y cierra.' },
    { nombre: 'Votantes', dir: 'sin dirección pública', rol: 'Crean su prueba en su dispositivo.' },
    { nombre: 'Observadores', dir: obs, rol: 'Recuentan sin pedir permiso.' },
  ],
  regla: 'Pertenecer al grupo de votantes. <strong>Una prueba válida por identidad y por proceso.</strong>',
  dentro: 'Prueba verificada, marca contra repetición y conteo.', fueraTexto: 'Censo y datos personales de los votantes.',
  limite: 'No resuelve la coerción ni todos los requisitos de una elección pública: alguien podría obligarte a votar frente a él. Además el conteo se ve en vivo, con grupos pequeños se puede adivinar quién votó, y este código es de aula, sin auditoría.',
  montar,
  async refrescar(c) {
    if (!c.k || !c.creado) return
    c.vista = {
      existe: true, abierto: (await c.cadena.leer(c.k, 'procesos', [1])).abierto,
      conteo: await Promise.all(OPCIONES.map(async (_, i) => Number(await c.cadena.leer(c.k, 'conteo', [1, i])))),
    }
  },
  pasos: [
    {
      titulo: 'Publicar el contrato', quien: 'Organizador', fn: 'constructor', boton: 'Publicar contrato',
      explica: 'El organizador publica las reglas de votación. Podrá abrir y cerrar procesos, pero ninguna función le permite tocar el conteo.',
      termino: ['Permiso', 'lo que cada dirección puede hacer. El organizador tiene dos; cambiar votos no es uno.'],
      ejecutar: desplegar,
    },
    {
      titulo: 'Armar el censo', quien: 'Organizador y votantes', fn: null, boton: 'Crear identidades',
      explica: 'Cada votante crea en su dispositivo un secreto y una clave pública. Entrega la clave y guarda el secreto. La lista que une nombres con claves queda fuera de la cadena.',
      termino: ['Clave pública y secreto', 'la clave es como un candado que puedes repartir; el secreto es la única llave.'],
      async ejecutar(c) { censar(c); return { consulta: true, ok: true, texto: 'Cinco identidades listas. Nada de esto tocó la cadena.', detalle: `Huella del grupo: ${corto(huellaDe(c.grupo))}` } },
    },
    {
      titulo: 'Abrir el proceso', quien: 'Organizador', fn: 'crearProceso', boton: 'Abrir votación',
      explica: `El organizador publica la pregunta, cuántas opciones hay y la huella del grupo. La pregunta es: «${PREGUNTA}»`,
      termino: ['Proceso', 'una votación concreta. Cada una tiene su propio punto base, y por eso tus marcas no se pueden relacionar entre procesos.'],
      async ejecutar(c) { const b = await abrir(c); if (b.ok) c.creado = true; return b },
    },
    {
      titulo: 'Votar con una prueba', quien: 'Votante, a través de un relevo', fn: 'votar', boton: 'Crear prueba y votar', repetible: true,
      explica: 'Elige una persona y su voto. El dispositivo arma una prueba que dice «soy uno de estos cinco». Un relevo la envía para que la dirección del votante no aparezca. Vota con varias personas.',
      termino: ['Prueba anónima', 'convence a todos de que conoces uno de los cinco secretos, sin mostrar cuál.'],
      controles: (c) => `<label class="campo" for="quien">Quién vota (solo lo sabes tú)</label><select id="quien" name="quien">${NOMBRES.map((n, i) => `<option value="${i}" ${i === c.elegido ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <fieldset class="tarjeton"><legend>${PREGUNTA}</legend>${OPCIONES.map((o, i) => `<label for="op${i}"><input type="radio" id="op${i}" name="opcion" value="${i}" ${i === c.opcion ? 'checked' : ''}><span>${o}</span></label>`).join('')}</fieldset>`,
      async ejecutar(c, f) {
        c.elegido = Number(f.get('quien')); c.opcion = Number(f.get('opcion'))
        const p = await preparar(c, c.elegido, c.opcion)
        const b = await enviar(c, c.opcion, p)
        if (b.ok) { c.prueba = p; c.ultimo = c.elegido }
        return b
      },
      nota: () => 'Prueba válida y marca nueva: el voto se contó. En el bloque aparece el relevo, no la persona.',
      notaError: (b) => b.error.includes('ya voto') ? 'Esa persona ya dejó su marca en este proceso. Elige a otra.' : '',
    },
    {
      titulo: 'Intentar votar dos veces', quien: 'Votante, a través de un relevo', fn: null, boton: 'Votar otra vez', esperaRechazo: true, libre: true,
      explica: 'La última persona que votó hace una prueba nueva y elige otra opción. La prueba es distinta, pero la marca sale igual porque depende de su secreto y del proceso.',
      termino: ['Marca contra repetición', 'un número único por persona y proceso. El contrato las anota y rechaza las repetidas.'],
      async ejecutar(c) {
        if (c.ultimo === undefined) return { consulta: true, ok: false, texto: 'Primero registra un voto en el paso 4.' }
        return enviar(c, 2, await preparar(c, c.ultimo, 2))
      },
      notaError: (b) => b.error?.includes('ya voto') ? 'La marca ya estaba anotada. El contrato supo que era repetida sin saber de quién es.' : '',
    },
    {
      titulo: 'Cerrar y recontar', quien: 'Organizador y observadores', fn: 'cerrar', boton: 'Cerrar y recontar',
      explica: 'El organizador cierra. Luego un observador suma por su cuenta los votos publicados en los bloques y los compara con el conteo del contrato.',
      termino: ['Evento', 'un aviso público que el contrato deja en el bloque. Sirve para auditar.'],
      async ejecutar(c) {
        const b = await c.cadena.enviar(org, c.k, 'cerrar', [1])
        if (b.ok) {
          const suma = [0, 0, 0]
          c.cadena.bloques.forEach((x) => x.eventos.forEach((e) => { if (e.nombre === 'VotoContado' && e.args.id === 1n) suma[Number(e.args.opcion)]++ }))
          c.recuento = suma
        }
        return b
      },
      nota: (b, c) => {
        const t = c.recuento.map((n, i) => `${OPCIONES[i]} ${n}`).join(', ')
        return `Recuento del observador: ${t}. ${c.recuento.join() === c.vista.conteo.join() ? 'Coincide con el contrato.' : 'No coincide con el contrato.'}`
      },
    },
  ],
  escena(c) {
    const { conteo, abierto, existe } = c.vista
    const total = conteo.reduce((a, b) => a + b, 0)
    const P = NOMBRES.map((_, i) => { const a = (i / 5) * 2 * Math.PI - Math.PI / 2; return [110 + 78 * Math.cos(a), 105 + 78 * Math.sin(a)] })
    return `<div class="voto-panel"><svg viewBox="0 0 220 210" class="anillo" role="img" aria-label="Anillo de cinco claves anónimas">
        <circle cx="110" cy="105" r="78" class="aro ${c.prueba ? 'cerrado' : ''}"/>
        ${P.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="20" class="nodo ${c.grupo ? 'activo' : ''}"/><text x="${x}" y="${y + 5}" text-anchor="middle">${c.grupo ? '?' : '·'}</text>`).join('')}
        <text x="110" y="100" text-anchor="middle" class="centro">${c.prueba ? 'Anillo cerrado' : c.grupo ? 'Grupo de 5' : 'Sin grupo'}</text><text x="110" y="119" text-anchor="middle" class="centro chico">${c.prueba ? 'fue uno de estos' : c.grupo ? 'claves anónimas' : ''}</text></svg>
      <div class="urna"><p class="placa ${existe ? (abierto ? 'estado-2' : 'estado-4') : 'estado-0'}">${existe ? (abierto ? 'Votación abierta' : 'Votación cerrada') : 'Sin votación'}</p>
        ${OPCIONES.map((o, i) => `<div class="fila"><span>${o}</span><span class="pista"><span style="width:${total ? (conteo[i] / total) * 100 : 0}%"></span></span><strong>${conteo[i]}</strong></div>`).join('')}
        <p class="pie">${total} de 5 votos${c.prueba ? `. Última marca: <code>${corto(hex(c.prueba.marca.x))}</code>` : ''}</p></div></div>`
  },
  fuera(c) {
    if (!c.gente) return '<p class="vacio">Aquí verás el censo: la lista privada que une nombres con claves.</p>'
    return `<div class="tabla"><table><thead><tr><th>Persona</th><th>Clave pública</th><th>Secreto</th></tr></thead><tbody>${c.gente.map((g, i) => `<tr><td>${NOMBRES[i]}</td><td><code>${corto(hex(g.clave.x))}</code></td><td>solo en su dispositivo</td></tr>`).join('')}</tbody></table></div>
      ${c.prueba ? `<details><summary>Ver la última prueba</summary><pre class="papel">${esc(JSON.stringify({ marca: corto(hex(c.prueba.marca.x)), c0: corto(hex(c.prueba.c0)), s: c.prueba.s.map((x) => corto(hex(x))) }, null, 2))}</pre><p class="pie">Cinco números <code>s</code>, uno por persona. Todos parecen azar: no se nota cuál se calculó con el secreto.</p></details>` : ''}`
  },
  simulaciones: (() => {
    const inicio = [
      { actor: 'Organizador', hace: 'publicar', texto: 'El organizador publica el contrato.', correr: desplegar },
      { actor: 'Organizador', hace: 'crearProceso', texto: 'Con el censo listo fuera de la cadena, abre la votación.', correr: async (c) => { censar(c); const b = await abrir(c); if (b.ok) c.creado = true; return b } },
    ]
    const voto = (i, opcion, texto = `Alguien del grupo prueba que pertenece y vota por «${OPCIONES[opcion]}».`) => ({ actor: 'Relevo', hace: 'votar', texto,
      correr: async (c) => { const p = await preparar(c, i, opcion); const b = await enviar(c, opcion, p); if (b.ok) c.prueba = p; return b } })
    const fin = { actor: 'Organizador', hace: 'cerrar', texto: 'El organizador cierra la votación.', correr: (c) => c.cadena.enviar(org, c.k, 'cerrar', [1]) }
    const azar = () => Math.floor(Math.random() * OPCIONES.length)
    return [
      { titulo: 'Jornada completa', dice: 'Las cinco personas votan una vez.', guion: () => [...inicio, ...[0, 2, 0, 1, 0].map((o, i) => voto(i, o)), fin] },
      { titulo: 'Doble voto', dice: 'Una persona intenta votar de nuevo con otra opción.', guion: () => [...inicio, voto(0, 0), voto(1, 1), voto(0, 2, 'La primera persona vota otra vez, ahora por «Ciclovía».'), voto(2, 1), fin] },
      { titulo: 'Trampas en el camino', dice: 'El relevo cambia un voto y un intruso quiere participar.', guion: () => [...inicio, voto(0, 0),
        { actor: 'Relevo', hace: 'votar', texto: 'Recibe un voto por «Parque» y lo envía como «Biblioteca».', correr: async (c) => enviar(c, 1, await preparar(c, 1, 0)) },
        { actor: 'Intruso', hace: 'votar', texto: 'Alguien fuera del censo arma su propia prueba.', correr: async (c) => enviar(c, 2, await preparar(c, 0, 2, 1, crearIdentidad())) },
        fin, voto(3, 0, 'Llega un voto cuando ya se cerró la votación.')] },
      { titulo: 'A tu medida', dice: 'Elige cuánta gente vota y cuántos intentan repetir. Las opciones salen al azar.',
        ajustes: [{ k: 'n', nombre: 'Votantes', min: 1, max: 5, paso: 1, v: 4, u: '' }, { k: 'r', nombre: 'Intentos de repetir', min: 0, max: 5, paso: 1, v: 1, u: '' }],
        guion: (a) => [...inicio, ...Array.from({ length: a.n }, (_, i) => voto(i, azar())), ...Array.from({ length: a.r }, (_, i) => voto(i % a.n, azar(), 'Alguien que ya votó lo intenta otra vez.')), fin] },
    ]
  })(),
  experimentos: [
    { titulo: 'Votar sin estar en el censo', pregunta: 'Un intruso crea su propia identidad y arma una prueba.',
      async correr() { const c = await abierto(); return enviar(c, 0, await preparar(c, 0, 0, 1, crearIdentidad())) },
      porque: 'Sin uno de los cinco secretos, el anillo no cierra y la prueba falla.' },
    { titulo: 'Cambiar el voto en el camino', pregunta: 'El relevo recibe un voto por «Parque» y lo envía como «Biblioteca».',
      async correr() { const c = await abierto(); return enviar(c, 1, await preparar(c, 0, 0)) },
      porque: 'La opción forma parte de la prueba. Cambiarla la invalida.' },
    { titulo: 'Inventar una marca', pregunta: 'Alguien usa su prueba con otra marca para poder repetir el voto.',
      async correr() { const c = await abierto(); const p = await preparar(c, 0, 0); return enviar(c, 0, { ...p, marca: crearIdentidad().clave }) },
      porque: 'La prueba demuestra que la marca salió del mismo secreto. No se puede escoger.' },
    { titulo: 'Votar en otro proceso', pregunta: 'La misma persona vota en un segundo proceso. ¿También se bloquea?', seAcepta: true,
      async correr() { const c = await abierto(); await abrir(c); await enviar(c, 0, await preparar(c, 0, 0)); return enviar(c, 0, await preparar(c, 0, 0, 2), 2) },
      porque: 'La regla es una vez por proceso. En cada uno la marca es distinta, y nadie puede unirlas.' },
  ],
}
export { org, relevo, censar, preparar, enviar, NOMBRES, OPCIONES, PREGUNTA }
