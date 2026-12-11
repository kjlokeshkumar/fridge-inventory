import Link from 'next/link';

export default function Home() {
  return (
    <div
      style={{
        maxWidth: 720,
        margin: '32px auto',
        padding: '28px 24px',
        background: '#ffffff',
        borderRadius: 16,
        border: '1.5px solid rgba(45, 110, 119, 0.22)',
        boxShadow: '0 6px 24px rgba(31, 26, 23, 0.06)',
        color: '#1f1a17',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
        <img
          src="/images/recipes/thakkali-ounty.jpg"
          alt="Sourashtra Chef"
          width={56}
          height={56}
          style={{
            width: 56,
            height: 56,
            borderRadius: 14,
            objectFit: 'cover',
            border: '1.5px solid rgba(45, 110, 119, 0.28)',
          }}
        />
        <div>
          <h1 style={{ margin: 0, fontSize: '1.6rem', fontWeight: 700, letterSpacing: '-0.02em' }}>
            Sourashtra <span style={{ color: '#245961' }}>Chef</span>
          </h1>
          <p style={{ margin: '4px 0 0', color: '#5c4d42', fontSize: '0.95rem' }}>
            AI-powered Fridge &amp; Pantry Companion for Android &amp; iOS
          </p>
        </div>
      </div>

      <p style={{ fontSize: '1rem', lineHeight: 1.6, color: '#1f1a17', marginBottom: 20 }}>
        Sourashtra Chef is a mobile-first kitchen app built to scan your fridge and pantry right from
        your phone, generate 7-day authentic Sourashtra meal plans, and automatically build your{' '}
        <strong>To Buy</strong> shopping list.
      </p>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 12,
          marginBottom: 24,
        }}
      >
        <div
          style={{
            background: '#fffdf6',
            border: '1px solid rgba(45, 110, 119, 0.2)',
            borderRadius: 12,
            padding: '14px 16px',
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: 4, color: '#245961' }}>
            AI Fridge &amp; Pantry Scan
          </div>
          <div style={{ fontSize: '0.88rem', color: '#5c4d42', lineHeight: 1.45 }}>
            Snap a photo in your kitchen to stock Fridge &amp; Pantry items automatically.
          </div>
        </div>

        <div
          style={{
            background: '#fffdf6',
            border: '1px solid rgba(45, 110, 119, 0.2)',
            borderRadius: 12,
            padding: '14px 16px',
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: 4, color: '#245961' }}>
            7-Day Sourashtra Meal Plan
          </div>
          <div style={{ fontSize: '0.88rem', color: '#5c4d42', lineHeight: 1.45 }}>
            329+ curated Sourashtra &amp; South Indian recipes with Veg / Non-Veg / Both filters.
          </div>
        </div>

        <div
          style={{
            background: '#fffdf6',
            border: '1px solid rgba(45, 110, 119, 0.2)',
            borderRadius: 12,
            padding: '14px 16px',
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: 4, color: '#245961' }}>
            Smart To Buy List
          </div>
          <div style={{ fontSize: '0.88rem', color: '#5c4d42', lineHeight: 1.45 }}>
            Automatically computes missing Fridge &amp; Pantry items from your 7-day meal plan.
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <a
          href="https://play.google.com/store/apps/details?id=com.fridge.ai"
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '12px 20px',
            borderRadius: 10,
            background: '#245961',
            color: '#ffffff',
            fontWeight: 700,
            fontSize: '0.95rem',
            textDecoration: 'none',
          }}
        >
          Get it on Google Play
        </a>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '12px 20px',
            borderRadius: 10,
            background: '#f6eadb',
            color: '#5c4d42',
            border: '1px solid rgba(45, 110, 119, 0.25)',
            fontWeight: 600,
            fontSize: '0.95rem',
          }}
        >
          iOS App Store (TestFlight / Coming Soon)
        </span>
      </div>

      <div style={{ fontSize: '0.85rem', color: '#5c4d42', borderTop: '1px solid #f0e6d6', paddingTop: 14 }}>
        Web access is limited to mobile app account authentication, privacy, and support.{' '}
        <Link href="/privacy" style={{ color: '#245961', fontWeight: 600 }}>
          Privacy Policy
        </Link>{' '}
        ·{' '}
        <Link href="/delete-account" style={{ color: '#245961', fontWeight: 600 }}>
          Delete Account
        </Link>
      </div>
    </div>
  );
}
