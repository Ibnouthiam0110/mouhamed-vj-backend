const PREDICTABLE = ["motdepasse", "password", "azerty", "qwerty", "123456", "abcdef", "admin", "senegal", "dakar", "mouhamed"];

// Returns a message explaining why the password is refused, or null when it is acceptable.
export const passwordProblem = (password: string, email?: string): string | null => {
  if (password.length < 10) return "Le mot de passe doit contenir au moins 10 caractères.";
  // bcrypt ignores everything after 72 bytes.
  if (Buffer.byteLength(password, "utf8") > 72) return "Le mot de passe est trop long (72 caractères maximum).";

  const lower = password.toLowerCase();
  if (new Set(lower).size < 4) return "Ce mot de passe est trop simple. Variez davantage les caractères.";
  if (lower.length < 16 && PREDICTABLE.some((word) => lower.includes(word))) {
    return "Ce mot de passe est trop facile à deviner. Évitez les mots courants ou le nom de l'artiste.";
  }
  const localPart = email?.split("@")[0]?.toLowerCase();
  if (localPart && localPart.length >= 4 && lower.includes(localPart)) {
    return "Le mot de passe ne doit pas reprendre votre adresse e-mail.";
  }
  return null;
};
