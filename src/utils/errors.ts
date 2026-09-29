/** Turns anything a Tauri command can reject with into readable text. */
export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  // Rust commands reject with { code, message }.
  if (typeof err === "object" && err !== null && "message" in err) {
    return String((err as { message: unknown }).message);
  }
  if (typeof err === "string" && err.trim() !== "") return err;
  return "Something went wrong. Try again.";
}
