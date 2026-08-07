import { requireOptionalNativeModule } from "expo";

export interface FoundationModelAvailability {
  readonly available: boolean;
  readonly reason?: string;
}

export type FoundationModelCompletion =
  | {
      readonly ok: true;
      readonly message: string;
      readonly callsTool: boolean;
      readonly toolName: string;
      readonly toolArgumentsJSON: string;
    }
  | {
      readonly ok: false;
      readonly error: string;
    };

export interface GekkoFoundationModelsNativeModule {
  availability(): FoundationModelAvailability;
  complete(instructions: string, prompt: string): Promise<FoundationModelCompletion>;
}

const GekkoFoundationModels = requireOptionalNativeModule("GekkoFoundationModels") as
  | GekkoFoundationModelsNativeModule
  | null;

export default GekkoFoundationModels;

