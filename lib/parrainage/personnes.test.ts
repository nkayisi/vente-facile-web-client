import { describe, expect, it } from "vitest";

import { initiales } from "./personnes";

describe("initiales", () => {
  it("prend la première et la dernière partie du nom", () => {
    expect(initiales("Jean Mukendi")).toBe("JM");
    expect(initiales("awa  kalala ngoy")).toBe("AN");
  });
  it("un seul mot donne ses deux premières lettres", () => {
    expect(initiales("Kinshasa")).toBe("KI");
  });
  it("un nom vide donne un point d'interrogation", () => {
    expect(initiales("  ")).toBe("?");
  });
});
