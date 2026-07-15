const CTRL_D = String.fromCharCode(4);
const CTRL_C = String.fromCharCode(3);
const DEL = String.fromCharCode(127);
const ESC = String.fromCharCode(27);

// La plupart des terminaux modernes activent le "bracketed paste" par
// défaut : un collage arrive entouré de ESC[200~ ... ESC[201~. Sans les
// désactiver, ces marqueurs se retrouvent comme des caractères littéraux
// dans la clé saisie — on les désactive le temps du prompt, puis on les
// réactive (comportement par défaut de la plupart des shells).
export const DISABLE_BRACKETED_PASTE = `${ESC}[?2004l`;
export const ENABLE_BRACKETED_PASTE = `${ESC}[?2004h`;

export type ChunkResult = {
  input: string;
  /** Nombre de caractères réellement ajoutés à l'affichage (masqués par des `*`) pendant ce chunk — pour un rendu correct même sur un collage multi-caractères. */
  appended: number;
  /** Nombre de `*` à effacer (un par backspace traité) pendant ce chunk. */
  deleted: number;
  submitted: boolean;
  cancelled: boolean;
};

/**
 * Pure : applique un chunk brut de stdin (potentiellement plusieurs
 * caractères d'un coup — un collage arrive typiquement comme un seul
 * événement "data" contenant tout le texte collé) à l'état courant de la
 * saisie. Traite chaque caractère individuellement, jamais le chunk entier
 * comme une seule unité — sinon aucun des cas spéciaux (Entrée, backspace,
 * Ctrl+C) ne peut jamais matcher un chunk de plusieurs caractères.
 */
export function processChunk(currentInput: string, chunk: string): ChunkResult {
  let input = currentInput;
  let appended = 0;
  let deleted = 0;

  for (const char of chunk) {
    if (char === "\n" || char === "\r" || char === CTRL_D) {
      return { input, appended, deleted, submitted: true, cancelled: false };
    }
    if (char === CTRL_C) {
      return { input, appended, deleted, submitted: false, cancelled: true };
    }
    if (char === DEL || char === "\b") {
      if (input.length > 0) {
        input = input.slice(0, -1);
        deleted += 1;
      }
      continue;
    }
    input += char;
    appended += 1;
  }

  return { input, appended, deleted, submitted: false, cancelled: false };
}

/** Saisie masquée (affiche `*` par caractère) — pas de dépendance externe, juste le mode raw du tty. Si stdin n'est pas un tty (entrée redirigée/scriptée), l'entrée est simplement lue telle quelle, sans masquage. */
export function promptMasked(question: string): Promise<string> {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    stdout.write(question);

    let input = "";
    const isTty = Boolean(stdin.isTTY);
    if (isTty) {
      stdin.setRawMode(true);
      stdout.write(DISABLE_BRACKETED_PASTE);
    }
    stdin.resume();
    stdin.setEncoding("utf8");

    const onData = (chunk: string) => {
      const result = processChunk(input, chunk);
      input = result.input;

      if (isTty) {
        stdout.write("*".repeat(result.appended));
        stdout.write("\b \b".repeat(result.deleted));
      }

      if (result.cancelled) {
        stdout.write("\n");
        process.exit(130);
      }

      if (result.submitted) {
        stdin.removeListener("data", onData);
        if (isTty) {
          stdin.setRawMode(false);
          stdout.write(ENABLE_BRACKETED_PASTE);
        }
        stdin.pause();
        stdout.write("\n");
        // Un collage inclut souvent un retour à la ligne final (presse-papiers
        // copié depuis un fichier/terminal) — sans trim, la clé serait invalide.
        resolve(input.trim());
      }
    };
    stdin.on("data", onData);
  });
}
