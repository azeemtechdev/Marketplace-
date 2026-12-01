import { startChat } from "@/app/messages/actions";

export function ChatButton({
  storeId,
  productId,
  back,
  label = "Chat with seller",
  outline,
}: {
  storeId: string;
  productId?: string;
  back: string; // page to return to if the chat cannot be opened
  label?: string;
  outline?: boolean;
}) {
  return (
    <form action={startChat}>
      <input type="hidden" name="store_id" value={storeId} />
      {productId && <input type="hidden" name="product_id" value={productId} />}
      <input type="hidden" name="back" value={back} />
      <button className={outline ? "btn-outline" : "btn"}>{label}</button>
    </form>
  );
}
