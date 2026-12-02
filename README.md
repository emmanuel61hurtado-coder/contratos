# Tres contratos inteligentes

Cadena de frío, certificado de miel y votación anónima en una sola interfaz.

**Para usarla:** abre `index.html` con doble clic. No necesita billetera ni instalar nada.

- `contracts/`: los contratos en Solidity. Cada uno es independiente y se puede abrir en Remix.
- `src/`: la interfaz. `index.html` se genera a partir de aquí.
- `src/simulador.js`: el simulador de historias completas.
- `src/misiones.js`: los pasos que la persona resuelve a mano en el simulador.
- `test/`: pruebas de las reglas.

Para cambiar algo: `npm install`, luego `npm test` (compila, arma `index.html` y prueba).

La EVM es real y corre dentro de la página; la red de nodos está simulada. Código de aula, sin auditoría.
