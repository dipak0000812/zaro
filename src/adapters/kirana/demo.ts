import type { LedgerState } from "./ledger";

/** Pre-seeded demo merchant. Phone numbers and the UPI id are fictional placeholders. */
export function createDemoLedger(): LedgerState {
  const mk = (id: string, name: string, aliases: string[], phone: string, balance: number, oldestDueDays = 0, creditLimit = 1000) => ({
    id, name, aliases, phone, balance, creditLimit, oldestDueDays,
    reminder: { scheduled: balance > 0 },
  });
  const customers = [
    mk("c_sharma", "Sharma Ji (Corner Wale)", ["sharma ji", "sharmaji", "sharma ji corner", "corner wale", "sharma ji corner wale", "शर्मा जी", "शर्मा जी कॉर्नर वाले", "कॉर्नर वाले"], "910000000001", 320, 12, 1000),
    mk("c_sharma_med", "Sharma Medical", ["sharma medical", "medical wale", "sharma chemist", "शर्मा मेडिकल"], "910000000002", 0, 0, 1000),
    mk("c_ramesh", "Ramesh Bhai", ["ramesh bhai", "ramesh", "ramesh bhaiya", "रमेश भाई", "रमेश"], "910000000003", 100, 5, 1000),
    mk("c_sunita", "Sunita Didi", ["sunita didi", "sunita", "sunita ben", "सुनीता दीदी", "सुनीता"], "910000000004", 540, 14, 1000),
    mk("c_mohan", "Mohan Chacha", ["mohan chacha", "mohan", "chacha", "मोहन चाचा", "मोहन"], "910000000005", 0, 0, 1000),
    mk("c_fatima", "Fatima Aunty", ["fatima aunty", "fatima", "fatima baji", "फातिमा आंटी", "फातिमा"], "910000000006", 215, 45, 1000),
    mk("c_gurpreet", "Gurpreet Paaji", ["gurpreet paaji", "gurpreet", "gurpreet ji", "गुरप्रीत पाजी", "गुरप्रीत"], "910000000007", 0, 0, 1000),
    mk("c_lakshmi", "Lakshmi Amma", ["lakshmi amma", "lakshmi", "laxmi amma", "लक्ष्मी अम्मा", "लक्ष्मी"], "910000000008", 80, 10, 1000),
  ];
  return {
    merchant: { id: "gupta_kirana", name: "Gupta Kirana", upi_vpa: "guptakirana@upi" },
    customers: Object.fromEntries(customers.map((c) => [c.id, c])),
    entries: [],
  };
}

/** The 5 one-tap "Play Sample" chips. Each exercises one trust behaviour. */
export const SAMPLE_UTTERANCES = [
  { id: "clean_credit", label: "Clean udhaar", transcript: "Sharma ji corner wale ko do kilo chawal, ek pao chini, 165 udhaar", expect: "verified" },
  { id: "self_correction", label: "145... nahi 165", transcript: "Sunita didi ko aadha kilo dal, ek litre tel, 145... nahi 165 udhaar", expect: "verified" },
  { id: "ambiguous_name", label: "Which Sharma?", transcript: "Sharma ko teen kilo atta, sau rupaye udhaar", expect: "draft" },
  { id: "missing_amount", label: "No amount", transcript: "Mohan chacha ko ek kilo chini aur ek packet maggi udhaar", expect: "draft" },
  { id: "payment_received", label: "Payment received", transcript: "Ramesh bhai ne sau rupaye diye", expect: "verified" },
] as const;
