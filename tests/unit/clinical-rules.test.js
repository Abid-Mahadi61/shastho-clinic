import { describe, expect, it } from "vitest";
import { matchingAllergies } from "@/lib/allergy";
import { flagLabel, isOutOfRange } from "@/lib/labs";
import { csvCell, toCsv } from "@/lib/csv";

describe("F7 allergy match", () => {
  const amox = { name: "Amoxicillin", allergyGroups: ["Penicillin"] };
  it("matches an allergy group", () => {
    expect(matchingAllergies(amox, [{ substance: "penicillin" }])).toHaveLength(1);
  });
  it("matches the drug name itself", () => {
    expect(matchingAllergies(amox, [{ substance: "Amoxicillin" }])).toHaveLength(1);
  });
  it("doesn't match unrelated allergies", () => {
    expect(matchingAllergies({ name: "Paracetamol", allergyGroups: [] }, [{ substance: "Penicillin" }])).toEqual([]);
    expect(matchingAllergies(amox, [{ substance: "" }])).toEqual([]);
  });
});

describe("F8 lab flags", () => {
  it("flags values outside the reference range", () => {
    expect(isOutOfRange(10.4, 12, 16)).toBe(true);
    expect(isOutOfRange(12, 12, 16)).toBe(false);
    expect(flagLabel("9.1", "4.0", "5.6")).toBe("High");
    expect(flagLabel(3, 4, 5.6)).toBe("Low");
    expect(flagLabel(5, 4, 5.6)).toBe("Normal");
  });
});

describe("F10 CSV export", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(csvCell('a,"b"\nc')).toBe('"a,""b""\nc"');
  });
  it("defuses spreadsheet formulas", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("-1")).toBe("'-1");
  });
  it("writes CRLF rows with a header", () => {
    expect(toCsv(["a", "b"], [[1, null]])).toBe("a,b\r\n1,\r\n");
  });
});
