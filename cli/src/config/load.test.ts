import { describe, expect, it } from "vitest";
import { mergeProjectSettings, parseConfigJson, resolveConfig } from "./load.js";
import { DEFAULT_BASE_URL } from "./schema.js";

describe("resolveConfig", () => {
  it("prefers the env var over the global config file for apiKey and baseUrl", () => {
    const result = resolveConfig({
      env: { apiKey: "env-key", baseUrl: "https://env.example/api/v1" },
      globalConfig: { apiKey: "file-key", baseUrl: "https://file.example/api/v1" },
      projectSettings: null,
    });
    expect(result.apiKey).toBe("env-key");
    expect(result.apiKeySource).toBe("env");
    expect(result.baseUrl).toBe("https://env.example/api/v1");
  });

  it("falls back to the global config file when no env var is set", () => {
    const result = resolveConfig({
      env: {},
      globalConfig: { apiKey: "file-key", baseUrl: "https://file.example/api/v1" },
      projectSettings: null,
    });
    expect(result.apiKey).toBe("file-key");
    expect(result.apiKeySource).toBe("config");
    expect(result.baseUrl).toBe("https://file.example/api/v1");
  });

  it("falls back to the default base URL when nothing overrides it", () => {
    const result = resolveConfig({ env: {}, globalConfig: null, projectSettings: null });
    expect(result.baseUrl).toBe(DEFAULT_BASE_URL);
    expect(result.apiKey).toBeNull();
    expect(result.apiKeySource).toBe("none");
  });

  it("prefers the project's defaultModel over the global config's", () => {
    const result = resolveConfig({
      env: {},
      globalConfig: { defaultModel: "global-model" },
      projectSettings: { defaultModel: "project-model" },
    });
    expect(result.defaultModel).toBe("project-model");
  });

  it("falls back to the global config's defaultModel when the project doesn't set one", () => {
    const result = resolveConfig({
      env: {},
      globalConfig: { defaultModel: "global-model" },
      projectSettings: null,
    });
    expect(result.defaultModel).toBe("global-model");
  });

  it("only ever reads permissionMode from project settings, never the global config", () => {
    const result = resolveConfig({
      env: {},
      globalConfig: null,
      projectSettings: { permissionMode: "plan" },
    });
    expect(result.permissionMode).toBe("plan");
  });

  it("only ever reads hooks from project settings, never the global config — same reasoning as permissionMode", () => {
    const hooks = { PreToolUse: [{ command: "echo hi" }] };
    const result = resolveConfig({ env: {}, globalConfig: null, projectSettings: { hooks } });
    expect(result.hooks).toEqual(hooks);
  });

  it("defaults hooks to null when the project defines none", () => {
    const result = resolveConfig({ env: {}, globalConfig: null, projectSettings: null });
    expect(result.hooks).toBeNull();
  });
});

describe("mergeProjectSettings", () => {
  it("lets settings.local.json override settings.json key by key", () => {
    const merged = mergeProjectSettings(
      { defaultModel: "base-model", permissionMode: "default" },
      { permissionMode: "acceptEdits" },
    );
    expect(merged).toEqual({ defaultModel: "base-model", permissionMode: "acceptEdits" });
  });

  it("returns null when neither file exists", () => {
    expect(mergeProjectSettings(null, null)).toBeNull();
  });

  it("returns the other side unchanged when only one file exists", () => {
    expect(mergeProjectSettings({ defaultModel: "x" }, null)).toEqual({ defaultModel: "x" });
    expect(mergeProjectSettings(null, { defaultModel: "y" })).toEqual({ defaultModel: "y" });
  });
});

describe("parseConfigJson", () => {
  it("parses valid JSON", () => {
    expect(parseConfigJson('{"apiKey":"x"}', "/tmp/config.json")).toEqual({ apiKey: "x" });
  });

  it("throws a ConfigError with the file path, not a raw SyntaxError, on malformed JSON", () => {
    expect(() => parseConfigJson("{not json", "/tmp/config.json")).toThrowError(/\/tmp\/config\.json/);
  });
});
