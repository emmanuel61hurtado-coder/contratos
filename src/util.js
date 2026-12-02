import contratos from './generado.js'

export const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
export const corto = (h) => { h = String(h); return h.length > 14 ? `${h.slice(0, 6)}…${h.slice(-4)}` : h }
export const num = (n, d = 1) => Number(n).toLocaleString('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−')
export const hora = (s) => new Date(Number(s) * 1000).toLocaleTimeString('es-CO', { hour12: false })

/** Saca del .sol el texto exacto de una función, con su comentario. */
export function codigoDe(contrato, nombre) {
  const f = contratos[contrato].fuente
  const marca = nombre === 'constructor' ? 'constructor(' : `function ${nombre}(`
  let a = f.indexOf(marca)
  let i = f.indexOf('{', a)
  let nivel = 0
  for (let k = i; k < f.length; k++) {
    if (f[k] === '{') nivel++
    if (f[k] === '}' && --nivel === 0) { i = k + 1; break }
  }
  a = f.lastIndexOf('\n', a) + 1
  const previa = f.lastIndexOf('\n', a - 2) + 1
  if (f.slice(previa, a).trim().startsWith('///')) a = previa
  return f.slice(a, i).replace(/^ {4}/gm, '')
}

const CLAVES = /\b(function|external|public|view|pure|returns?|require|emit|constructor|mapping|struct|enum|event|contract|storage|memory|calldata|if|for|while|constant|immutable|private|indexed|pragma|solidity|revert)\b/g
export const pintar = (codigo) => esc(codigo).split('\n').map((l) => {
  const p = l.indexOf('//')
  const cod = p < 0 ? l : l.slice(0, p)
  return cod.replace(CLAVES, '<b>$1</b>') + (p < 0 ? '' : `<i>${l.slice(p)}</i>`)
}).join('\n')

export const fuenteDe = (contrato) => contratos[contrato].fuente
