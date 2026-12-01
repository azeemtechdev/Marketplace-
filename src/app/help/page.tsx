import type { Metadata } from "next";
import Link from "next/link";
import { Contact } from "@/components/Contact";
import { Doc, DocSection } from "@/components/Doc";
import { APP_NAME } from "@/lib/config";

export const metadata: Metadata = { title: "Help and safety" };

export default function HelpPage() {
  return (
    <Doc
      title="Help and safety"
      intro={
        <p>
          {APP_NAME} is a market: sellers run their own stores and you deal with them directly.
          These tips keep buying and selling safe, and tell you what to do when something goes
          wrong.
        </p>
      }
    >
      <DocSection title="Contact us">
        <Contact />
        <p>
          For a problem with a particular store, product or chat message, use the{" "}
          <strong>Report</strong> link on that store, product or message. It reaches us faster
          and shows us exactly what you mean.
        </p>
      </DocSection>

      <DocSection title="Buying safely">
        <ul>
          <li>
            <strong>Prefer stores with the Verified badge.</strong> We have checked who is behind
            them.
          </li>
          <li>
            <strong>Keep the conversation in the app.</strong> Chat and place your order here so
            there is a record if anything goes wrong.
          </li>
          <li>
            <strong>Pay on delivery when you can.</strong> Look at the item before you pay.
          </li>
          <li>
            <strong>Be careful with transfers.</strong> Only send money to an account you agreed
            in the chat with the seller. Never pay a &ldquo;fee&rdquo; to release an order.
          </li>
          <li>
            <strong>If a price looks too good to be true, it usually is.</strong>
          </li>
          <li>
            Tap <strong>I have received it</strong> on your order only after the item is in your
            hands.
          </li>
        </ul>
      </DocSection>

      <DocSection title="Selling safely">
        <ul>
          <li>Describe items honestly and use your own photos.</li>
          <li>
            Confirm an order only when you have the item. Confirming takes it out of your stock.
          </li>
          <li>Agree the delivery fee and payment in the chat before you send anything.</li>
          <li>Check that a transfer has really arrived in your account before you release goods.</li>
          <li>Reply quickly. Buyers move on when they do not hear back.</li>
        </ul>
      </DocSection>

      <DocSection title="What may not be sold">
        <ul>
          <li>Anything illegal to sell in Nigeria, and anything stolen</li>
          <li>Weapons, ammunition and explosives</li>
          <li>Illegal drugs, and medicines that need a prescription</li>
          <li>Counterfeit or pirated goods</li>
          <li>Human remains, body parts, and protected wildlife or its products</li>
          <li>Adult content and sexual services</li>
          <li>Money, financial products and &ldquo;investment&rdquo; schemes</li>
          <li>Hacked accounts, personal data and anything used for fraud</li>
        </ul>
        <p>We remove these listings and may suspend the store.</p>
      </DocSection>

      <DocSection title="Common questions">
        <p>
          <strong>How do I pay?</strong> You pay the seller directly, on delivery or by transfer,
          as the two of you agree. {APP_NAME} does not collect or hold the money.
        </p>
        <p>
          <strong>Can I cancel an order?</strong> Yes, any time before the seller confirms it.
          After that, message the seller.
        </p>
        <p>
          <strong>How do I open a store?</strong> Create an account, then go to{" "}
          <Link href="/sell" className="link">
            Sell
          </Link>
          . It is free and takes about two minutes.
        </p>
        <p>
          <strong>How do I get the Verified badge?</strong> Open your store, add your phone number
          and a few products, then contact us. We will call you to confirm your details.
        </p>
        <p>
          <strong>How do I stop the emails?</strong> Open{" "}
          <Link href="/account" className="link">
            Account
          </Link>{" "}
          and untick &ldquo;Email me about orders and messages&rdquo;.
        </p>
        <p>
          <strong>How do I delete my account?</strong> Contact us from the email address on the
          account and we will delete it. See the{" "}
          <Link href="/privacy" className="link">
            privacy policy
          </Link>{" "}
          for what is removed and what we must keep.
        </p>
      </DocSection>
    </Doc>
  );
}
