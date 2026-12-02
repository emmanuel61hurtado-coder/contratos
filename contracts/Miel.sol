// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Certificado de miel
/// @notice El laboratorio entrega tres medidas; el contrato decide y emite el certificado.
contract Miel {
    enum Estado { Inexistente, Registrado, Aprobado, Rechazado, Entregado }

    struct Lote {
        address cooperativa;
        address comprador;
        address titular;       // dueño del certificado; vacío si no hay
        Estado estado;
        uint16 humedad;        // centésimas de %:      18,50 es 1850
        uint16 hmf;            // centésimas de mg/kg:  25,00 es 2500
        int16 delta;           // centésimas por mil:  -25,60 es -2560
        bytes32 huellaInforme; // huella del informe completo, que queda fuera
    }

    uint16 public constant HUMEDAD_MAX = 2000; // 20 %
    uint16 public constant HMF_MAX = 4000;     // 40 mg/kg
    int16 public constant DELTA_MAX = -2450;   // -24,5 por mil

    address public immutable laboratorio;
    mapping(uint256 => Lote) public lotes;

    event LoteRegistrado(uint256 indexed id, address cooperativa, address comprador);
    event DictamenEmitido(uint256 indexed id, bool aprobado, uint16 humedad, uint16 hmf, int16 delta, bytes32 huellaInforme);
    event CertificadoEmitido(uint256 indexed id, address titular);
    event CertificadoTransferido(uint256 indexed id, address de, address para);

    constructor(address laboratorio_) {
        require(laboratorio_ != address(0), "Falta el laboratorio");
        laboratorio = laboratorio_; // queda fijo: la cooperativa no elige a su evaluador
    }

    function registrarLote(uint256 id, address comprador) external {
        require(lotes[id].estado == Estado.Inexistente, "Ese lote ya existe");
        require(comprador != address(0), "Falta el comprador");
        Lote storage lote = lotes[id];
        lote.cooperativa = msg.sender;
        lote.comprador = comprador;
        lote.estado = Estado.Registrado;
        emit LoteRegistrado(id, msg.sender, comprador);
    }

    function emitirDictamen(uint256 id, uint16 humedad, uint16 hmf, int16 delta, bytes32 huellaInforme) external {
        require(msg.sender == laboratorio, "Solo el laboratorio dictamina");
        Lote storage lote = lotes[id];
        require(lote.estado == Estado.Registrado, "El lote no espera dictamen");
        require(humedad <= 10000, "Humedad imposible");
        require(huellaInforme != bytes32(0), "Falta la huella del informe");

        lote.humedad = humedad;
        lote.hmf = hmf;
        lote.delta = delta;
        lote.huellaInforme = huellaInforme;

        bool aprobado = cumple(humedad, hmf, delta);
        lote.estado = aprobado ? Estado.Aprobado : Estado.Rechazado;
        emit DictamenEmitido(id, aprobado, humedad, hmf, delta, huellaInforme);

        if (aprobado) {
            lote.titular = lote.cooperativa;
            emit CertificadoEmitido(id, lote.cooperativa);
        }
    }

    /// La regla completa: deben cumplirse las tres condiciones a la vez.
    function cumple(uint16 humedad, uint16 hmf, int16 delta) public pure returns (bool) {
        return humedad <= HUMEDAD_MAX && hmf <= HMF_MAX && delta <= DELTA_MAX;
    }

    function aceptarLote(uint256 id) external {
        Lote storage lote = lotes[id];
        require(msg.sender == lote.comprador, "Solo el comprador acepta");
        require(lote.estado == Estado.Aprobado, "El lote no tiene certificado");
        lote.titular = msg.sender;
        lote.estado = Estado.Entregado;
        emit CertificadoTransferido(id, lote.cooperativa, msg.sender);
    }

    /// Cualquiera compara el informe que recibió con la huella guardada.
    function informeCoincide(uint256 id, bytes calldata informe) external view returns (bool) {
        return lotes[id].huellaInforme != bytes32(0) && keccak256(informe) == lotes[id].huellaInforme;
    }
}
