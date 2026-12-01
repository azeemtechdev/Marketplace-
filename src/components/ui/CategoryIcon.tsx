import {
  Armchair, Baby, BookOpen, BrickWall, Car, HeartPulse, Lamp, Laptop, Refrigerator,
  Shirt, ShoppingBag, ShoppingBasket, Smartphone, Sparkles, Tv, Wheat, type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  gadgets: Smartphone,
  electronics: Tv,
  computers: Laptop,
  furniture: Armchair,
  "interior-design": Lamp,
  "building-materials": BrickWall,
  "home-appliances": Refrigerator,
  fashion: Shirt,
  "shoes-bags": ShoppingBag,
  beauty: Sparkles,
  groceries: ShoppingBasket,
  "baby-kids": Baby,
  auto: Car,
  health: HeartPulse,
  "books-stationery": BookOpen,
  agriculture: Wheat,
};

/** Drawn icon for the built-in sections; sections added later use their emoji. */
export function CategoryIcon({
  slug,
  emoji,
  className = "h-6 w-6",
}: {
  slug: string;
  emoji?: string | null;
  className?: string;
}) {
  const Icon = ICONS[slug];
  if (Icon) return <Icon className={className} strokeWidth={1.75} aria-hidden />;
  return (
    <span aria-hidden className="text-xl leading-none">
      {emoji || "🛍️"}
    </span>
  );
}
