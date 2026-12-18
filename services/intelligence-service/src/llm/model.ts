import { FunctionCallingConfigMode, GoogleGenAI, type Content, type GenerateContentResponse } from '@google/genai';

/** The `read_files` tool exactly as declared by the Java `CodeGenerationTools` (name + descriptions verbatim). */
export const READ_FILES_DECLARATION = {
  name: 'read_files',
  description:
    'Read the content of files. Only input the file names present inside the FILE_TREE. DO NOT input any path which is not present under the FILE_TREE.',
  parametersJsonSchema: {
    type: 'object',
    properties: {
      paths: {
        type: 'array',
        items: { type: 'string' },
        description: "List of relative paths (e.g., ['src/App.tsx'])",
      },
    },
    required: ['paths'],
  },
} as const;

export interface TurnRequest {
  systemInstruction: string;
  contents: Content[];
  /** false on the last allowed turn: the model must answer in text. */
  allowTools: boolean;
  signal: AbortSignal;
}

/** Seam over the Gemini SDK so the tool loop is testable without the network. */
export interface ModelStreamer {
  streamTurn(req: TurnRequest): Promise<AsyncIterable<GenerateContentResponse>>;
}

export class GeminiStreamer implements ModelStreamer {
  private readonly ai: GoogleGenAI;

  constructor(
    apiKey: string,
    private readonly model: string,
    private readonly temperature: number,
    baseUrl?: string,
  ) {
    this.ai = new GoogleGenAI({ apiKey, ...(baseUrl ? { httpOptions: { baseUrl } } : {}), apiVersion: 'v1beta' });
  }

  streamTurn(req: TurnRequest): Promise<AsyncIterable<GenerateContentResponse>> {
    return this.ai.models.generateContentStream({
      model: this.model,
      contents: req.contents,
      config: {
        systemInstruction: req.systemInstruction,
        temperature: this.temperature,
        abortSignal: req.signal,
        tools: [{ functionDeclarations: [READ_FILES_DECLARATION] }],
        // We run the tool loop ourselves (needs per-turn streaming, abort and usage accounting).
        automaticFunctionCalling: { disable: true },
        ...(req.allowTools ? {} : { toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.NONE } } }),
      },
    });
  }
}
