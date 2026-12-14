import { BLIN9_LIVE_GIFTS, LIVE_GIFT_ICONS } from "@/lib/liveGifts";

type LiveGiftTrayProps = {
  onSendGift: (giftCode: string) => void;
  sendingGiftCode?: string | null;
  disabled?: boolean;
};

export default function LiveGiftTray({
  onSendGift,
  sendingGiftCode = null,
  disabled = false,
}: LiveGiftTrayProps) {
  return (
    <section aria-label="Kirim gift virtual" className="rounded-xl border border-white/10 bg-[#0b1220] p-2.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold text-[#f2efe9]">Kirim Gift</h3>
        <span className="rounded-full border border-white/10 bg-[#141e32] px-2 py-1 text-[9px] font-semibold text-[#9aa7bc]">
          Poin virtual
        </span>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {BLIN9_LIVE_GIFTS.map((gift) => {
          const isSending = sendingGiftCode === gift.code;
          return (
            <button
              key={gift.code}
              type="button"
              disabled={disabled || sendingGiftCode !== null}
              onClick={() => onSendGift(gift.code)}
              aria-label={`Kirim ${gift.label}, ${gift.coinPrice} poin virtual`}
              className="flex min-w-0 flex-col items-center rounded-xl border border-white/10 bg-[#101a2e] px-1.5 py-2 transition hover:border-[#9aa7bc]/40 hover:bg-[#141e32] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span aria-hidden="true" className="text-2xl leading-8">
                {LIVE_GIFT_ICONS[gift.code] || "🎁"}
              </span>
              <span className="mt-1 max-w-full truncate text-[10px] font-bold text-[#f2efe9]">
                {gift.label}
              </span>
              <span className="mt-0.5 text-[9px] text-[#9aa7bc]">
                {isSending ? "Mengirim..." : gift.moneyLabel}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[9px] leading-4 text-[#728198]">
        Gift ini mencatat poin interaksi virtual, bukan saldo, pembayaran, atau uang yang dapat dicairkan.
      </p>
    </section>
  );
}
