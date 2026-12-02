// Simulador manual: la persona elige quién actúa, qué hace y con qué datos.
//   acciones: lo que se puede hacer. fuera = no toca la cadena. Las demás son transacciones reales.
//   misiones: la explicación y la tarea. valida(d, c) revisa los datos antes de enviar; rechazo = debe fallar.
import { toUtf8Bytes } from 'ethers'
import * as F from './casos/frio.js'
import * as M from './casos/miel.js'
import * as V from './casos/votacion.js'
import { huellaDe } from './anillo.js'
import { direccionDe } from './cadena.js'
import { num, corto } from './util.js'

const hecho = (texto) => ({ fuera: true, ok: true, texto })
const no = (motivo) => ({ fuera: true, ok: false, error: motivo })
const ultimo = (c) => c.cadena.bloques.at(-1)
const cent = (n) => Math.round(n * 100)
const enRango = (t) => t >= 2 && t <= 8

const temp = (nombre) => ({ k: 't', nombre, tipo: 'number', min: -20, max: 40, paso: 0.1, u: '°C' })
const numeroLote = { k: 'id', nombre: 'Número de lote', tipo: 'number', min: 1, max: 99, paso: 1, u: '' }
const lote1 = (d) => (d.id === 1 ? '' : 'En esta práctica el lote es el número 1.')

const frio = {
  actores: { Laboratorio: F.lab, Transportista: F.camion, Sonda: direccionDe('sonda'), Hospital: F.hosp },
  acciones: {
    publicar: { nombre: 'Publicar el contrato', correr: async (c, de) => { c.k = await c.cadena.desplegar('CadenaFrio', de); return ultimo(c) } },
    crearLote: { nombre: 'Crear lote', campos: [numeroLote], correr: (c, de, d) => c.cadena.enviar(de, c.k, 'crearLote', [d.id, F.camion, F.hosp, c.sonda.address]) },
    recoger: { nombre: 'Recoger lote', campos: [numeroLote], correr: (c, de, d) => c.cadena.enviar(de, c.k, 'recoger', [d.id]) },
    firmar: { nombre: 'Medir y firmar temperatura', fuera: true, campos: [temp('Temperatura medida')], correr: async (c, de, d) => {
      c.temp = d.t; c.firmada = await F.firmar(c, Math.round(d.t * 10))
      return hecho(`La sonda firmó ${num(d.t)} °C. Firma: ${corto(c.firmada[3])}`)
    } },
    registrarLectura: { nombre: 'Enviar lectura firmada', campos: [temp('Temperatura que envías')], correr: (c, de, d) =>
      c.firmada ? c.cadena.enviar(de, c.k, 'registrarLectura', [1, Math.round(d.t * 10), c.firmada[2], c.firmada[3]]) : no('Primero la sonda debe firmar una medida.') },
    recibir: { nombre: 'Recibir lote', campos: [numeroLote], correr: (c, de, d) => c.cadena.enviar(de, c.k, 'recibir', [d.id]) },
  },
  async segundo(c) {
    c.k = await c.cadena.desplegar('CadenaFrio', F.lab)
    await c.cadena.enviar(F.lab, c.k, 'crearLote', [1, F.camion, F.hosp, c.sonda.address])
    await c.cadena.enviar(F.camion, c.k, 'recoger', [1])
  },
  misiones: [
    { t: 'La idea', x: 'Una vacuna debe viajar entre 2 y 8 °C. El contrato es como un sello: si la temperatura se sale, el sello se rompe y nadie puede pegarlo otra vez. Tú harás de todos los actores.' },
    { t: 'Publica el contrato', x: 'Quien publica queda anotado como laboratorio. Desde ahí, nadie puede cambiar las reglas.', tarea: 'Elige al actor que pone las reglas y publica el contrato.', actor: 'Laboratorio', accion: 'publicar', ok: 'Nació el bloque 1. El contrato ya sabe quién es el laboratorio.' },
    { t: 'Crea el lote', x: 'Un lote es una caja de vacunas con un número. Al crearlo quedan anotados el transportista, el hospital y la sonda.', tarea: 'Crea el lote número 1.', actor: 'Laboratorio', accion: 'crearLote', valida: lote1, ok: 'El lote 1 existe. Nadie puede crear otro con ese número.' },
    { t: 'Recoge la caja', x: 'Solo el transportista nombrado en el lote puede recogerlo. Puedes probar con otro actor y ver qué te responde el contrato.', tarea: 'Recoge el lote 1.', actor: 'Transportista', accion: 'recoger', valida: lote1, ok: 'El lote está en tránsito. Ya se aceptan lecturas.' },
    { t: 'Mide y firma', x: 'La sonda mide y firma. La firma es un sello que solo ella puede poner, y se hace fuera de la cadena.', tarea: 'Haz que la sonda firme una temperatura buena, entre 2 y 8 °C. Por ejemplo, 5.', actor: 'Sonda', accion: 'firmar', valida: (d) => (enRango(d.t) ? '' : 'Esa temperatura está fuera de rango. Por ahora usa una entre 2 y 8.'), ok: 'La firma está lista, pero la cadena todavía no sabe nada. Falta enviarla.' },
    { t: 'Envía la lectura', x: 'El transportista lleva el dato y la firma al contrato. El contrato comprueba que firmó la sonda y que el dato es el mismo.', tarea: 'Envía exactamente la misma temperatura que firmó la sonda.', actor: 'Transportista', accion: 'registrarLectura', valida: (d, c) => (Math.round(d.t * 10) === c.firmada?.[1] ? '' : 'No es la temperatura que firmó la sonda. Envía la misma.'), ok: 'Firma correcta y temperatura en rango: mira el punto dentro de la franja verde.' },
    { t: 'Prepara una trampa', x: 'Ahora la caja se calentó. La sonda es honesta y firma lo que ve.', tarea: 'Haz que la sonda firme una temperatura mala, mayor que 8 °C. Por ejemplo, 12.', actor: 'Sonda', accion: 'firmar', valida: (d) => (d.t > 8 ? '' : 'Necesitamos una mayor que 8.'), ok: 'La sonda firmó la verdad. Ahora te toca hacer trampa.' },
    { t: 'Haz la trampa', x: 'El transportista quiere ocultar el calor y cambia el número, usando la misma firma.', tarea: 'Envía una temperatura buena, entre 2 y 8, aunque la sonda firmó otra.', actor: 'Transportista', accion: 'registrarLectura', rechazo: true, valida: (d) => (enRango(d.t) ? '' : 'Para la trampa, escribe una temperatura entre 2 y 8.'), ok: 'La firma cubre el número. Al cambiarlo, dejó de ser de la sonda y nada se guardó.' },
    { t: 'Firma otra buena', x: 'Supongamos que el transportista revisó el equipo y la caja está bien.', tarea: 'Haz que la sonda firme otra temperatura entre 2 y 8 °C.', actor: 'Sonda', accion: 'firmar', valida: (d) => (enRango(d.t) ? '' : 'Usa una entre 2 y 8.'), ok: 'Firma lista.' },
    { t: 'Envíala bien', x: 'Esta vez sin trampa.', tarea: 'Envía la misma temperatura que firmó la sonda.', actor: 'Transportista', accion: 'registrarLectura', valida: (d, c) => (Math.round(d.t * 10) === c.firmada?.[1] ? '' : 'Envía la misma que firmó la sonda.'), ok: 'Segunda lectura guardada.' },
    { t: 'Recibe en el hospital', x: 'El contrato mira el estado y las lecturas. No le pregunta su opinión a nadie.', tarea: 'Recibe el lote 1.', actor: 'Hospital', accion: 'recibir', valida: lote1, ok: 'Todas las lecturas guardadas cumplieron, así que el hospital recibió el lote.' },
    { t: 'Segundo viaje: se calienta', segundo: true, x: 'Empieza otro viaje. Ya dejé el contrato publicado y el lote 1 en tránsito, porque eso ya lo sabes hacer.', tarea: 'Haz que la sonda firme una temperatura mayor que 8 °C.', actor: 'Sonda', accion: 'firmar', valida: (d) => (d.t > 8 ? '' : 'Necesitamos una mayor que 8.'), ok: 'La sonda firmó una temperatura mala.' },
    { t: 'Envía la lectura mala', x: 'La lectura es auténtica. El contrato la acepta y después aplica la regla.', tarea: 'Envía la misma temperatura que firmó la sonda.', actor: 'Transportista', accion: 'registrarLectura', valida: (d, c) => (Math.round(d.t * 10) === c.firmada?.[1] ? '' : 'Envía la misma que firmó la sonda.'), ok: 'Aceptada y guardada, pero el lote entró en cuarentena. Ninguna función lo saca de ahí.' },
    { t: 'Intenta recibirlo', x: 'El hospital quiere el lote dañado.', tarea: 'Intenta recibir el lote 1.', actor: 'Hospital', accion: 'recibir', rechazo: true, valida: lote1, ok: 'El contrato protegió a los pacientes.' },
    { t: 'Lo lograste', x: 'El contrato revisa quién firmó y si el dato está entre 2 y 8 °C. No puede saber si la sonda estaba bien ubicada ni obligar a enviar una lectura que alguien calló.' },
  ],
}

const medidas = Object.entries(M.MEDIDAS).map(([k, x]) => ({ k, nombre: x.nombre, tipo: 'number', min: -60, max: 100, paso: 0.1, u: x.unidad }))
const cumple = (d) => Object.entries(M.MEDIDAS).every(([k, x]) => d[k] <= x.limite)
const invalida = (d) => (d.humedad < 0 || d.hmf < 0 ? 'La humedad y el HMF no pueden ser negativos.' : '')
const buena = (d) => invalida(d) || (cumple(d) ? '' : 'Alguna medida no cumple. Revisa los límites: 20, 40 y −24,5.')
const sinHuella = 'Primero el laboratorio debe sellar el informe.'

const miel = {
  actores: { Administrador: M.admin, Cooperativa: M.coop, Laboratorio: M.lab, Comprador: M.comp },
  acciones: {
    publicar: { nombre: 'Publicar el contrato', correr: async (c, de) => { c.k = await c.cadena.desplegar('Miel', de, [M.lab]); return ultimo(c) } },
    registrarLote: { nombre: 'Registrar lote', campos: [numeroLote], correr: (c, de, d) => c.cadena.enviar(de, c.k, 'registrarLote', [d.id, M.comp]) },
    sellar: { nombre: 'Medir y sellar el informe', fuera: true, campos: medidas, correr: async (c, de, d) => {
      c.m = { ...d }; c.informe = M.informeDe(d); c.sello = M.huella(c.informe)
      return hecho(`Informe guardado en el laboratorio. Su huella es ${corto(c.sello)}`)
    } },
    emitirDictamen: { nombre: 'Emitir dictamen', campos: medidas, correr: async (c, de, d) => {
      if (!c.sello) return no(sinHuella)
      const b = await c.cadena.enviar(de, c.k, 'emitirDictamen', [1, cent(d.humedad), cent(d.hmf), cent(d.delta), c.sello])
      if (b.ok) c.medido = { ...d }
      return b
    } },
    aceptarLote: { nombre: 'Aceptar lote', campos: [numeroLote], correr: (c, de, d) => c.cadena.enviar(de, c.k, 'aceptarLote', [d.id]) },
    comparar: { nombre: 'Comparar informe con la huella', fuera: true, campos: [{ k: 'informe', nombre: 'Informe recibido', tipo: 'textarea', inicial: (c) => c.informe ?? '' }], correr: async (c, de, d) => {
      c.igual = await c.cadena.leer(c.k, 'informeCoincide', [1, toUtf8Bytes(d.informe.replace(/\r\n/g, '\n'))])
      return hecho(c.igual ? 'Coincide: es el informe original.' : 'No coincide: alguien cambió el informe.')
    } },
  },
  async segundo(c) {
    c.k = await c.cadena.desplegar('Miel', M.admin, [M.lab])
    await c.cadena.enviar(M.coop, c.k, 'registrarLote', [1, M.comp])
  },
  misiones: [
    { t: 'La idea', x: 'La miel presenta un examen con tres preguntas obligatorias: humedad hasta 20 %, HMF hasta 40 mg/kg y delta de carbono de −24,5 ‰ o menos. Si falla una, no hay certificado. Tú harás de todos los actores.' },
    { t: 'Publica el contrato', x: 'Al publicar queda fijo qué laboratorio puede dictaminar. Lo hace un administrador, para que la cooperativa no elija a su evaluador.', tarea: 'Elige al actor neutral y publica el contrato.', actor: 'Administrador', accion: 'publicar', ok: 'El laboratorio quedó escrito para siempre.' },
    { t: 'Registra la miel', x: 'La cooperativa inscribe su lote y nombra al comprador.', tarea: 'Registra el lote número 1.', actor: 'Cooperativa', accion: 'registrarLote', valida: lote1, ok: 'El lote espera dictamen. Todavía no hay certificado.' },
    { t: 'Mide y sella el informe', x: 'El laboratorio mide y guarda su informe completo fuera de la cadena. Solo su huella viajará al contrato. Ojo: −25,6 aprueba y −20 no.', tarea: 'Escribe tres medidas que aprueben. Por ejemplo: 18, 12 y −25,6.', actor: 'Laboratorio', accion: 'sellar', valida: buena, ok: 'La huella es un resumen: si cambia una letra del informe, cambia toda.' },
    { t: 'Trampa: la cooperativa se califica', x: 'La cooperativa quiere emitir su propio dictamen, con números perfectos.', tarea: 'Haz que la cooperativa emita un dictamen que apruebe.', actor: 'Cooperativa', accion: 'emitirDictamen', rechazo: true, valida: buena, ok: 'Solo el laboratorio fijado al publicar puede hacerlo.' },
    { t: 'Emite el dictamen', x: 'Ahora sí, quien debe. Los números se guardan por cien, porque el contrato no usa decimales: 18,2 viaja como 1820.', tarea: 'Emite el dictamen con las mismas medidas que sellaste.', actor: 'Laboratorio', accion: 'emitirDictamen', valida: (d, c) => (Object.keys(M.MEDIDAS).every((k) => d[k] === c.m[k]) ? '' : `Usa las del informe: ${num(c.m.humedad)}, ${num(c.m.hmf)} y ${num(c.m.delta)}.`), ok: 'Las tres cumplen: nació el certificado, a nombre de la cooperativa.' },
    { t: 'Acepta la compra', x: 'El comprador acepta y el certificado cambia de dueño.', tarea: 'Acepta el lote 1.', actor: 'Comprador', accion: 'aceptarLote', valida: lote1, ok: 'El certificado ahora es del comprador.' },
    { t: 'Comprueba el informe', x: 'El comprador recibió el informe por correo. Puede saber si es el original.', tarea: 'Compara el informe sin cambiarle nada.', actor: 'Comprador', accion: 'comparar', valida: (d, c) => (d.informe.replace(/\r\n/g, '\n') === c.informe ? '' : 'Cambiaste algo. Déjalo como estaba; ya lo cambiarás después.'), ok: 'La huella de ese texto es igual a la guardada.' },
    { t: 'Falsifica el informe', x: 'Ahora cambia algo, aunque sea un número.', tarea: 'Modifica el texto del informe y compáralo otra vez.', actor: 'Comprador', accion: 'comparar', valida: (d, c) => (d.informe.replace(/\r\n/g, '\n') !== c.informe ? '' : 'Todavía está igual. Cambia al menos una letra.'), ok: 'Un solo cambio y la huella ya no coincide: la falsificación se nota.' },
    { t: 'Segundo lote: miel con jarabe', segundo: true, x: 'Otro lote. Ya dejé el contrato publicado y el lote 1 registrado. Esta miel tiene azúcar agregada.', tarea: 'Sella un informe con humedad y HMF buenos, pero con delta mayor que −24,5. Por ejemplo, −20.', actor: 'Laboratorio', accion: 'sellar', valida: (d) => invalida(d) || (d.humedad <= 20 && d.hmf <= 40 && d.delta > -24.5 ? '' : 'Humedad hasta 20, HMF hasta 40 y delta mayor que −24,5.'), ok: 'Informe sellado.' },
    { t: 'Emite el dictamen malo', x: 'El contrato acepta la transacción, porque el laboratorio dice la verdad. El resultado es otra cosa.', tarea: 'Emite el dictamen con las mismas medidas.', actor: 'Laboratorio', accion: 'emitirDictamen', valida: (d, c) => (Object.keys(M.MEDIDAS).every((k) => d[k] === c.m[k]) ? '' : `Usa las del informe: ${num(c.m.humedad)}, ${num(c.m.hmf)} y ${num(c.m.delta)}.`), ok: 'El dictamen quedó guardado y el lote está «Rechazado». Dos buenas no compensan una mala.' },
    { t: 'Trampa: repetir el examen', x: 'Piden al laboratorio un segundo dictamen, ahora con buenos números.', tarea: 'Emite otro dictamen que apruebe.', actor: 'Laboratorio', accion: 'emitirDictamen', rechazo: true, valida: buena, ok: 'Cada lote recibe un solo dictamen.' },
    { t: 'Intenta comprarla', x: 'El comprador quiere aceptarla de todos modos.', tarea: 'Intenta aceptar el lote 1.', actor: 'Comprador', accion: 'aceptarLote', rechazo: true, valida: lote1, ok: 'Sin certificado no hay entrega.' },
    { t: 'Lo lograste', x: 'El contrato exige las tres medidas a la vez y un solo dictamen del laboratorio fijado. No puede saber si la muestra salió de ese lote.' },
  ],
}

const persona = { k: 'quien', nombre: 'Quién vota', tipo: 'select', opciones: V.NOMBRES }
const opcion = (nombre) => ({ k: 'op', nombre, tipo: 'select', opciones: V.OPCIONES })
const es = (n) => (d) => (d.quien === n ? '' : `Esta vez vota ${V.NOMBRES[n]}.`)
const igual = (d, c) => (d.op === c.lista?.op ? '' : 'Entrega la misma opción que va en la prueba.')

const votacion = {
  actores: { Organizador: V.org, Votante: direccionDe('votante'), Relevo: V.relevo },
  acciones: {
    publicar: { nombre: 'Publicar el contrato', correr: async (c, de) => { c.k = await c.cadena.desplegar('Votacion', de); return ultimo(c) } },
    censo: { nombre: 'Armar el censo', fuera: true, correr: async (c) => { V.censar(c); return hecho(`Cinco claves listas. Huella del grupo: ${corto(huellaDe(c.grupo))}`) } },
    crearProceso: { nombre: 'Abrir votación', campos: [{ k: 'pregunta', nombre: 'Pregunta', tipo: 'text', inicial: () => V.PREGUNTA }], correr: async (c, de, d) => {
      if (!c.grupo) return no('Primero hay que armar el censo.')
      const b = await c.cadena.enviar(de, c.k, 'crearProceso', [d.pregunta, 3, huellaDe(c.grupo)])
      if (b.ok) c.creado = true
      return b
    } },
    prueba: { nombre: 'Armar prueba anónima', fuera: true, campos: [persona, opcion('Su voto')], correr: async (c, de, d) => {
      c.lista = { p: await V.preparar(c, d.quien, d.op), op: d.op }
      return hecho(`Prueba lista en el dispositivo. Marca: ${corto('0x' + c.lista.p.marca.x.toString(16))}`)
    } },
    votar: { nombre: 'Entregar voto', campos: [opcion('Opción que entregas')], correr: async (c, de, d) => {
      if (!c.lista) return no('Primero el votante debe armar su prueba.')
      const p = c.lista.p
      const b = await c.cadena.enviar(de, c.k, 'votar', [1, d.op, c.grupo, p.marca, p.c0, p.s])
      if (b.ok) c.prueba = p
      return b
    } },
    cerrar: { nombre: 'Cerrar votación', correr: (c, de) => c.cadena.enviar(de, c.k, 'cerrar', [1]) },
  },
  misiones: [
    { t: 'La idea', x: 'Quieres demostrar que puedes votar sin decir quién eres, y que nadie vote dos veces. Es como la tinta en el dedo, pero sin saber de quién es el dedo. Tú harás de todos.' },
    { t: 'Publica el contrato', x: 'El organizador publica las reglas. Podrá abrir y cerrar, pero ninguna función le deja tocar el conteo.', tarea: 'Publica el contrato.', actor: 'Organizador', accion: 'publicar', ok: 'Las reglas ya son públicas.' },
    { t: 'Arma el censo', x: 'Cada persona crea un secreto, que guarda, y una clave, que entrega. La lista con nombres queda fuera de la cadena.', tarea: 'Reúne las claves de las cinco personas.', actor: 'Organizador', accion: 'censo', ok: 'El anillo tiene cinco claves anónimas. La cadena no se enteró.' },
    { t: 'Abre la votación', x: 'Se publica la pregunta y la huella del grupo. Puedes cambiar la pregunta.', tarea: 'Abre la votación.', actor: 'Organizador', accion: 'crearProceso', valida: (d) => (d.pregunta.trim() ? '' : 'Escribe una pregunta.'), ok: 'La votación está abierta con tres opciones: Parque, Biblioteca y Ciclovía.' },
    { t: 'Ana arma su prueba', x: 'La prueba dice «soy uno de estos cinco» sin mostrar cuál. Se arma en el dispositivo de Ana.', tarea: 'Arma la prueba de Ana, con un voto por Parque.', actor: 'Votante', accion: 'prueba', valida: (d) => es(0)(d) || (d.op === 0 ? '' : 'Ana vota por Parque.'), ok: 'La prueba está lista, pero aún no se ha contado.' },
    { t: 'Entrega el voto de Ana', x: 'El relevo es como un cartero: lleva el voto para que no se vea la dirección de Ana.', tarea: 'Entrega el voto, con la misma opción.', actor: 'Relevo', accion: 'votar', valida: igual, ok: 'El anillo cerró: fue uno de los cinco, no se sabe quién. El contrato anotó su marca y contó el voto.' },
    { t: 'Beto arma su prueba', x: 'Le toca a otra persona.', tarea: 'Arma la prueba de Beto, con un voto por Biblioteca.', actor: 'Votante', accion: 'prueba', valida: (d) => es(1)(d) || (d.op === 1 ? '' : 'Beto vota por Biblioteca.'), ok: 'Su marca es distinta a la de Ana.' },
    { t: 'Trampa: cambia el voto', x: 'El relevo quiere que gane Parque y cambia la opción en el camino.', tarea: 'Entrega el voto de Beto, pero con otra opción.', actor: 'Relevo', accion: 'votar', rechazo: true, valida: (d, c) => (d.op !== c.lista?.op ? '' : 'Para la trampa, elige una opción distinta de la que va en la prueba.'), ok: 'La opción va dentro de la prueba. Cambiarla la daña.' },
    { t: 'Entrégalo bien', x: 'El voto de Beto sigue sin contarse, porque lo rechazado no cambia nada.', tarea: 'Entrega el voto de Beto con su opción real.', actor: 'Relevo', accion: 'votar', valida: igual, ok: 'Ahora sí se contó.' },
    { t: 'Trampa: Ana repite', x: 'Ana quiere votar otra vez y arma una prueba nueva, con otra opción.', tarea: 'Arma otra prueba de Ana, con un voto por Ciclovía.', actor: 'Votante', accion: 'prueba', valida: (d) => es(0)(d) || (d.op === 2 ? '' : 'Esta vez Ana elige Ciclovía.'), ok: 'La prueba es nueva, pero su marca salió igual que antes.' },
    { t: 'Entrega el voto repetido', x: 'El contrato compara la marca con las que ya anotó.', tarea: 'Entrega ese voto.', actor: 'Relevo', accion: 'votar', rechazo: true, valida: igual, ok: 'Reconoció la marca repetida sin saber que era de Ana.' },
    { t: 'Carla arma su prueba', x: 'Carla se demora en decidir. Su prueba es válida.', tarea: 'Arma la prueba de Carla, con la opción que quieras.', actor: 'Votante', accion: 'prueba', valida: es(2), ok: 'Prueba lista. Pero se acaba el tiempo.' },
    { t: 'Cierra la votación', x: 'Puedes probar primero con otro actor y ver qué responde el contrato.', tarea: 'Cierra la votación.', actor: 'Organizador', accion: 'cerrar', ok: 'Quedó cerrada: 1 voto por Parque y 1 por Biblioteca.' },
    { t: 'El voto tarde', x: 'El relevo llega con el voto de Carla después del cierre.', tarea: 'Entrega el voto de Carla.', actor: 'Relevo', accion: 'votar', rechazo: true, valida: igual, ok: 'Con el proceso cerrado no entra ningún voto.' },
    { t: 'Lo lograste', x: 'El contrato revisa que la prueba sea válida y que la marca sea nueva. No puede evitar que alguien obligue a otro a votar.' },
  ],
}

// Acciones en las que el propio contrato rechaza al actor equivocado: ahí sí se envía, para ver la respuesta real.
export const CON_PERMISO = new Set(['crearLote', 'recoger', 'recibir', 'emitirDictamen', 'aceptarLote', 'crearProceso', 'cerrar'])
export default { frio, miel, votacion }
