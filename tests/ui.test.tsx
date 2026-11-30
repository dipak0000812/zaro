// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ZaroApp from "../src/components/ZaroApp";

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); })); // proves nothing here needs the network
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const chip = (name: RegExp) => screen.getByRole("button", { name });
const ledgerRow = (name: string) => screen.getByText(name, { selector: ".ledger-name" }).closest("li") as HTMLElement;

describe("the 30-second demo flow works with no network and no mic", () => {
  it("Clean udhaar: chip -> Verified card -> ledger mutated -> WhatsApp receipt", async () => {
    const u = userEvent.setup();
    render(<ZaroApp />);
    expect(ledgerRow("Sharma Ji (Corner Wale)").textContent).toContain("₹320");
    await u.click(chip(/Clean udhaar/));

    expect(await screen.findByText("Verified")).toBeTruthy();
    expect(screen.getByText(/Logged in/).textContent).toMatch(/^sample · Logged in \d+(\.\d)? (ms|s)$/);
    expect(ledgerRow("Sharma Ji (Corner Wale)").textContent).toContain("₹485");
    const wa = screen.getByRole("link", { name: "Send on WhatsApp" }) as HTMLAnchorElement;
    expect(wa.href.startsWith("https://wa.me/910000000001?text=")).toBe(true);
    expect(decodeURIComponent(wa.href)).toContain("Total: ₹165 (udhaar)");
    expect(screen.getByRole("link", { name: "Open pay page" }).getAttribute("href")).toMatch(/\/pay\?pa=guptakirana%40upi/);
    expect(screen.getByText(/sales itemised/).textContent).toContain("1/1");
  });

  it("self-correction chip shows the correction badge", async () => {
    const u = userEvent.setup();
    render(<ZaroApp />);
    await u.click(chip(/145\.\.\. nahi 165/));
    expect(await screen.findByText("Corrected 145 → 165")).toBeTruthy();
    expect(screen.getByText("Verified")).toBeTruthy();
  });

  it("Payment received: balance cleared and reminder cancelled", async () => {
    const u = userEvent.setup();
    render(<ZaroApp />);
    expect(ledgerRow("Ramesh Bhai").textContent).toContain("Reminder on");
    await u.click(chip(/Payment received/));
    await screen.findByText("Verified");
    expect(ledgerRow("Ramesh Bhai").textContent).toContain("clear");
    expect(ledgerRow("Ramesh Bhai").textContent).toContain("Reminder cancelled · paid");
  });
});

describe("Voice Drafts: cannot commit until the doubt is resolved", () => {
  it("missing amount: confirm is blocked, tap-edit the total, then confirm", async () => {
    const u = userEvent.setup();
    render(<ZaroApp />);
    await u.click(chip(/No amount/));
    expect(await screen.findByText("Voice Draft")).toBeTruthy();
    const confirm = screen.getByRole("button", { name: "Fix the highlighted field first" }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    expect(screen.getByText("Total not heard")).toBeTruthy();

    await u.click(screen.getByRole("button", { name: "Edit Total" }));
    await u.type(screen.getByPlaceholderText("e.g. 165"), "85");
    await u.click(screen.getByRole("button", { name: "Set" }));
    await u.click(await screen.findByRole("button", { name: "Haan, sahi hai" }));

    expect(await screen.findByText("Verified")).toBeTruthy();
    expect(ledgerRow("Mohan Chacha").textContent).toContain("₹85");
  });

  it("ambiguous name: pick one of the two Sharmas, then confirm", async () => {
    const u = userEvent.setup();
    render(<ZaroApp />);
    await u.click(chip(/Which Sharma/));
    expect(await screen.findByText("Voice Draft")).toBeTruthy();
    expect(screen.getByText("Which customer?")).toBeTruthy();
    await u.click(screen.getByRole("button", { name: "Edit Customer" }));
    const editor = document.querySelector(".editor-wrap") as HTMLElement;
    expect(within(editor).getAllByRole("button").map((b) => b.textContent).sort()).toEqual(["Sharma Ji (Corner Wale)", "Sharma Medical"]);
    await u.click(within(editor).getByRole("button", { name: "Sharma Medical" }));
    await u.click(await screen.findByRole("button", { name: "Haan, sahi hai" }));
    await screen.findByText("Verified");
    expect(ledgerRow("Sharma Medical").textContent).toContain("₹100");
    expect(ledgerRow("Sharma Ji (Corner Wale)").textContent).toContain("₹320");
  });

  it("Nahi discards the draft without touching the ledger", async () => {
    const u = userEvent.setup();
    render(<ZaroApp />);
    await u.click(chip(/No amount/));
    await screen.findByText("Voice Draft");
    await u.click(screen.getByRole("button", { name: "Nahi" }));
    expect(await screen.findByText("Draft discarded")).toBeTruthy();
    expect(ledgerRow("Mohan Chacha").textContent).toContain("clear");
  });
});

describe("typed fallback (mic unavailable) and resilience", () => {
  it("typed free-form input works even when /api/parse is unreachable", async () => {
    const u = userEvent.setup();
    render(<ZaroApp />);
    await u.type(screen.getByPlaceholderText(/Sharma ji ko do kilo chawal/), "Sunita didi ko aadha kilo dal, 145... nahi 165 udhaar");
    await u.click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByText("Verified")).toBeTruthy();
    expect(ledgerRow("Sunita Didi").textContent).toContain("₹705");
    expect(screen.getByText(/typed median/)).toBeTruthy();
  });

  it("an utterance the local engine cannot finish falls back instead of erroring", async () => {
    const u = userEvent.setup();
    render(<ZaroApp />);
    await u.type(screen.getByPlaceholderText(/Sharma ji ko do kilo chawal/), "udhaar likho Ramesh bhai ke naam 120");
    await u.click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByText("Voice Draft")).toBeTruthy();
    expect(screen.getByText("Customer not found")).toBeTruthy();
  });

  it("session persists across reloads and Undo reverts an auto-commit", async () => {
    const u = userEvent.setup();
    const first = render(<ZaroApp />);
    await u.click(chip(/Clean udhaar/));
    await screen.findByText("Verified");
    expect(JSON.parse(localStorage.getItem("zaro:session:v1")!).ledger.customers.c_sharma.balance).toBe(485);
    first.unmount();

    render(<ZaroApp />);
    await vi.waitFor(() => expect(ledgerRow("Sharma Ji (Corner Wale)").textContent).toContain("₹485"));
    await u.click(chip(/Clean udhaar/));
    expect(await screen.findByText(/looks like a bill you just logged/)).toBeTruthy();
    await u.click(screen.getByRole("button", { name: "Undo" }));
    expect(await screen.findByText("Undone. Balance restored.")).toBeTruthy();
    expect(ledgerRow("Sharma Ji (Corner Wale)").textContent).toContain("₹485");
  });
});
