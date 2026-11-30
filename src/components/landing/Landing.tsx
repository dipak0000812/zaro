import type { CSSProperties, ReactNode } from "react";
import Image from "next/image";
import ZaroApp from "../ZaroApp";
import Logo from "../brand/Logo";
import LogoInView from "../brand/LogoInView";
import {
  CounterScene, Shopkeeper, StickerBell, StickerCapsule, StickerChat, StickerCoin, StickerJar,
  StickerMic, StickerNote, StickerQR, StickerQueue, StickerReceipt, StickerShield, StickerWrench,
} from "../art";
import { StickerChaiPhoto } from "../PhotoSticker";
import Floaty from "./Floaty";
import HeroTransform from "./HeroTransform";
import Parallax from "./Parallax";
import Reveal from "./Reveal";
import VoiceRibbon from "./VoiceRibbon";

const v = (o: Record<string, string | number>) => o as CSSProperties;

/** Real phrases the parser understands today (each is covered by a test). */
const PHRASES = [
  "pao kilo", "145… nahi 165", "dedh sau", "Sharma ji corner wale", "paune do sau", "aadha kilo", "ek peti",
  "udhaar likho", "sawa sau", "ne sau rupaye diye", "शर्मा जी", "do kilo chawal", "ek sau paisath",
];

/** Photos for the "counter" strip. Each is text-free (or cropped to be), shown at or below its native size. */
const GALLERY = [
  { src: "/photos/counter-grain.webp", w: 735, h: 1030, tilt: -2.2, drop: 0, caption: "Grains by the sack", alt: "A shop interior with shelves of packaged goods and jute sacks of grains and lentils on the floor" },
  { src: "/photos/counter-bills.webp", w: 720, h: 1282, tilt: 1.6, drop: 46, caption: "Paper bills, one calculator", alt: "A desk covered in printed paper bills with a calculator and pens" },
  { src: "/photos/counter-weight.webp", w: 675, h: 1200, tilt: -1.2, drop: 14, caption: "Sold by weight", alt: "Shelves of dried fruits and nuts in clear bags with tags, sold by weight" },
  { src: "/photos/counter-colour.webp", w: 736, h: 981, tilt: 2.1, drop: 60, caption: "Every shelf, every day", alt: "A bright, colourful store with neat shelves of snacks and a billing counter" },
] as const;

function Section({ id, className = "", children }: { id?: string; className?: string; children: ReactNode }) {
  return <section id={id} className={`sec ${className}`}><div className="wrap">{children}</div></section>;
}

export default function Landing() {
  return (
    <>
      <nav className="nav" aria-label="Main">
        <a className="nav-brand" href="#top" aria-label="Zaro home"><Logo variant="full" height={30} decorative /></a>
        <div className="nav-links">
          <a href="#how">How it works</a>
          <a href="#hand">On your phone</a>
          <a href="#trust">Trust</a>
          <a href="#built-for">Who it’s for</a>
        </div>
        <a className="btn btn-ink nav-cta" href="#demo">Try it live</a>
      </nav>

      <main id="top">
        <div className="lhero-bg">
          <div className="tech-grid" aria-hidden="true" />
          <header className="lhero wrap">
            <div className="lhero-copy">
              <p className="eyebrow"><span className="eyebrow-dot" /> Voice khata for shops that never stop serving</p>
              <h1 className="display">Don’t type your khata. <em className="shimmer-text">Just speak it.</em></h1>
              <p className="lead">Say the sale the way you’d say it across the counter, in Hindi, English or both. Zaro writes it down item by item, double-checks every number, and gets the bill ready to send.</p>
              <div className="cta-row">
                <a className="btn btn-ink btn-lg" href="#demo">
                  Try it live
                  <svg className="cta-btn-icon" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                  </svg>
                </a>
                <a className="btn btn-glass btn-lg" href="#how">
                  <svg className="cta-btn-play" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                  How it works
                </a>
              </div>
              <p className="kbd-hint">
                Press <kbd>⌘</kbd> + <kbd>K</kbd> or tap the mic to speak
              </p>
              <ul className="truths">
                <li>Zero typing</li>
                <li>Confidence-gated</li>
                <li>Every entry audited</li>
              </ul>
            </div>

            <Parallax className="lhero-stage">
              <div className="blob blob-a" aria-hidden="true" />
              <div className="blob blob-b" aria-hidden="true" />
              <VoiceRibbon />
              <HeroTransform />
              <Floaty Art={StickerCoin} anim="b" depth={22} delay={0} pop={0.15} rot={-10} style={{ width: 92, top: "-3%", left: "-5%" }} />
              <Floaty Art={StickerChaiPhoto} anim="c" depth={16} delay={-2} pop={0.3} rot={8} style={{ width: 92, top: "-7%", right: "5%" }} />
              <Floaty Art={StickerChat} anim="a" depth={26} delay={-1} pop={0.45} rot={-6} style={{ width: 100, bottom: "9%", left: "-7%" }} />
              <Floaty Art={StickerQR} anim="d" depth={12} delay={-3} pop={0.6} rot={10} className="stk-hide-sm" style={{ width: 78, top: "34%", right: "-6%" }} />
              <Floaty Art={Shopkeeper} anim="c" depth={8} delay={-1.5} pop={0.75} rot={0} className="hero-char" style={{ width: 168, right: -14, bottom: -22 }} />
            </Parallax>
          </header>
        </div>

        <div className="marquee" aria-label="Phrases Zaro understands today">
          <div className="marquee-track">
            {[0, 1].map((k) => (
              <ul key={k} aria-hidden={k === 1}>
                {PHRASES.map((p) => <li key={p + k}>{p}</li>)}
              </ul>
            ))}
          </div>
        </div>

        {/* Live Interactive Demo Showcase Frame */}
        <Section id="demo" className="demo">
          <Reveal>
            <div className="showcase-header">
              <p className="eyebrow"><span className="eyebrow-dot" /> Live interactive demo</p>
              <h2 className="h-sec">Try it. No mic needed.</h2>
              <p className="sub">Tap a sample, or speak. Everything below runs in your browser, with fictional data.</p>
            </div>
          </Reveal>
          <div className="macbook-container">
            <div className="macbook-bezel">
              <div className="macbook-camera" aria-hidden="true" />
              <div className="macbook-screen">
                <div className="demo-frame"><ZaroApp embedded /></div>
              </div>
            </div>
          </div>
        </Section>

        {/* The Challenge / Problem Section */}
        <Section className="problem">
          <div className="problem-container">
            <Reveal>
              <div className="problem-header">
                <p className="eyebrow">The problem</p>
                <h2 className="h-sec">Rush hour doesn’t wait for typing.</h2>
                <p className="sub">Khata apps made the notebook digital. They still ask a busy shopkeeper to unlock the phone, find the customer and type each line.</p>
              </div>
            </Reveal>
            <div className="cards3">
              <Reveal delay={0}>
                <article className="pcard pc-peach" style={v({ "--tilt": "-1.2deg" })}>
                  <span className="pcard-num">01 / QUEUE</span>
                  <StickerQueue className="pc-art" />
                  <h3>The queue won’t pause</h3>
                  <p>Hands full of goods, people waiting. Typing one line item takes longer than the sale itself.</p>
                  <div className="pcard-stat-wrap">
                    <div className="pcard-stat"><span className="pcard-stat-num">0</span><span className="pcard-stat-unit">typing</span></div>
                    <div className="pcard-stat-label">Hands-free voice</div>
                  </div>
                </article>
              </Reveal>
              <Reveal delay={90}>
                <article className="pcard pc-lilac" style={v({ "--tilt": "0.9deg" })}>
                  <span className="pcard-num">02 / PROOF</span>
                  <StickerNote className="pc-art" />
                  <h3>Lump sums start fights</h3>
                  <p>No items, no proof. Month-end turns into “Maine itna kab liya?”</p>
                  <div className="pcard-stat-wrap">
                    <div className="pcard-stat"><span className="pcard-stat-num">100%</span><span className="pcard-stat-unit">itemised</span></div>
                    <div className="pcard-stat-label">Bills with quantities</div>
                  </div>
                </article>
              </Reveal>
              <Reveal delay={180}>
                <article className="pcard pc-mint" style={v({ "--tilt": "-0.6deg" })}>
                  <span className="pcard-num">03 / TRUST</span>
                  <StickerBell className="pc-art" />
                  <h3>Reminders that chase paid customers</h3>
                  <p>A reminder after the customer already paid costs you their trust.</p>
                  <div className="pcard-stat-wrap">
                    <div className="pcard-stat"><span className="pcard-stat-num">0</span><span className="pcard-stat-unit">leakage</span></div>
                    <div className="pcard-stat-label">Auto-cancelled on pay</div>
                  </div>
                </article>
              </Reveal>
            </div>
          </div>
        </Section>

        {/* The Counter Section */}
        <Section id="counter" className="counter">
          <Reveal>
            <p className="eyebrow">The counter</p>
            <h2 className="h-sec">Where khata actually happens.</h2>
            <p className="sub">Shelves sold by weight, paper bills, a calculator that never leaves the counter. This is the work Zaro is built around.</p>
          </Reveal>
          <Parallax className="gallery">
            {GALLERY.map((g, i) => (
              <Reveal key={g.src} delay={i * 90} className="gcell">
                <figure className="gtile" style={v({ "--tilt": `${g.tilt}deg`, "--drop": `${g.drop}px` })}>
                  <Image unoptimized src={g.src} width={g.w} height={g.h} sizes="(max-width: 700px) 45vw, 260px" alt={g.alt} />
                  <figcaption>{g.caption}</figcaption>
                </figure>
              </Reveal>
            ))}
          </Parallax>
        </Section>

        {/* How It Works Section */}
        <Section id="how" className="how">
          <Reveal>
            <p className="eyebrow eyebrow-light">How it works</p>
            <h2 className="h-sec h-light">Say it once. Zaro does the rest.</h2>
            <p className="sub sub-light">From spoken words to itemised verified bill in seconds, not minutes.</p>
          </Reveal>
          <div className="steps">
            <Reveal><article className="step"><span className="step-n">1</span><StickerMic className="step-art" /><h3>Say it</h3><p>Tap the mic and talk. Hindi, English or both in one sentence. Devanagari or Roman, it doesn’t matter.</p></article></Reveal>
            <Reveal delay={80}>
              <article className="step"><span className="step-n">2</span><StickerJar className="step-art" /><h3>Zaro understands</h3>
                <p>Local units, nicknames and fixes made mid-sentence.</p>
                <ul className="mini">
                  <li><b>ek pao</b> → 250 g</li>
                  <li><b>dedh sau</b> → ₹150</li>
                  <li><b>145… nahi 165</b> → ₹165</li>
                </ul>
              </article>
            </Reveal>
            <Reveal delay={160}><article className="step"><span className="step-n">3</span><StickerShield className="step-art" /><h3>Doubt becomes a draft</h3><p>An unclear number or two matching customers waits as an amber Voice Draft. Zaro asks one short question and never guesses.</p></article></Reveal>
            <Reveal delay={240}><article className="step"><span className="step-n">4</span><StickerReceipt className="step-art" /><h3>The loop closes</h3><p>An itemised receipt with a UPI pay link is ready to send on WhatsApp. When the customer pays, the reminder cancels itself.</p></article></Reveal>
          </div>
        </Section>

        {/* On Your Phone Section */}
        <Section id="hand" className="hand">
          <div className="hand-grid">
            <Parallax className="hand-visual">
              <div className="blob blob-c" aria-hidden="true" />
              <Image unoptimized className="hand-photo" src="/photos/phone-hand.webp" width={641} height={894} sizes="(max-width: 700px) 80vw, 360px" alt="A hand holding a phone that shows a verified Zaro entry, an itemised receipt and a Send on WhatsApp button" />
              <Floaty Art={StickerReceipt} anim="b" depth={20} delay={-1} pop={0.2} rot={-8} style={{ width: 84, top: "6%", left: "-4%" }} />
              <Floaty Art={StickerCoin} anim="c" depth={26} delay={-2} pop={0.4} rot={10} style={{ width: 72, bottom: "22%", right: "-2%" }} />
              <span className="callout co-1">Verified</span>
              <span className="callout co-2">Itemised receipt</span>
              <span className="callout co-3">Reminder cancelled · paid</span>
            </Parallax>
            <Reveal>
              <p className="eyebrow">On your phone</p>
              <h2 className="h-sec">Your counter, in your pocket.</h2>
              <p className="sub">Zaro runs in the browser on any phone. Add it to your home screen and it opens like an app.</p>
              <ol className="hand-steps">
                <li><b>Tap the mic.</b> Say the sale.</li>
                <li><b>Check the one thing</b> Zaro isn’t sure about.</li>
                <li><b>Send the itemised bill</b> on WhatsApp.</li>
              </ol>
              <a className="btn btn-ink btn-lg" href="#demo">Try it live</a>
            </Reveal>
          </div>
        </Section>

        {/* Trust Section */}
        <Section id="trust" className="trust">
          <Reveal><p className="eyebrow eyebrow-light">Trust</p><h2 className="h-sec h-light">Built so a wrong number can’t slip in.</h2>
            <p className="sub sub-light">Money needs more than a good guess. Every entry goes through three checks before it touches the ledger.</p></Reveal>
          <div className="cards3">
            <Reveal><article className="tcard"><span className="tag tag-ok">Verified</span><h3>Confidence gate</h3><p>Nothing commits below 85% confidence. Two customers match? A number is unclear? It waits as a Voice Draft.</p></article></Reveal>
            <Reveal delay={90}><article className="tcard"><span className="tag tag-draft">Voice Draft</span><h3>Maker and checker</h3><p>Zaro reads the entry back. You say “haan”, or fix just the one field: “Total 165 hai”.</p></article></Reveal>
            <Reveal delay={180}><article className="tcard"><span className="tag tag-line">Audit trail</span><h3>Every step kept</h3><p>Raw words, fixes, fields and the decision, saved with each entry so any bill can be explained.</p></article></Reveal>
          </div>
          <Reveal delay={120}><p className="trust-note">If an AI model ever suggests a number you never said, Zaro throws it out.</p></Reveal>
        </Section>

        {/* Who It's For Section */}
        <Section id="built-for" className="built">
          <div className="who-grid">
            <Reveal>
              <figure className="poster">
                <Image unoptimized src="/photos/gupta-kirana.webp" width={736} height={1104} sizes="(max-width: 900px) 80vw, 380px" alt="Illustration of a busy neighbourhood kirana store with three children at the counter and a Hindi signboard reading Gupta Kirana Store" />
                <figcaption>Gupta Kirana, our demo shop</figcaption>
              </figure>
            </Reveal>
            <div>
              <Reveal><p className="eyebrow">Who it’s for</p><h2 className="h-sec">Made for counters like these.</h2>
                <p className="sub">The engine is the same everywhere. Each shop just brings its own vocabulary.</p></Reveal>
              <div className="who-cards">
                <Reveal><article className="bcard"><StickerJar className="b-art" /><div><h3>Kirana stores</h3><p>Chawal, atta, tel and a hundred nicknames for regulars.</p></div></article></Reveal>
                <Reveal delay={90}><article className="bcard"><StickerCapsule className="b-art" /><div><h3>Chemists</h3><p>Fast, itemised credit for the customers you see every month.</p></div></article></Reveal>
                <Reveal delay={180}><article className="bcard"><StickerWrench className="b-art" /><div><h3>Hardware shops</h3><p>Bills with many small items, where typing is the slowest part.</p></div></article></Reveal>
              </div>
            </div>
          </div>
        </Section>

        {/* Closing CTA */}
        <Section className="closing">
          <Reveal>
            <CounterScene className="closing-scene" />
            <h2 className="h-sec closing-title">Your khata, <em>in your voice.</em></h2>
            <div className="cta-row cta-center"><a className="btn btn-ink btn-lg" href="#demo">Try it live</a></div>
          </Reveal>
        </Section>
      </main>

      <footer className="lfoot">
        <div className="wrap">
          <div className="lfoot-top">
            <p>Built for India Runs on Voice (Scaler × Wispr). Demo data is fictional. Today Zaro understands Hindi, English and mixed Hinglish, in Roman or Devanagari script.</p>
            <a className="link" href="#top">Back to top ↑</a>
          </div>
          <LogoInView fluid accent decorative className="giant-logo" />
          <p className="lfoot-tag">Voice-to-action fintech engine</p>
        </div>
      </footer>
    </>
  );
}
