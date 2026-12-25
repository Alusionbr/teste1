import Foundation

/// O mínimo de Protocol Buffers para conversar com o Android TV, sem depender de biblioteca externa.
struct EscritorProto {
    private(set) var bytes: [UInt8] = []

    static func varint(_ valor: UInt64) -> [UInt8] {
        var resto = valor
        var saida: [UInt8] = []
        while resto > 0x7F {
            saida.append(UInt8(resto & 0x7F) | 0x80)
            resto >>= 7
        }
        saida.append(UInt8(resto))
        return saida
    }

    mutating func inteiro(_ campo: Int, _ valor: Int) {
        bytes += Self.varint(UInt64(campo) << 3)
        bytes += Self.varint(UInt64(bitPattern: Int64(valor)))
    }

    mutating func conteudo(_ campo: Int, _ valor: [UInt8]) {
        bytes += Self.varint(UInt64(campo) << 3 | 2)
        bytes += Self.varint(UInt64(valor.count))
        bytes += valor
    }

    mutating func texto(_ campo: Int, _ valor: String) {
        conteudo(campo, Array(valor.utf8))
    }

    mutating func mensagem(_ campo: Int, _ montar: (inout EscritorProto) -> Void) {
        var interna = EscritorProto()
        montar(&interna)
        conteudo(campo, interna.bytes)
    }
}

struct LeitorProto {
    private var numeros: [Int: UInt64] = [:]
    private var conteudos: [Int: [UInt8]] = [:]

    init?(_ bytes: [UInt8]) {
        var posicao = 0
        while posicao < bytes.count {
            guard let (chave, depoisDaChave) = Self.varint(bytes, em: posicao) else { return nil }
            posicao = depoisDaChave
            let campo = Int(chave >> 3)
            switch chave & 7 {
            case 0:
                guard let (valor, proxima) = Self.varint(bytes, em: posicao) else { return nil }
                numeros[campo] = valor
                posicao = proxima
            case 1:
                posicao += 8
            case 2:
                guard let (tamanho, inicio) = Self.varint(bytes, em: posicao),
                      tamanho <= UInt64(bytes.count - inicio)
                else { return nil }
                let fim = inicio + Int(tamanho)
                conteudos[campo] = Array(bytes[inicio..<fim])
                posicao = fim
            case 5:
                posicao += 4
            default:
                return nil
            }
        }
        guard posicao == bytes.count else { return nil }
    }

    /// Devolve o valor e a posição seguinte, ou `nil` se o número ainda não chegou inteiro.
    static func varint(_ bytes: [UInt8], em inicio: Int) -> (valor: UInt64, proxima: Int)? {
        var valor: UInt64 = 0
        var deslocamento: UInt64 = 0
        var posicao = inicio
        while posicao < bytes.count, deslocamento < 64 {
            let byte = bytes[posicao]
            valor |= UInt64(byte & 0x7F) << deslocamento
            posicao += 1
            if byte & 0x80 == 0 { return (valor, posicao) }
            deslocamento += 7
        }
        return nil
    }

    func tem(_ campo: Int) -> Bool {
        numeros[campo] != nil || conteudos[campo] != nil
    }

    func inteiro(_ campo: Int) -> Int? {
        numeros[campo].map { Int(truncatingIfNeeded: $0) }
    }

    func mensagem(_ campo: Int) -> LeitorProto? {
        conteudos[campo].flatMap { LeitorProto($0) }
    }
}
