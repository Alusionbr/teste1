import Foundation
import Security

/// Guarda no Keychain o que autoriza este iPhone a comandar cada TV.
/// `AfterFirstUnlock` permite que o widget funcione com o app fechado.
enum Cofre {
    private static let servico = "controle-tv"

    private static func consulta(_ chave: String) -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: servico,
            kSecAttrAccount as String: chave,
        ]
    }

    static func ler(_ chave: String) -> Data? {
        var pedido = consulta(chave)
        pedido[kSecReturnData as String] = true
        pedido[kSecMatchLimit as String] = kSecMatchLimitOne
        var resultado: CFTypeRef?
        guard SecItemCopyMatching(pedido as CFDictionary, &resultado) == errSecSuccess else { return nil }
        return resultado as? Data
    }

    static func lerTexto(_ chave: String) -> String? {
        ler(chave).flatMap { String(data: $0, encoding: .utf8) }
    }

    static func gravar(_ dados: Data, em chave: String) {
        apagar(chave)
        var item = consulta(chave)
        item[kSecValueData as String] = dados
        item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        SecItemAdd(item as CFDictionary, nil)
    }

    static func apagar(_ chave: String) {
        SecItemDelete(consulta(chave) as CFDictionary)
    }
}
