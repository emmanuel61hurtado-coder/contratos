// Una cadena de bloques mínima: la EVM es real, la red (nodos, mineros) está simulada.
import { createEVM } from '@ethereumjs/evm'
import { createAddressFromString, hexToBytes, bytesToHex } from '@ethereumjs/util'
import { Interface, keccak256, toUtf8Bytes, AbiCoder } from 'ethers'
import contratos from './generado.js'

// Direcciones de aula, derivadas del nombre del actor.
export const direccionDe = (nombre) => '0x' + keccak256(toUtf8Bytes('actor:' + nombre)).slice(-40)
export const interfaces = Object.fromEntries(Object.entries(contratos).map(([n, c]) => [n, new Interface(c.abi)]))

export class Cadena {
  static async crear() {
    const c = new Cadena()
    c.evm = await createEVM()
    c.bloques = []
    return c
  }

  #contexto() {
    const header = {
      number: BigInt(this.bloques.length + 1),
      timestamp: BigInt(Math.floor(Date.now() / 1000)),
      coinbase: createAddressFromString('0x' + '00'.repeat(20)),
      difficulty: 0n, prevRandao: new Uint8Array(32), gasLimit: 30_000_000n, baseFeePerGas: 0n,
      getBlobGasPrice: () => 1n,
    }
    return { header }
  }

  async #correr(de, para, data) {
    const r = await this.evm.runCall({
      caller: createAddressFromString(de),
      origin: createAddressFromString(de),
      to: para ? createAddressFromString(para) : undefined,
      data: hexToBytes(data), gasLimit: 30_000_000n, skipBalance: true, block: this.#contexto(),
    })
    // Cada transacción arranca "en frío": sin esto el gas saldría más bajo que en una red.
    await this.evm.journal.cleanup()
    this.evm.stateManager.originalStorageCache?.clear()
    return r
  }

  #motivo(valor) {
    const hex = bytesToHex(valor)
    if (hex.startsWith('0x08c379a0')) return AbiCoder.defaultAbiCoder().decode(['string'], '0x' + hex.slice(10))[0]
    return 'La EVM detuvo la ejecución'
  }

  #sellar(datos) {
    const previo = this.bloques.at(-1)?.hash ?? '0x' + '00'.repeat(32)
    const numero = this.bloques.length + 1
    const hash = keccak256(toUtf8Bytes(JSON.stringify([previo, numero, datos.de, datos.accion, datos.data, datos.ok])))
    const bloque = { ...datos, numero, previo, hash }
    this.bloques.push(bloque)
    return bloque
  }

  async desplegar(nombre, de, args = []) {
    const i = interfaces[nombre]
    const data = contratos[nombre].bytecode + i.encodeDeploy(args).slice(2)
    const r = await this.#correr(de, null, data)
    if (r.execResult.exceptionError) throw new Error(this.#motivo(r.execResult.returnValue))
    this.#sellar({ de, accion: 'desplegar', contrato: nombre, data, ok: true, gas: r.execResult.executionGasUsed, eventos: [] })
    return { nombre, direccion: r.createdAddress.toString(), i }
  }

  async enviar(de, contrato, fn, args = []) {
    const data = contrato.i.encodeFunctionData(fn, args)
    const r = await this.#correr(de, contrato.direccion, data)
    const fallo = r.execResult.exceptionError
    const eventos = fallo ? [] : (r.execResult.logs ?? []).map(([, temas, datos]) => {
      const e = contrato.i.parseLog({ topics: temas.map((t) => bytesToHex(t)), data: bytesToHex(datos) })
      return { nombre: e.name, args: e.args.toObject() }
    })
    return this.#sellar({
      de, accion: fn, contrato: contrato.nombre, data, ok: !fallo, gas: r.execResult.executionGasUsed, eventos,
      error: fallo ? this.#motivo(r.execResult.returnValue) : null,
    })
  }

  async leer(contrato, fn, args = []) {
    const r = await this.#correr('0x' + '00'.repeat(20), contrato.direccion, contrato.i.encodeFunctionData(fn, args))
    if (r.execResult.exceptionError) throw new Error(this.#motivo(r.execResult.returnValue))
    const v = contrato.i.decodeFunctionResult(fn, bytesToHex(r.execResult.returnValue))
    return v.length === 1 ? v[0] : v
  }
}
