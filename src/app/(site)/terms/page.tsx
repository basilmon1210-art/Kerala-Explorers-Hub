import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of Service | Kerala Explorer Hub",
  description: "Terms and conditions for using Kerala Explorer Hub, our community guidelines, and your rights and responsibilities.",
};

export default function TermsPage() {
  return (
    <div>
      <section className="relative flex h-64 items-center justify-center overflow-hidden bg-deep-charcoal text-center sm:h-72">
        <div className="absolute inset-0 bg-gradient-to-b from-deep-charcoal via-deep-charcoal/70 to-deep-charcoal/85" />
        <div className="relative px-4">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-kerala-green">
            Home · Terms
          </p>
          <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
            Terms of Service
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm text-white/75">
            Community guidelines and platform rules
          </p>
        </div>
      </section>
      <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <div className="prose prose-lg max-w-none">
          <section className="mb-12">
            <h2>1. Acceptance of Terms</h2>
            <p>
              By accessing or using Kerala Explorer Hub, you agree to be bound by these Terms of Service. If you do not agree to these terms, please do not use our platform.
            </p>
          </section>

          <section className="mb-12">
            <h2>2. Account Responsibilities</h2>
            <p>As a user of Kerala Explorer Hub, you agree to:</p>
            <ul>
              <li>Provide accurate and complete information when creating your account</li>
              <li>Maintain the security of your password and account</li>
              <li>Notify us immediately of any unauthorized use of your account</li>
              <li>Be responsible for all activities that occur under your account</li>
              <li>Not share your account credentials with others</li>
            </ul>
            <p>
              You are solely responsible for any activity that occurs under your account.
            </p>
          </section>

          <section className="mb-12">
            <h2>3. User-Submitted Content</h2>
            <p>By submitting content to Kerala Explorer Hub, you agree that:</p>
            <ul>
              <li>You own the content you submit and grant us a license to display it on our platform</li>
              <li>Your content will be visible to other users according to our privacy settings</li>
              <li>You represent that you have the right to submit the content and that it does not violate any laws or third-party rights</li>
              <li>We may moderate, edit, or remove content that violates these terms</li>
            </ul>
          </section>

          <section className="mb-12">
            <h2>4. Community Guidelines</h2>
            <p>To maintain a positive community, we prohibit:</p>
            <ul>
              <li>Harassment, hate speech, or discriminatory content</li>
              <li>Spam, misleading information, or false claims about destinations</li>
              <li>Infringing content (copyright violations, trademark misuse)</li>
              <li>Personal attacks or abusive behavior toward other users</li>
              <li>False or fabricated reviews, ratings, or testimonials</li>
              <li>Content that promotes illegal activities</li>
            </ul>
            <p>
              Violations may result in content removal, account suspension, or permanent banning.
            </p>
          </section>

          <section className="mb-12">
            <h2>5. Intellectual Property</h2>
            <p>
              Kerala Explorer Hub respects intellectual property rights. If you believe your content has been used without permission, please contact us with details.
            </p>
            <p>
              All Kerala Tourism brand assets, logos, and official materials remain the property of their respective owners. This platform is a community resource and is not affiliated with official government tourism bodies unless explicitly stated.
            </p>
          </section>

          <section className="mb-12">
            <h2>6. Platform Availability</h2>
            <p>
              We strive to keep Kerala Explorer Hub available and operational, but we do not guarantee uninterrupted access. We may suspend or discontinue the platform for maintenance, updates, or other reasons without liability.
            </p>
          </section>

          <section className="mb-12">
            <h2>7. Limitation of Liability</h2>
            <p>
              Kerala Explorer Hub is provided &quot;as is&quot; without warranties of any kind. We are not liable for:
            </p>
            <ul>
              <li>Any errors or inaccuracies in destination information</li>
              <li>Travel decisions made based on information on our platform</li>
              <li>Loss or damage resulting from use of our platform</li>
              <li>The availability or quality of third-party services or destinations</li>
            </ul>
          </section>

          <section className="mb-12">
            <h2>8. Termination</h2>
            <p>
              We reserve the right to suspend or terminate your account at any time for violations of these terms, abusive behavior, or any other reason at our sole discretion.
            </p>
            <p>
              Upon termination, your right to use the platform ceases immediately. We may delete your account and associated data as described in our Privacy Policy.
            </p>
          </section>

          <section>
            <h2>9. Contact Information</h2>
            <p>
              If you have questions about these Terms of Service, please contact us through the platform.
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
