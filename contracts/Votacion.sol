// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Votación con prueba anónima de pertenencia
/// @notice Firma de anillo enlazable (LSAG) sobre la curva BN254. Código de aula, sin auditoría.
contract Votacion {
    struct Punto { uint256 x; uint256 y; }

    struct Proceso {
        string pregunta;
        uint8 opciones;
        bool abierto;
        bytes32 huellaGrupo; // huella de las claves anónimas; el censo queda fuera
        Punto base;          // punto propio de este proceso
    }

    uint256 private constant P = 21888242871839275222246405745257275088696311157297823662689037894645226208583;
    uint256 private constant N = 21888242871839275222246405745257275088548364400416034343698204186575808495617;

    address public immutable organizador;
    uint256 public totalProcesos;
    mapping(uint256 => Proceso) public procesos;
    mapping(uint256 => mapping(uint8 => uint256)) public conteo;
    mapping(uint256 => mapping(bytes32 => bool)) public marcaUsada;

    event ProcesoCreado(uint256 indexed id, string pregunta, uint8 opciones, bytes32 huellaGrupo);
    event VotoContado(uint256 indexed id, uint8 opcion, bytes32 marca);
    event ProcesoCerrado(uint256 indexed id);

    constructor() {
        organizador = msg.sender;
    }

    function crearProceso(string calldata pregunta, uint8 opciones, bytes32 huellaGrupo) external returns (uint256 id) {
        require(msg.sender == organizador, "Solo el organizador crea procesos");
        require(opciones >= 2, "Se necesitan dos opciones o mas");
        id = ++totalProcesos;
        Proceso storage p = procesos[id];
        p.pregunta = pregunta;
        p.opciones = opciones;
        p.abierto = true;
        p.huellaGrupo = huellaGrupo;
        p.base = _puntoDe(keccak256(abi.encode(block.chainid, address(this), id)));
        emit ProcesoCreado(id, pregunta, opciones, huellaGrupo);
    }

    /// No pregunta quién envía: solo exige una prueba válida y una marca nueva.
    function votar(
        uint256 id,
        uint8 opcion,
        Punto[] calldata grupo,
        Punto calldata marca,
        uint256 c0,
        uint256[] calldata s
    ) external {
        Proceso storage p = procesos[id];
        require(p.abierto, "El proceso no esta abierto");
        require(opcion < p.opciones, "Esa opcion no existe");
        require(keccak256(abi.encode(grupo)) == p.huellaGrupo, "El grupo no es el del proceso");

        bytes32 claveMarca = keccak256(abi.encode(marca));
        require(!marcaUsada[id][claveMarca], "Esta identidad ya voto en este proceso");
        require(_pruebaValida(mensajeVoto(id, opcion, marca), p.base, grupo, marca, c0, s), "Prueba invalida");

        marcaUsada[id][claveMarca] = true;
        conteo[id][opcion] += 1;
        emit VotoContado(id, opcion, claveMarca);
    }

    function cerrar(uint256 id) external {
        require(msg.sender == organizador, "Solo el organizador cierra");
        require(procesos[id].abierto, "El proceso no esta abierto");
        procesos[id].abierto = false;
        emit ProcesoCerrado(id);
    }

    /// La opción va dentro del mensaje: quien transporta el voto no puede cambiarla.
    function mensajeVoto(uint256 id, uint8 opcion, Punto calldata marca) public view returns (bytes32) {
        return keccak256(abi.encode(block.chainid, address(this), id, opcion, marca, procesos[id].huellaGrupo));
    }

    function baseDe(uint256 id) external view returns (Punto memory) {
        return procesos[id].base;
    }

    /// Recorre el anillo: solo se cierra si alguien del grupo conocía su secreto.
    function _pruebaValida(
        bytes32 mensaje,
        Punto memory base,
        Punto[] calldata grupo,
        Punto calldata marca,
        uint256 c0,
        uint256[] calldata s
    ) private view returns (bool) {
        if (grupo.length < 2 || s.length != grupo.length) return false;
        if (marca.x == 0 && marca.y == 0) return false;
        uint256 c = c0;
        for (uint256 i = 0; i < grupo.length; i++) {
            Punto memory izq = _sumar(_multiplicar(Punto(1, 2), s[i]), _multiplicar(grupo[i], c));
            Punto memory der = _sumar(_multiplicar(base, s[i]), _multiplicar(marca, c));
            c = uint256(keccak256(abi.encode(mensaje, izq, der))) % N;
        }
        return c == c0;
    }

    // ---- Operaciones de curva: usan contratos que Ethereum ya trae incorporados ----

    function _sumar(Punto memory a, Punto memory b) private view returns (Punto memory r) {
        (bool ok, bytes memory sale) = address(6).staticcall(abi.encode(a.x, a.y, b.x, b.y));
        require(ok && sale.length == 64, "Punto invalido");
        (r.x, r.y) = abi.decode(sale, (uint256, uint256));
    }

    function _multiplicar(Punto memory a, uint256 k) private view returns (Punto memory r) {
        (bool ok, bytes memory sale) = address(7).staticcall(abi.encode(a.x, a.y, k));
        require(ok && sale.length == 64, "Punto invalido");
        (r.x, r.y) = abi.decode(sale, (uint256, uint256));
    }

    /// Busca un punto de la curva cuyo logaritmo nadie conoce.
    function _puntoDe(bytes32 semilla) private view returns (Punto memory) {
        uint256 x = uint256(semilla) % P;
        while (true) {
            uint256 y2 = addmod(mulmod(mulmod(x, x, P), x, P), 3, P);
            uint256 y = _potencia(y2, (P + 1) / 4);
            if (mulmod(y, y, P) == y2) return Punto(x, y);
            x = addmod(x, 1, P);
        }
        revert();
    }

    function _potencia(uint256 b, uint256 e) private view returns (uint256) {
        (bool ok, bytes memory sale) = address(5).staticcall(abi.encode(32, 32, 32, b, e, P));
        require(ok && sale.length == 32, "Fallo modexp");
        return abi.decode(sale, (uint256));
    }
}
