import { Button } from '@/shared/ui/button';
import { ProductMark } from '@/shared/ui/product-mark';
import { useAuth } from './auth-context';

/** Screen 1 · Sign in (UI_UX_GUIDELINES §4.1). */
export function SignInPage() {
  const { signIn, status, error } = useAuth();

  return (
    <div className="flex min-h-full flex-wrap bg-surface">
      <section className="flex min-w-0 flex-[1_1_560px] flex-col gap-10 bg-ink px-14 py-12 text-surface">
        <div className="flex items-center gap-2.5">
          <ProductMark size={30} />
          <span className="text-[15px] font-semibold">Sales Insight Studio</span>
        </div>
        <div className="flex max-w-[520px] flex-col gap-4">
          <h1 className="m-0 text-[44px] font-semibold leading-[1.08] tracking-tight text-balance">
            From sales workbook to customer-ready deck.
          </h1>
          <p className="m-0 max-w-[46ch] text-base opacity-70">
            Every number on every slide stays linked to the Excel cell it came from.
          </p>
        </div>
      </section>

      <section className="flex min-w-0 flex-[1_1_440px] items-center justify-center px-6 py-12">
        <div className="flex w-full max-w-[380px] flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h2 className="m-0 text-[26px] font-semibold">Sign in</h2>
            <p className="m-0 text-sm text-ink-2">
              Use your company account. You'll be signed in with single sign-on; no separate
              password.
            </p>
          </div>
          <Button
            variant="accept"
            size="lg"
            onClick={() => void signIn()}
            disabled={status === 'loading'}
          >
            Continue with company account
          </Button>
          {error ? (
            <p
              role="alert"
              className="m-0 rounded-[var(--radius-panel)] border border-critical bg-critical-wash px-3.5 py-2.5 text-critical"
            >
              {error}
            </p>
          ) : null}
          <p className="m-0 rounded-[var(--radius-panel)] border border-rule bg-canvas px-3.5 py-3 text-xs text-ink-2">
            Access is managed by your IT administrator through Microsoft Entra ID.
          </p>
        </div>
      </section>
    </div>
  );
}
