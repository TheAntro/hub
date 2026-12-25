const DEFAULT_RETURN_TO = "/app";
const MAX_DECODE_PASSES = 5;

const hasControlCharacters = (value: string): boolean => {
  for (const character of value) {
    const code = character.charCodeAt(0);
    if (code < 0x20 || code === 0x7f) {
      return true;
    }
  }
  return false;
};

const isUnsafePath = (value: string): boolean =>
  !value.startsWith("/") ||
  value.startsWith("//") ||
  value.includes("\\") ||
  hasControlCharacters(value);

export function sanitizeReturnTo(value: string | null | undefined): string {
  if (!value) {
    return DEFAULT_RETURN_TO;
  }

  let candidate = value;
  if (isUnsafePath(candidate)) {
    return DEFAULT_RETURN_TO;
  }

  for (let pass = 0; pass < MAX_DECODE_PASSES; pass += 1) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(candidate);
    } catch {
      return DEFAULT_RETURN_TO;
    }
    if (decoded === candidate) {
      break;
    }
    candidate = decoded;
    if (isUnsafePath(candidate)) {
      return DEFAULT_RETURN_TO;
    }
  }

  try {
    const parsed = new URL(candidate, "https://return-to.invalid");
    if (parsed.origin !== "https://return-to.invalid") {
      return DEFAULT_RETURN_TO;
    }
  } catch {
    return DEFAULT_RETURN_TO;
  }

  return candidate;
}
