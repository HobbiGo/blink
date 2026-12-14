export interface LiveGiftItem {
  code: string;
  label: string;
  imageSrc: string;
  coinPrice: number;
  moneyLabel: string;
}

export const BLIN9_LIVE_GIFTS: LiveGiftItem[] = [
  {
    code: "rose",
    label: "Mawar",
    imageSrc: "/gifts/rose.png",
    coinPrice: 10,
    moneyLabel: "10 poin virtual",
  },
  {
    code: "spark",
    label: "Spark",
    imageSrc: "/gifts/spark.png",
    coinPrice: 50,
    moneyLabel: "50 poin virtual",
  },
  {
    code: "crown",
    label: "Mahkota",
    imageSrc: "/gifts/crown.png",
    coinPrice: 200,
    moneyLabel: "200 poin virtual",
  },
];

// Emoji fallback is used until the matching image assets are added under /public/gifts.
export const LIVE_GIFT_ICONS: Record<string, string> = {
  rose: "🌹",
  spark: "✨",
  crown: "👑",
};
