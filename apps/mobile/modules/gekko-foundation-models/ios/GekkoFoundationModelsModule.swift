import ExpoModulesCore

#if canImport(FoundationModels)
import FoundationModels

@available(iOS 26.0, *)
@Generable
private struct GekkoGeneratedTurn {
  @Guide(description: "True only when another Gekko capability must be called before answering the user.")
  var callsTool: Bool

  @Guide(description: "The answer to the user. Leave empty when callsTool is true and a tool result is required first.")
  var message: String

  @Guide(description: "Exact capability name from the provided catalog. Leave empty when callsTool is false.")
  var toolName: String

  @Guide(description: "A JSON object containing arguments for the selected capability. Use {} when the capability takes no arguments.")
  var toolArgumentsJSON: String
}
#endif

public final class GekkoFoundationModelsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GekkoFoundationModels")

    Function("availability") { () -> [String: Any] in
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        switch SystemLanguageModel.default.availability {
        case .available:
          return ["available": true]
        case .unavailable(let reason):
          return ["available": false, "reason": String(describing: reason)]
        @unknown default:
          return ["available": false, "reason": "unknown"]
        }
      }
      #endif

      return ["available": false, "reason": "foundation_models_unavailable"]
    }

    AsyncFunction("complete") { (instructions: String, prompt: String) async -> [String: Any] in
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        let model = SystemLanguageModel.default
        guard case .available = model.availability else {
          return ["ok": false, "error": "On-device model is not available"]
        }

        do {
          let session = LanguageModelSession(model: model, instructions: instructions)
          let response = try await session.respond(
            to: prompt,
            generating: GekkoGeneratedTurn.self
          )
          let turn = response.content
          return [
            "ok": true,
            "message": turn.message,
            "callsTool": turn.callsTool,
            "toolName": turn.toolName,
            "toolArgumentsJSON": turn.toolArgumentsJSON,
          ]
        } catch {
          return ["ok": false, "error": error.localizedDescription]
        }
      }
      #endif

      return ["ok": false, "error": "Foundation Models requires a compatible Apple device"]
    }
  }
}

