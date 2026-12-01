import { Mail, MessageCircle } from "lucide-react";
import { SUPPORT_EMAIL, SUPPORT_WHATSAPP } from "@/lib/config";

/** How to reach the market team. Reads the contact details from the settings. */
export function Contact() {
  if (!SUPPORT_EMAIL && !SUPPORT_WHATSAPP) {
    return (
      <p className="rounded-xl bg-gold-100 px-3.5 py-3 text-sm text-amber-900">
        Contact details will be added here soon.
      </p>
    );
  }
  return (
    <ul className="!space-y-2">
      {SUPPORT_EMAIL && (
        <li className="!ml-0 flex !list-none items-center gap-2.5 !pl-0">
          <Mail className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
          <a href={`mailto:${SUPPORT_EMAIL}`} className="link break-all">
            {SUPPORT_EMAIL}
          </a>
        </li>
      )}
      {SUPPORT_WHATSAPP && (
        <li className="!ml-0 flex !list-none items-center gap-2.5 !pl-0">
          <MessageCircle className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
          <a
            href={`https://wa.me/${SUPPORT_WHATSAPP}`}
            target="_blank"
            rel="noopener noreferrer"
            className="link"
          >
            WhatsApp +{SUPPORT_WHATSAPP}
          </a>
        </li>
      )}
    </ul>
  );
}
