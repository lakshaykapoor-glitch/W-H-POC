import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <div className="mx-auto flex max-w-[520px] flex-col gap-3 px-6 py-16">
      <h1 className="m-0 text-2xl font-semibold">There's nothing at this address</h1>
      <p className="m-0 text-ink-2">The page may have moved, or the link is incomplete.</p>
      <Link to="/" className="text-accent">
        Go to Home
      </Link>
    </div>
  );
}
