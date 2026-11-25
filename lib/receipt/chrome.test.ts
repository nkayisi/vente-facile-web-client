import { afterEach, describe, expect, it } from "vitest";
import { buildChrome, buildOrgIdentity, chromeDeSecours } from "./chrome";
import { orgHeaderBlocks, type LoadedLogo } from "./identity";
import { cleDuLogo, logoMemorise, memoriserLogo, oublierLesLogos } from "./logo-cache";

const LOGO_MARCHAND: LoadedLogo = { dataUrl: "data:image/png;base64,AAA", format: "PNG", aspectRatio: 1 };

const organisation = {
  name: "Boutique Kalume",
  logo: undefined,
  email: "",
  phone: "",
  address: "",
  city: "",
  country: "",
};

afterEach(() => oublierLesLogos());

describe("logo du reçu", () => {
  it("imprime celui de l'établissement quand il est chargé", () => {
    const identite = buildOrgIdentity({ organization: organisation, logo: LOGO_MARCHAND });
    expect(identite.logo).toBe(LOGO_MARCHAND);
  });

  it("sans logo, le ticket n'en porte AUCUN : plus de logo de repli", () => {
    const chrome = buildChrome({ organization: organisation, logo: null });
    expect(chrome.org.logo).toBeUndefined();
    expect(orgHeaderBlocks(chrome).some((b) => b.kind === "logo")).toBe(false);
  });

  it("le reçu de secours reprend le logo déjà chargé par un autre écran", () => {
    const org = { id: "o1", name: "Boutique Kalume", logo: "https://api/media/organizations/logos/logo-a.png" };
    expect(chromeDeSecours(org).org.logo).toBeUndefined();
    memoriserLogo(cleDuLogo(org)!, LOGO_MARCHAND);
    expect(chromeDeSecours(org).org.logo).toBe(LOGO_MARCHAND);
    expect(chromeDeSecours(org).org.name).toBe("Boutique Kalume");
  });

  it("un logo changé ne ressort pas depuis l'ancienne entrée", () => {
    const avant = { id: "o1", logo: "/media/organizations/logos/logo-a.png" };
    const apres = { id: "o1", logo: "/media/organizations/logos/logo-b.png" };
    memoriserLogo(cleDuLogo(avant)!, LOGO_MARCHAND);
    expect(logoMemorise(cleDuLogo(apres))).toBeUndefined();
  });

  it("un établissement sans logo n'a rien à attendre", () => {
    expect(cleDuLogo({ id: "o1", logo: "" })).toBeNull();
    expect(logoMemorise(null)).toBeNull();
  });
});
