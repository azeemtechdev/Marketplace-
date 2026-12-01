import { MessageCircle } from "lucide-react";
import { startChat } from "@/app/messages/actions";

export function ChatButton({
  storeId,
  productId,
  back,
  label = "Chat with seller",
  outline,
  className = "",
  formClassName = "",
}: {
  storeId: string;
  productId?: string;
  back: string; // page to return to if the chat cannot be opened
  label?: string;
  outline?: boolean;
  className?: string;
  formClassName?: string;
}) {
  return (
    <form action={startChat} className={formClassName}>
      <input type="hidden" name="store_id" value={storeId} />
      {productId && <input type="hidden" name="product_id" value={productId} />}
      <input type="hidden" name="back" value={back} />
      <button className={`${outline ? "btn-outline" : "btn"} ${className}`}>
        <MessageCircle className="h-[18px] w-[18px]" aria-hidden />
        {label}
      </button>
    </form>
  );
}
