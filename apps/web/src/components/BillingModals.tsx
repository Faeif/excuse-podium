import { useLiveTalkEnabled } from '../features/room-setup/useLiveTalkEnabled.ts'
import type { CoinWallet } from '../voice/useCoinWallet.ts'
import { CoinShopModal } from './CoinShopModal.tsx'
import { PromoCodeModal } from './PromoCodeModal.tsx'
import { VipClubModal } from './VipClubModal.tsx'

/** The coin shop and what opens from it, for any page that has a wallet. */
export function BillingModals({
  billing,
  onSignIn,
}: {
  billing: CoinWallet
  onSignIn: () => void
}) {
  const liveTalkEnabled = useLiveTalkEnabled()
  return (
    <>
      <CoinShopModal
        open={billing.coinShopOpen}
        wallet={billing.wallet}
        liveTalkEnabled={liveTalkEnabled}
        unauthorized={billing.walletUnauthorized}
        onSignIn={onSignIn}
        catalog={billing.catalog}
        currency={billing.currency}
        onCurrencyChange={billing.setCurrency}
        isClaimingDaily={billing.isClaimingDaily}
        isClaimingPassDaily={billing.isClaimingPassDaily}
        onClaimDaily={() => void billing.claimDailyCheckin()}
        onClaimPassDaily={() => void billing.claimPassDaily()}
        checkoutPackId={billing.checkoutPackId}
        errorCode={billing.billingError}
        onBuy={(packId) => void billing.startCheckout(packId, billing.currency)}
        onOpenPromo={billing.openPromoModal}
        onOpenVip={billing.openVipModal}
        onClose={billing.closeCoinShop}
      />
      <VipClubModal
        open={billing.vipModalOpen}
        vip={billing.wallet?.vip ?? null}
        tiers={billing.catalog?.vipTiers ?? []}
        onClose={billing.closeVipModal}
      />
      <PromoCodeModal
        open={billing.promoModalOpen}
        onRedeem={billing.redeemPromoCode}
        onClose={billing.closePromoModal}
      />
    </>
  )
}
