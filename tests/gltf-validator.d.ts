declare module 'gltf-validator' {
  interface ValidationIssue { code: string; message: string; severity: number; }
  interface ValidationResult { issues: { numErrors: number; numWarnings: number; messages: ValidationIssue[] }; }
  function validateBytes(bytes: Uint8Array, options?: { uri?: string }): Promise<ValidationResult>;
  const validator: { validateBytes: typeof validateBytes };
  export default validator;
}
