import { describe, expect, it } from "vitest";
import {
  compareReleaseVersions,
  isPinllmReleasePlatform,
  isValidReleaseVersion,
  releaseFileStream,
  releasePlatformFromTauri,
} from "./pinllm-releases";

describe("isValidReleaseVersion", () => {
  it("accepts major.minor.patch", () => {
    expect(isValidReleaseVersion("0.2.0")).toBe(true);
    expect(isValidReleaseVersion("10.20.30")).toBe(true);
  });

  it("accepts a prerelease suffix", () => {
    expect(isValidReleaseVersion("0.2.0-beta.1")).toBe(true);
  });

  it("rejects anything that is not a full version", () => {
    for (const value of ["", "1", "1.2", "v1.2.3", "1.2.3.4", "latest", "1.2.x"]) {
      expect(isValidReleaseVersion(value)).toBe(false);
    }
  });
});

describe("compareReleaseVersions", () => {
  it("orders by major, then minor, then patch", () => {
    expect(compareReleaseVersions("1.0.0", "0.9.9")).toBeGreaterThan(0);
    expect(compareReleaseVersions("0.2.0", "0.10.0")).toBeLessThan(0);
    expect(compareReleaseVersions("0.1.2", "0.1.10")).toBeLessThan(0);
    expect(compareReleaseVersions("1.2.3", "1.2.3")).toBe(0);
  });

  // Régression : le comparateur ne gardait que les trois nombres, donc
  // `0.2.0` et `0.2.0-beta.1` sortaient égaux. `latest.json` ne propose une
  // mise à jour que si la comparaison est > 0 : un testeur resté sur la bêta
  // ne recevait donc jamais la version stable correspondante.
  it("treats a final release as newer than its own prerelease", () => {
    expect(compareReleaseVersions("0.2.0", "0.2.0-beta.1")).toBeGreaterThan(0);
    expect(compareReleaseVersions("0.2.0-beta.1", "0.2.0")).toBeLessThan(0);
  });

  it("orders two prereleases of the same version", () => {
    expect(compareReleaseVersions("0.2.0-beta.2", "0.2.0-beta.1")).toBeGreaterThan(0);
    expect(compareReleaseVersions("0.2.0-beta.1", "0.2.0-beta.1")).toBe(0);
  });

  it("still lets a higher patch win over a lower final version", () => {
    expect(compareReleaseVersions("0.2.1-beta.1", "0.2.0")).toBeGreaterThan(0);
  });
});

describe("platform identifiers", () => {
  it("recognises the shipped platform", () => {
    expect(isPinllmReleasePlatform("windows-x86_64")).toBe(true);
  });

  it("rejects anything not explicitly published", () => {
    for (const value of ["", "linux-x86_64", "windows", "../windows-x86_64"]) {
      expect(isPinllmReleasePlatform(value)).toBe(false);
    }
  });

  it("builds the internal key from the updater's target/arch pair", () => {
    expect(releasePlatformFromTauri("windows", "x86_64")).toBe("windows-x86_64");
  });
});

describe("releaseFileStream (le chemin de stockage ne doit jamais sortir du dossier)", () => {
  it("refuses a storage key that escapes the releases directory", () => {
    for (const key of ["../secret.env", "windows-x86_64/../../../etc/passwd"]) {
      expect(() => releaseFileStream(key)).toThrow(/Invalid release storage key/);
    }
  });
});
