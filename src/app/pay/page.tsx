import QRCode from "qrcode";
import { parsePayParams } from "../../lib/pay";
import AutoOpen from "./AutoOpen";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pay with UPI", robots: { index: false } };

export default async function PayPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const p = parsePayParams(searchParams);
  if (!p.ok) {
    return (
      <main className="pay">
        <h1>Payment link problem</h1>
        <p className="pay-err">{p.error}. Ask the shop to send the receipt again.</p>
      </main>
    );
  }
  const svg = await QRCode.toString(p.uri, { type: "svg", margin: 1, width: 240, errorCorrectionLevel: "M" });
  return (
    <main className="pay">
      <p className="pay-shop">{p.name}</p>
      <h1>₹{p.amount.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}</h1>
      {p.note && <p className="pay-note">{p.note}</p>}
      <a className="pay-btn" href={p.uri}>Open UPI app</a>
      <p className="pay-hint">Opens GPay, PhonePe, Paytm or any UPI app on your phone.</p>
      <div className="pay-qr" role="img" aria-label="UPI QR code" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="pay-hint">On a computer? Scan this QR with any UPI app.</p>
      <p className="pay-vpa">{p.vpa}</p>
      <AutoOpen uri={p.uri} />
    </main>
  );
}
