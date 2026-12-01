import type { Metadata } from "next";
import Link from "next/link";
import { Contact } from "@/components/Contact";
import { Doc, DocSection } from "@/components/Doc";
import { APP_NAME, COMPANY_NAME, LEGAL_UPDATED } from "@/lib/config";

export const metadata: Metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <Doc
      title="Privacy policy"
      updated={LEGAL_UPDATED}
      intro={
        <p>
          This explains what {COMPANY_NAME} (&ldquo;we&rdquo;) collects when you use {APP_NAME},
          why, who can see it, and the choices you have. We handle personal data in line with the
          Nigeria Data Protection Act 2023.
        </p>
      }
    >
      <DocSection title="What we collect">
        <ul>
          <li>
            <strong>Account details:</strong> your name, email address and phone number, and a
            password (stored in scrambled form; we cannot read it).
          </li>
          <li>
            <strong>Store details, if you sell:</strong> store name, description, section, logo
            and banner, state and city, and optionally your shop address and phone numbers.
          </li>
          <li>
            <strong>Listings:</strong> product names, descriptions, prices, stock and photos.
          </li>
          <li>
            <strong>Orders:</strong> what was ordered, the amount, the delivery address and phone
            number you gave, and how the order progressed.
          </li>
          <li>
            <strong>Chats:</strong> the messages and photos you send to a seller or customer.
          </li>
          <li>
            <strong>Reviews and reports</strong> that you write.
          </li>
          <li>
            <strong>Which store&apos;s link you signed up through</strong>, if any, so that the
            seller can see how many people joined through their link (a number only, not who).
          </li>
          <li>
            <strong>Technical details</strong> needed to run the service, such as your sign-in
            session and basic server records of requests.
          </li>
        </ul>
        <p>We do not ask for or store bank card details, because payments happen outside the app.</p>
      </DocSection>

      <DocSection title="Why we use it">
        <ul>
          <li>To run your account and let you buy, sell, chat and order (to carry out our agreement with you).</li>
          <li>To email you about your orders and messages (you can switch these emails off on your Account page).</li>
          <li>To keep the market safe: handling reports, preventing fraud and spam, and verifying sellers (our legitimate interest, and yours).</li>
          <li>To meet legal duties, such as answering a lawful request from an authority.</li>
        </ul>
        <p>We do not sell your personal data, and we do not use it for advertising.</p>
      </DocSection>

      <DocSection title="Who can see what">
        <ul>
          <li>
            <strong>Everyone:</strong> stores (name, description, section, logo, state and city,
            rating), product listings, and reviews with the reviewer&apos;s first name.
          </li>
          <li>
            <strong>The seller you order from:</strong> your name and the delivery address and
            phone number you entered for that order.
          </li>
          <li>
            <strong>The person you chat with:</strong> your messages and photos in that chat.
          </li>
          <li>
            <strong>Only you and our admin team:</strong> your phone number, your saved address,
            and a seller&apos;s shop address and phone numbers.
          </li>
          <li>
            <strong>Our admin team:</strong> orders, when needed to sort out a problem, and
            reports. We do not read private chats. If a message is reported, we see a copy of that
            one message.
          </li>
        </ul>
      </DocSection>

      <DocSection title="Companies that help us run the service">
        <p>
          We use a small number of service providers who store or process data for us and only on
          our instructions: a database and file-storage provider (Supabase), a website hosting
          provider, and an email delivery provider. Their servers may be outside Nigeria, so your
          data may be stored or processed in other countries. We choose providers that protect
          data to a recognised standard.
        </p>
      </DocSection>

      <DocSection title="Cookies">
        <p>
          We use only the cookies needed to keep you signed in and to keep the site secure. We do
          not use advertising or tracking cookies.
        </p>
      </DocSection>

      <DocSection title="How long we keep it">
        <ul>
          <li>Your account and its contents are kept while the account is open.</li>
          <li>
            When an account is deleted we remove the profile, store, listings, photos, chats
            and reviews. Orders stay as a record for the other person in the sale, but they no
            longer point to you, and your delivery address, phone number and note are wiped
            from them.
          </li>
        </ul>
      </DocSection>

      <DocSection title="Your rights">
        <p>Under Nigerian data protection law you can ask us to:</p>
        <ul>
          <li>give you a copy of the personal data we hold about you;</li>
          <li>correct anything that is wrong (most of it you can edit yourself on your Account and store pages);</li>
          <li>delete your account and personal data;</li>
          <li>stop or limit a particular use of your data, or withdraw a consent you gave.</li>
        </ul>
        <p>
          Contact us using the details below. We will answer promptly, and within the time the
          law requires. If you are not satisfied, you can complain to the Nigeria Data Protection
          Commission.
        </p>
      </DocSection>

      <DocSection title="Keeping it safe">
        <p>
          Data is sent over encrypted connections, and access rules in our database limit each
          person to what they are meant to see. No service can promise perfect security, so please
          use a password you do not use anywhere else, and never share it.
        </p>
      </DocSection>

      <DocSection title="Children">
        <p>
          {APP_NAME} is for adults. We do not knowingly collect data from anyone under 18 without
          a parent or guardian&apos;s agreement.
        </p>
      </DocSection>

      <DocSection title="Changes and contact">
        <p>
          If we change this policy we will update the date at the top and, for important changes,
          tell you in the app or by email. Our{" "}
          <Link href="/terms" className="link">
            terms of use
          </Link>{" "}
          also apply.
        </p>
        <Contact />
      </DocSection>
    </Doc>
  );
}
