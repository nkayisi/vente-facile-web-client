import { describe, expect, it } from "vitest";

import { prefill, relanceEchue } from "./prospects";
import type { Prospect } from "./types";

const base: Prospect = {
  id: "p1", shop_name: "Boutique Mama", contact_name: "Mama Ngalula Mbuyi", phone: "0812345678", area: "Matonge",
  city: "Kinshasa", business_type: "pharmacy", note: "", follow_up_on: "2026-11-28", status: "interested",
  converted_organization: null, converted_at: null, created_at: "", updated_at: "",
  owner: { type: "agent", id: "a", name: "Awa" }, is_mine: true,
};

describe("prospects", () => {
  it("une relance est échue le jour même, pas la veille", () => {
    expect(relanceEchue(base, "2026-11-28")).toBe(true);
    expect(relanceEchue(base, "2026-11-27")).toBe(false);
  });

  it("un prospect inscrit ou perdu ne se relance plus", () => {
    expect(relanceEchue({ ...base, status: "lost" }, "2026-12-01")).toBe(false);
    expect(relanceEchue({ ...base, status: "converted" }, "2026-12-01")).toBe(false);
    expect(relanceEchue({ ...base, follow_up_on: null }, "2026-12-01")).toBe(false);
  });

  it("préremplit l'inscription depuis la fiche", () => {
    expect(prefill(base)).toEqual({
      first_name: "Mama", last_name: "Ngalula Mbuyi", phone: "0812345678", organization_name: "Boutique Mama",
      business_type: "pharmacy",
    });
  });

  it("ne devine pas un type inconnu", () => {
    expect(prefill({ ...base, business_type: "salon" }).business_type).toBeUndefined();
  });
});
