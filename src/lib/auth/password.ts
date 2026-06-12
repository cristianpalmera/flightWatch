import bcrypt from "bcryptjs";

const COST = 12;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, COST);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

// Política mínima razonable sin fricción excesiva
export function validatePasswordPolicy(plain: string): string | null {
  if (plain.length < 8) return "La contraseña debe tener al menos 8 caracteres.";
  if (!/[a-zA-Z]/.test(plain) || !/[0-9]/.test(plain))
    return "La contraseña debe combinar letras y números.";
  return null;
}
