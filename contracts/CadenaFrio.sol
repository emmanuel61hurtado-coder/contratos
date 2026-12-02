// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Cadena de frío
/// @notice Un lote solo se entrega si todas sus lecturas firmadas están entre 2 y 8 °C.
contract CadenaFrio {
    enum Estado { Inexistente, Creado, EnTransito, Cuarentena, Entregado }

    struct Lote {
        address transportista;
        address hospital;
        address sonda;
        Estado estado;
    }

    struct Lectura {
        int16 decimas;   // 5,4 °C se guarda como 54: Solidity no usa decimales
        uint64 momento;  // hora de la lectura, en segundos
    }

    int16 public constant MINIMO = 20; // 2,0 °C
    int16 public constant MAXIMO = 80; // 8,0 °C

    address public immutable laboratorio;
    mapping(uint256 => Lote) public lotes;
    mapping(uint256 => Lectura[]) private lecturas;

    event LoteCreado(uint256 indexed id, address transportista, address hospital, address sonda);
    event LoteRecogido(uint256 indexed id);
    event LecturaRegistrada(uint256 indexed id, uint256 numero, int16 decimas, uint64 momento);
    event LoteEnCuarentena(uint256 indexed id, int16 decimas);
    event LoteEntregado(uint256 indexed id);

    constructor() {
        laboratorio = msg.sender;
    }

    function crearLote(uint256 id, address transportista, address hospital, address sonda) external {
        require(msg.sender == laboratorio, "Solo el laboratorio crea lotes");
        require(lotes[id].estado == Estado.Inexistente, "Ese lote ya existe");
        require(transportista != address(0) && hospital != address(0) && sonda != address(0), "Falta un actor");
        lotes[id] = Lote(transportista, hospital, sonda, Estado.Creado);
        emit LoteCreado(id, transportista, hospital, sonda);
    }

    function recoger(uint256 id) external {
        Lote storage lote = lotes[id];
        require(msg.sender == lote.transportista, "Solo el transportista recoge");
        require(lote.estado == Estado.Creado, "El lote no esta listo para recoger");
        lote.estado = Estado.EnTransito;
        emit LoteRecogido(id);
    }

    /// Cualquiera puede enviar la lectura: lo que importa es quién la firmó.
    function registrarLectura(uint256 id, int16 decimas, uint64 momento, bytes calldata firma) external {
        Lote storage lote = lotes[id];
        require(lote.estado == Estado.EnTransito, "El lote no esta en transito");

        uint256 numero = lecturas[id].length; // evita repetir una lectura vieja
        bytes32 mensaje = mensajeLectura(id, numero, decimas, momento);
        require(_firmante(mensaje, firma) == lote.sonda, "La firma no es de la sonda");
        if (numero > 0) {
            require(momento >= lecturas[id][numero - 1].momento, "Lectura fuera de orden");
        }

        lecturas[id].push(Lectura(decimas, momento));
        emit LecturaRegistrada(id, numero, decimas, momento);

        if (decimas < MINIMO || decimas > MAXIMO) {
            lote.estado = Estado.Cuarentena; // ninguna función lo saca de aquí
            emit LoteEnCuarentena(id, decimas);
        }
    }

    function recibir(uint256 id) external {
        Lote storage lote = lotes[id];
        require(msg.sender == lote.hospital, "Solo el hospital recibe");
        require(lote.estado != Estado.Cuarentena, "Lote en cuarentena: no sale");
        require(lote.estado == Estado.EnTransito, "El lote no esta en transito");
        require(lecturas[id].length > 0, "Falta al menos una lectura");
        lote.estado = Estado.Entregado;
        emit LoteEntregado(id);
    }

    /// Lo que la sonda firma. Incluye red, contrato, lote y número de lectura.
    function mensajeLectura(uint256 id, uint256 numero, int16 decimas, uint64 momento)
        public view returns (bytes32)
    {
        return keccak256(abi.encode(block.chainid, address(this), id, numero, decimas, momento));
    }

    function lecturasDe(uint256 id) external view returns (Lectura[] memory) {
        return lecturas[id];
    }

    function _firmante(bytes32 mensaje, bytes calldata firma) private pure returns (address) {
        require(firma.length == 65, "Firma con largo invalido");
        bytes32 r = bytes32(firma[0:32]);
        bytes32 s = bytes32(firma[32:64]);
        uint8 v = uint8(firma[64]);
        require(uint256(s) <= 0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0, "Firma invalida");
        bytes32 digest = keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", mensaje));
        address quien = ecrecover(digest, v, r, s);
        require(quien != address(0), "Firma invalida");
        return quien;
    }
}
