import type { Metadata } from "next";
import Link from "next/link";
import { Contact } from "@/components/Contact";
import { Doc, DocSection } from "@/components/Doc";
import { APP_NAME, COMPANY_NAME, LEGAL_UPDATED } from "@/lib/config";

export const metadata: Metadata = { title: "Terms of use" };

export default function TermsPage() {
  return (
    <Doc
      title="Terms of use"
      updated={LEGAL_UPDATED}
      intro={
        <p>
          These terms are the agreement between you and {COMPANY_NAME} (&ldquo;we&rdquo;,
          &ldquo;us&rdquo;) for using {APP_NAME}. By creating an account or using the market you
          agree to them. If you do not agree, please do not use {APP_NAME}.
        </p>
      }
    >
      <DocSection title="1. What this market is">
        <p>
          {APP_NAME} is a place where independent sellers run their own stores and buyers find
          them, chat with them and place orders.
        </p>
        <ul>
          <li>
            <strong>We are not the seller.</strong> Each sale is an agreement between the buyer
            and the seller. The seller is responsible for the item, its description, its price
            and its delivery.
          </li>
          <li>
            <strong>We do not handle the money.</strong> Buyers pay sellers directly, on delivery
            or by transfer. We do not collect, hold or refund payments.
          </li>
          <li>
            A <strong>Verified</strong> badge means we checked who is behind a store. It is not a
            guarantee of any item or sale.
          </li>
        </ul>
      </DocSection>

      <DocSection title="2. Your account">
        <ul>
          <li>You must be at least 18, or have a parent or guardian who agrees to these terms.</li>
          <li>Give your real name and contact details, and keep them up to date.</li>
          <li>Keep your password to yourself. You are responsible for what is done with your account.</li>
          <li>One person, one account. A seller may run one store.</li>
        </ul>
      </DocSection>

      <DocSection title="3. If you sell">
        <ul>
          <li>Only list items that you own or have the right to sell, and that are legal to sell in Nigeria.</li>
          <li>Describe items truthfully: condition, price, what is included. Use photos of the actual item where you can.</li>
          <li>Keep your stock numbers correct, and honour orders you have confirmed.</li>
          <li>Tell the buyer the delivery fee and how to pay before you send anything.</li>
          <li>You are responsible for any taxes, licences and consumer-protection duties that apply to your business.</li>
        </ul>
      </DocSection>

      <DocSection title="4. If you buy">
        <ul>
          <li>An order is a request to buy. It is agreed when the seller confirms it.</li>
          <li>You can cancel an order before the seller confirms it.</li>
          <li>Pay the seller as the two of you agreed, and be available to receive the delivery.</li>
          <li>Only tap &ldquo;I have received it&rdquo; when you have the item.</li>
        </ul>
      </DocSection>

      <DocSection title="5. What is not allowed">
        <ul>
          <li>
            Selling prohibited items. The list is on the{" "}
            <Link href="/help" className="link">
              Help and safety
            </Link>{" "}
            page.
          </li>
          <li>Fraud of any kind, including taking payment and not delivering, or placing orders you do not intend to honour.</li>
          <li>Fake reviews, including reviewing your own store or paying for reviews.</li>
          <li>Harassment, threats, hate speech or sexual content in chats, listings or reviews.</li>
          <li>Spam, and copying other people&apos;s listings, photos or personal details.</li>
          <li>Trying to break, overload or get around the security of the service.</li>
        </ul>
      </DocSection>

      <DocSection title="6. Your content">
        <p>
          You keep ownership of what you post: listings, photos, messages and reviews. You give us
          permission to store it and show it as part of running {APP_NAME}, for example showing
          your products to buyers and your store&apos;s preview when its link is shared. You must
          have the right to post it.
        </p>
        <p>
          Chats are private between the two people in them. We do not read them. If someone
          reports a message, we see a copy of that one message so that we can act on the report.
        </p>
      </DocSection>

      <DocSection title="7. Reviews">
        <p>
          Reviews must come from real orders and reflect your honest experience. We may remove a
          review that breaks these terms.
        </p>
      </DocSection>

      <DocSection title="8. Suspending and closing accounts">
        <p>
          We may hide a listing, suspend a store or close an account that breaks these terms, puts
          other people at risk, or is the subject of credible reports. Where we reasonably can, we
          will tell you why. You may stop using {APP_NAME} and ask us to delete your account at
          any time.
        </p>
      </DocSection>

      <DocSection title="9. Fees">
        <p>
          Using {APP_NAME} is free at the moment. If we introduce fees, we will tell you clearly
          before they apply to you, and you can choose whether to continue.
        </p>
      </DocSection>

      <DocSection title="10. Problems between buyers and sellers">
        <p>
          Try to resolve it with the other person in the chat first. If that fails, report the
          store, product or message. We will look at every report and may warn, suspend or remove
          a store, but we are not a party to the sale and cannot force a refund or a delivery.
        </p>
      </DocSection>

      <DocSection title="11. Our responsibility">
        <p>
          We work to keep {APP_NAME} available and safe, but we provide it as it is. We do not
          promise that it will never be interrupted, or that every seller, buyer or listing is
          genuine.
        </p>
        <p>
          As far as the law allows, we are not liable for losses that come from dealings between
          buyers and sellers, including items that are not delivered, not as described or faulty.
          Nothing in these terms takes away rights that you have under Nigerian law and that
          cannot be given up by agreement, including your rights as a consumer.
        </p>
      </DocSection>

      <DocSection title="12. Changes to these terms">
        <p>
          We may update these terms as the market grows. We will change the date at the top and,
          for important changes, tell you in the app or by email. Continuing to use {APP_NAME}{" "}
          after a change means you accept the new terms.
        </p>
      </DocSection>

      <DocSection title="13. Law and contact">
        <p>These terms are governed by the laws of the Federal Republic of Nigeria.</p>
        <Contact />
      </DocSection>
    </Doc>
  );
}
