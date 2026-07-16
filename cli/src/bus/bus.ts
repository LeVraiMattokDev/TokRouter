import type { BusEvent, BusEventType } from "../session/types.js";

type Listener = (event: BusEvent) => void;

/**
 * Bus d'événements typé — la seule couture entre le cœur (Session, Prompt,
 * Permission) et les clients (TUI, serveur HTTP/SSE, mode `run`). Le cœur ne
 * connaît aucun client : il publie, et n'importe quel abonné (in-process pour
 * le TUI, relayé en SSE pour un client distant) réagit. C'est ce découplage
 * qui rend l'agent réutilisable ailleurs (ex. site Next.js) sans le réécrire.
 */
export class Bus {
  private readonly listeners = new Set<Listener>();

  publish(event: BusEvent): void {
    // Copie défensive : un listener qui se désabonne (ou s'abonne) pendant la
    // diffusion ne doit pas corrompre l'itération en cours.
    for (const listener of [...this.listeners]) {
      try {
        listener(event);
      } catch {
        // Un client cassé ne doit jamais interrompre la diffusion aux autres
        // ni faire échouer le tour d'agent qui a émis l'événement.
      }
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Abonnement filtré sur un type d'événement — sucre pour les clients qui ne veulent qu'une catégorie. */
  on<T extends BusEventType>(type: T, listener: (event: Extract<BusEvent, { type: T }>) => void): () => void {
    return this.subscribe((event) => {
      if (event.type === type) listener(event as Extract<BusEvent, { type: T }>);
    });
  }

  get size(): number {
    return this.listeners.size;
  }
}

/**
 * Singleton in-process : un processus TokCode = un bus. Le TUI et le serveur
 * partagent ce bus en mémoire (fiable, zéro sérialisation) ; le serveur ne
 * fait que relayer ses événements en SSE vers les clients réseau. Les tests
 * s'isolent en filtrant par sessionID, jamais en instanciant un autre bus.
 */
export const bus = new Bus();
