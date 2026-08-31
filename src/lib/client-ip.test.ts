import { describe, expect, it } from "vitest";
import { clientIp } from "./client-ip";

function headers(map: Record<string, string>): Pick<Headers, "get"> {
  return { get: (name: string) => map[name.toLowerCase()] ?? null };
}

describe("clientIp", () => {
  it("takes the hop the proxy appended, not the one the caller sent", () => {
    // Le client prétend venir de 1.2.3.4 ; nginx ajoute son pair réel à droite.
    const spoofed = headers({ "x-forwarded-for": "1.2.3.4, 203.0.113.7" });
    expect(clientIp(spoofed, 1)).toBe("203.0.113.7");
  });

  it("cannot be moved by stuffing the header with extra hops", () => {
    const stuffed = headers({
      "x-forwarded-for": "9.9.9.9, 8.8.8.8, 7.7.7.7, 203.0.113.7",
    });
    expect(clientIp(stuffed, 1)).toBe("203.0.113.7");
  });

  it("reads one hop further left when a CDN sits in front", () => {
    // visiteur, puis CDN, puis notre proxy
    const viaCdn = headers({ "x-forwarded-for": "203.0.113.7, 198.51.100.1" });
    expect(clientIp(viaCdn, 2)).toBe("203.0.113.7");
  });

  it("handles a single-hop chain and surrounding whitespace", () => {
    expect(clientIp(headers({ "x-forwarded-for": "  203.0.113.7  " }), 1)).toBe("203.0.113.7");
  });

  it("refuses a chain shorter than the configured proxy depth", () => {
    // Deux proxys attendus, une seule entrée : elle vient forcément du client.
    expect(clientIp(headers({ "x-forwarded-for": "1.2.3.4" }), 2)).toBeNull();
  });

  it("falls back to x-real-ip when the forwarded chain is absent", () => {
    expect(clientIp(headers({ "x-real-ip": "203.0.113.7" }), 1)).toBe("203.0.113.7");
  });

  it("returns null rather than a shared placeholder when nothing identifies the caller", () => {
    // C'est tout l'enjeu : un repli constant ferait compter chaque inscription
    // du site dans le même seau, et bloquerait tout le monde au 3e compte.
    expect(clientIp(headers({}), 1)).toBeNull();
    expect(clientIp(headers({ "x-forwarded-for": "   ,  " }), 1)).toBeNull();
    expect(clientIp(headers({ "x-real-ip": "   " }), 1)).toBeNull();
  });
});
