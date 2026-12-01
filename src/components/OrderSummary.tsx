"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { formatNaira } from "@/lib/config";

/** Quantity buttons with a running total. Posts as the "quantity" field. */
export function OrderSummary({
  price,
  max,
  initial = 1,
}: {
  price: number;
  max: number;
  initial?: number;
}) {
  const [quantity, setQuantity] = useState(Math.min(Math.max(initial, 1), Math.max(max, 1)));
  const button =
    "flex h-10 w-10 items-center justify-center rounded-xl text-slate-700 transition hover:bg-slate-100 disabled:opacity-30";
  return (
    <div className="space-y-4">
      <input type="hidden" name="quantity" value={quantity} />
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="label">Quantity</p>
          <p className="hint !mt-0.5">{max} in stock</p>
        </div>
        <div className="flex items-center gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-card">
          <button
            type="button"
            className={button}
            onClick={() => setQuantity((value) => value - 1)}
            disabled={quantity <= 1}
            aria-label="One less"
          >
            <Minus className="h-4 w-4" aria-hidden />
          </button>
          <output className="w-8 text-center text-base font-bold">{quantity}</output>
          <button
            type="button"
            className={button}
            onClick={() => setQuantity((value) => value + 1)}
            disabled={quantity >= max}
            aria-label="One more"
          >
            <Plus className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>
      <dl className="space-y-2 border-t border-slate-100 pt-4 text-sm">
        <div className="flex justify-between">
          <dt className="text-slate-500">
            {quantity} × {formatNaira(price)}
          </dt>
          <dd className="font-semibold">{formatNaira(price * quantity)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-slate-500">Delivery</dt>
          <dd className="text-slate-500">Agreed with seller</dd>
        </div>
        <div className="flex items-baseline justify-between border-t border-slate-100 pt-3">
          <dt className="text-base font-bold">Total</dt>
          <dd className="text-2xl font-extrabold tracking-tight" aria-live="polite">
            {formatNaira(price * quantity)}
          </dd>
        </div>
      </dl>
    </div>
  );
}
