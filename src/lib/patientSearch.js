// F3 search by name, MRN or phone. Returns a Prisma `where` fragment.
export function patientSearchWhere(q) {
  const text = String(q ?? "").trim();
  if (!text) return {};
  const digits = text.replace(/\D/g, "");
  const or = [{ mrn: { contains: text.toUpperCase() } }];
  if (digits.length >= 4 && digits.length === text.replace(/[\s-]/g, "").length) {
    or.push({ phone: { contains: text } });
    // Typed without the dash: 01712345678 → 01712-345678.
    if (digits.length > 5) or.push({ phone: { contains: `${digits.slice(0, 5)}-${digits.slice(5)}` } });
    else or.push({ phone: { contains: digits } });
  }
  const words = text.split(/\s+/).filter(Boolean).slice(0, 4);
  or.push({
    AND: words.map((w) => ({
      OR: [{ firstName: { contains: w, mode: "insensitive" } }, { lastName: { contains: w, mode: "insensitive" } }],
    })),
  });
  return { OR: or };
}
