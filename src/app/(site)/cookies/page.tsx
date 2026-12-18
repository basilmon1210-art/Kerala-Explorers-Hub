import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Cookie Policy | Kerala Explorer Hub",
  description: "Learn how Kerala Explorer Hub uses cookies and how you can manage your preferences.",
};

export default function CookiePolicyPage() {
  return (
    <div>
      <section className="relative flex h-64 items-center justify-center overflow-hidden bg-deep-charcoal text-center sm:h-72">
        <div className="absolute inset-0 bg-gradient-to-b from-deep-charcoal via-deep-charcoal/70 to-deep-charcoal/85" />
        <div className="relative px-4">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-kerala-green">
            Home · Cookie Policy
          </p>
          <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
            Cookie Policy
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm text-white/75">
            How we use cookies and your choices
          </p>
        </div>
      </section>
      <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <div className="prose prose-lg max-w-none">
          <section className="mb-12">
            <h2>1. What Are Cookies</h2>
            <p>
              Cookies are small text files that are stored on your device when you visit websites. They help us provide you with a better experience by remembering your preferences and understanding how you use our platform.
            </p>
          </section>

          <section className="mb-12">
            <h2>2. Essential Cookies</h2>
            <p>
              These cookies are necessary for the platform to function. They enable:
            </p>
            <ul>
              <li>User authentication and session management</li>
              <li>Security features and fraud prevention</li>
              <li>Remembering your consent preferences</li>
            </ul>
            <p>
              These cookies cannot be disabled as they are required for the platform to operate.
            </p>
          </section>

          <section className="mb-12">
            <h2>3. Optional Cookies</h2>
            <p>
              These cookies enhance your experience but are not required. They include:
            </p>
            <ul>
              <li>
                <strong>Analytics:</strong> Help us understand how visitors use our platform so we can improve it
              </li>
              <li>
                <strong>Preferences:</strong> Remember your settings and personalization choices
              </li>
            </ul>
            <p>
              You can choose to accept or decline these cookies through our cookie consent banner.
            </p>
          </section>

          <section className="mb-12">
            <h2>4. Third-Party Cookies</h2>
            <p>
              We use the following third-party services that may set cookies:
            </p>
            <ul>
              <li>
                <strong>Firebase (Google):</strong> For authentication, database, and storage services
              </li>
              <li>
                <strong>Google Fonts:</strong> For font delivery (network requests only, no tracking cookies)
              </li>
            </ul>
            <p>
              These services have their own privacy policies and cookie practices. We encourage you to review them.
            </p>
          </section>

          <section className="mb-12">
            <h2>5. Managing Your Cookie Preferences</h2>
            <p>
              You can manage your cookie preferences in the following ways:
            </p>
            <ul>
              <li>
                <strong>Cookie Banner:</strong> Use the consent banner that appears when you first visit
              </li>
              <li>
                <strong>Browser Settings:</strong> Most browsers allow you to block or delete cookies
              </li>
              <li>
                <strong>Change Preferences:</strong> Clear your browser data and revisit to see the consent banner again
              </li>
            </ul>
            <p>
              Note that blocking essential cookies may prevent the platform from functioning correctly.
            </p>
          </section>

          <section className="mb-12">
            <h2>6. Cookie Duration</h2>
            <p>
              Essential cookies are stored for the duration of your session or as needed for authentication. Optional cookies are stored for up to 1 year, unless you choose to delete them earlier.
            </p>
          </section>

          <section>
            <h2>7. Updates to This Policy</h2>
            <p>
              We may update this cookie policy from time to time. We will notify users of significant changes by posting the new policy on our platform and updating the &quot;Last Updated&quot; date.
            </p>
            <p className="text-sm text-muted">
              Last Updated: October 3, 2026
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
