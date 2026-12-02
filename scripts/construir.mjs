// Compila los .sol y arma index.html: un solo archivo que se abre con doble clic.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import solc from 'solc'
import { build } from 'esbuild'

const nombres = ['CadenaFrio', 'Miel', 'Votacion']
const fuentes = Object.fromEntries(nombres.map((n) => [n, readFileSync(`contracts/${n}.sol`, 'utf8').replace(/\r\n/g, '\n')]))

const salida = JSON.parse(solc.compile(JSON.stringify({
  language: 'Solidity',
  sources: Object.fromEntries(nombres.map((n) => [`${n}.sol`, { content: fuentes[n] }])),
  settings: {
    optimizer: { enabled: true, runs: 200 },
    evmVersion: 'cancun',
    outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } },
  },
})))
const avisos = salida.errors ?? []
avisos.forEach((e) => console.log(e.formattedMessage))
if (avisos.some((e) => e.severity === 'error')) process.exit(1)

const contratos = Object.fromEntries(nombres.map((n) => {
  const c = salida.contracts[`${n}.sol`][n]
  return [n, { abi: c.abi, bytecode: '0x' + c.evm.bytecode.object, fuente: fuentes[n] }]
}))
writeFileSync('src/generado.js', `export default ${JSON.stringify(contratos)}\n`)
console.log('Contratos compilados:', nombres.join(', '))

if (existsSync('src/app.js')) {
  const r = await build({
    entryPoints: ['src/app.js'], bundle: true, minify: true, write: false,
    format: 'iife', platform: 'browser', target: 'es2022', charset: 'utf8',
    define: { global: 'globalThis' },
  })
  const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
  const css = readFileSync('src/estilos.css', 'utf8')
  const html = readFileSync('src/plantilla.html', 'utf8')
    .replace('/*CSS*/', () => css).replace('/*JS*/', () => js)
  writeFileSync('index.html', html)
  console.log('index.html listo:', Math.round(html.length / 1024), 'KB')
}
