// Firma de anillo enlazable (LSAG): demuestra "soy uno de estos" sin decir cuál.
// Todo esto ocurre en el dispositivo del votante. El secreto nunca sale de aquí.
import { bn254 } from '@noble/curves/bn254.js'
import { AbiCoder, keccak256 } from 'ethers'

const G = bn254.G1.Point.BASE
const Fn = bn254.G1.Point.Fn
const abi = AbiCoder.defaultAbiCoder()
const PUNTO = 'tuple(uint256 x, uint256 y)'

const aPar = (p) => { const { x, y } = p.toAffine(); return { x, y } }
const aPunto = (p) => bn254.G1.Point.fromAffine({ x: BigInt(p.x), y: BigInt(p.y) })
const azar = () => Fn.fromBytes(bn254.utils.randomSecretKey())
const por = (p, k) => (k === 0n ? bn254.G1.Point.ZERO : p.multiply(k))

export function crearIdentidad() {
  const secreto = azar()
  return { secreto, clave: aPar(G.multiply(secreto)) }
}

export const huellaDe = (grupo) => keccak256(abi.encode([`${PUNTO}[]`], [grupo]))
export const marcaDe = (secreto, base) => aPar(aPunto(base).multiply(secreto))

const reto = (mensaje, izq, der) =>
  Fn.create(BigInt(keccak256(abi.encode(['bytes32', PUNTO, PUNTO], [mensaje, aPar(izq), aPar(der)]))))

export function probar({ mensaje, secreto, indice, grupo, base }) {
  const H = aPunto(base)
  const marca = H.multiply(secreto)
  const n = grupo.length
  const c = Array(n)
  const s = Array(n)
  const k = azar()
  c[(indice + 1) % n] = reto(mensaje, G.multiply(k), H.multiply(k))
  for (let j = 1; j < n; j++) {
    const i = (indice + j) % n
    s[i] = azar()
    const izq = por(G, s[i]).add(por(aPunto(grupo[i]), c[i]))
    const der = por(H, s[i]).add(por(marca, c[i]))
    c[(i + 1) % n] = reto(mensaje, izq, der)
  }
  s[indice] = Fn.sub(k, Fn.mul(c[indice], secreto)) // aquí se cierra el anillo
  return { marca: aPar(marca), c0: c[0], s }
}
