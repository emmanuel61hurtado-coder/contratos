// Lecciones del simulador. Cada tarjeta puede:
//   h: cargar una historia · acc: cuántas acciones corre · pide: respuesta correcta a "¿acepta o rechaza?"
//   foco: qué parte de la pantalla se resalta · ok: qué se explica después de la acción
const PANTALLA = {
  t: 'Cómo leer la pantalla', foco: '.flujo',
  x: 'A la izquierda está quién actúa. En el centro viaja su orden. A la derecha está el contrato: verde si acepta, rojo si rechaza.',
}

export default {
  frio: [
    { t: 'La idea', h: 0, x: 'Una vacuna debe viajar entre 2 y 8 °C. El contrato es como un sello de seguridad: si la temperatura se sale, el sello se rompe y nadie puede pegarlo otra vez.' },
    { t: 'Quiénes participan', foco: '.sim-actores', x: 'El laboratorio crea el lote. El transportista lo lleva. La sonda mide y firma. El hospital recibe, solo si la regla lo permite.' },
    PANTALLA,
    { t: 'Publicar las reglas', acc: 1, x: 'El laboratorio sube el contrato a la cadena.', ok: 'Las reglas ya son públicas y nadie puede editarlas. El contrato anotó quién es el laboratorio.' },
    { t: 'Crear y recoger', acc: 2, x: 'El laboratorio registra el lote 1 y el transportista lo recoge.', ok: 'El lote está en tránsito. Desde ahora el contrato acepta lecturas.' },
    { t: 'La primera lectura', acc: 1, foco: '.sim-escena', x: 'La sonda mide 4,8 °C y firma el dato. La firma es un sello que solo ella puede poner.', ok: 'El contrato comprobó que firmó la sonda del lote y guardó la lectura. El punto cayó dentro de la franja verde.' },
    { t: 'Llegar al hospital', acc: 5, pide: 'si', x: 'Faltan cuatro lecturas, todas entre 2 y 8 °C. Después el hospital intenta recibir el lote.', ok: 'Todas las lecturas cumplieron, así que el hospital recibió el lote.' },
    { t: 'Se daña el refrigerador', h: 1, acc: 8, foco: '.sim-escena', x: 'Otro viaje. Ahora la caja se calienta poco a poco. Mira la gráfica hasta que una lectura pase de 8 °C.', ok: 'Llegó a 8,6 °C. La lectura es auténtica, pero está fuera de rango: el lote entró en cuarentena.' },
    { t: 'El hospital lo intenta', acc: 1, pide: 'no', x: 'El lote está en cuarentena y el hospital quiere recibirlo.', ok: 'De la cuarentena no se sale: ninguna función del contrato lo permite.' },
    { t: 'La trampa', h: 2, pre: 4, acc: 1, pide: 'no', x: 'La sonda firmó 12 °C. El transportista borra el 12, escribe 5 y lo envía con la misma firma.', ok: 'La firma cubre el número. Al cambiarlo, deja de corresponder a la sonda.' },
    { t: 'Lo que debes recordar', x: 'El contrato revisa dos cosas: quién firmó y si el dato está entre 2 y 8 °C. No puede saber si la sonda estaba bien ubicada.', fin: 'Prueba temperatura 5 con variación 0, y luego temperatura 10.' },
  ],
  miel: [
    { t: 'La idea', h: 0, x: 'La miel presenta un examen con tres preguntas obligatorias. Si falla una, no hay certificado. El laboratorio mide, pero la nota la pone el contrato.' },
    { t: 'Quiénes participan', foco: '.sim-actores', x: 'Un administrador publica el contrato y fija el laboratorio. La cooperativa registra su miel. El laboratorio mide. El comprador acepta el lote.' },
    PANTALLA,
    { t: 'Las tres medidas', foco: '.sim-escena', x: 'Humedad hasta 20 %, HMF hasta 40 mg/kg y delta de carbono de −24,5 ‰ o menos. Ojo con el negativo: −25 aprueba y −20 no. La zona verde es la que aprueba.' },
    { t: 'Publicar y registrar', acc: 2, x: 'Se publica el contrato con el laboratorio ya fijo, y la cooperativa registra el lote 1.', ok: 'El lote espera dictamen. La cooperativa no pudo escoger a su evaluador.' },
    { t: 'El dictamen', acc: 1, pide: 'si', foco: '.sim-escena', x: 'El laboratorio envía 18,2 % de humedad, 12 mg/kg de HMF y −25,6 ‰ de delta. ¿Aceptará el contrato este dictamen?', ok: 'Las tres cumplen: nació el certificado. El informe completo queda fuera de la cadena; adentro solo entra su huella, que cambia si alguien toca una letra.' },
    { t: 'La compra', acc: 1, pide: 'si', x: 'El comprador intenta aceptar el lote certificado.', ok: 'El certificado pasó de la cooperativa al comprador.' },
    { t: 'Miel con jarabe', h: 1, acc: 3, foco: '.sim-escena', x: 'Otro lote. La humedad y el HMF están bien, pero el delta sale en −19,5 ‰, lo que puede indicar azúcar agregada.', ok: 'El dictamen del laboratorio quedó guardado, pero el resultado es «Rechazado». Dos medidas buenas no compensan una mala.' },
    { t: 'El comprador lo intenta', acc: 1, pide: 'no', x: 'El comprador quiere aceptar la miel con jarabe.', ok: 'Sin certificado no hay entrega.' },
    { t: 'Ponerse la nota', h: 2, pre: 2, acc: 1, pide: 'no', x: 'La cooperativa envía su propio dictamen perfecto.', ok: 'Solo el laboratorio fijado al publicar puede dictaminar.' },
    { t: 'Repetir el examen', pre: 1, acc: 1, pide: 'no', x: 'Este lote salió con 23 % de humedad y quedó rechazado. Ahora piden un segundo dictamen, con buenos números.', ok: 'Cada lote recibe un solo dictamen.' },
    { t: 'Lo que debes recordar', x: 'El contrato exige las tres medidas a la vez y un solo dictamen del laboratorio acordado. No puede saber si la muestra salió de ese lote.', fin: 'Sube solo la humedad a 23 y mira qué pasa.' },
  ],
  votacion: [
    { t: 'La idea', h: 0, x: 'Quieres demostrar que puedes votar sin decir quién eres, y que nadie vote dos veces. Es como la tinta en el dedo, pero sin saber de quién es el dedo.' },
    { t: 'Quiénes participan', foco: '.sim-actores', x: 'El organizador abre y cierra. El votante crea su prueba en su dispositivo. El relevo la lleva, como un cartero: por eso ves al relevo y no al votante.' },
    PANTALLA,
    { t: 'Secreto y clave', foco: '.sim-escena', x: 'Cada persona crea un secreto, que guarda, y una clave, que entrega. La lista con los nombres queda fuera de la cadena.' },
    { t: 'Abrir la votación', acc: 2, foco: '.sim-escena', x: 'El organizador publica el contrato y abre el proceso con la huella del grupo.', ok: 'El anillo muestra cinco claves anónimas. El contrato no conoce ningún nombre.' },
    { t: 'Un voto', acc: 1, pide: 'si', foco: '.sim-escena', x: 'Alguien del grupo prueba que conoce uno de los cinco secretos, sin mostrar cuál, y vota.', ok: 'El anillo cerró: fue uno de estos cinco, pero no se sabe quién. El contrato anotó su marca y sumó el voto.' },
    { t: 'Los demás votan', acc: 5, foco: '.sim-escena', x: 'Votan las otras cuatro personas y el organizador cierra.', ok: 'Cinco pruebas, cinco marcas distintas y cinco votos contados.' },
    { t: 'Votar dos veces', h: 1, pre: 4, acc: 1, pide: 'no', x: 'Otra votación. Ya votaron dos personas, y la primera vuelve a intentarlo con otra opción.', ok: 'Su marca sale siempre igual en este proceso. El contrato la reconoció sin saber de quién es.' },
    { t: 'Cambiar el voto', h: 2, pre: 3, acc: 1, pide: 'no', x: 'El relevo recibe un voto por «Parque» y lo envía como «Biblioteca».', ok: 'La opción va dentro de la prueba. Cambiarla la daña.' },
    { t: 'El intruso', acc: 1, pide: 'no', x: 'Alguien que no está en el censo arma su propia prueba.', ok: 'No conoce ninguno de los cinco secretos, así que el anillo no cierra.' },
    { t: 'El voto tarde', pre: 1, acc: 1, pide: 'no', x: 'El organizador ya cerró la votación y llega un voto válido.', ok: 'Con el proceso cerrado no entra ningún voto.' },
    { t: 'Lo que debes recordar', x: 'El contrato revisa que la prueba sea válida y que la marca sea nueva. No puede evitar que alguien obligue a otro a votar.', fin: 'Pon 5 votantes y 2 intentos de repetir.' },
  ],
}
