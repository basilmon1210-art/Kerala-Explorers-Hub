import type { Metadata } from "next";
import { tileImage } from "@/lib/images";

export const metadata: Metadata = {
  title: "Privacy Policy | Kerala Explorer Hub",
  description: "Learn how Kerala Explorer Hub collects, uses, and protects your personal information.",
};

export default function PrivacyPolicyPage() {
  return (
    <div>
      <section className="relative flex h-64 items-center justify-center overflow-hidden bg-deep-charcoal text-center sm:h-72">
        <div className="absolute inset-0 bg-gradient-to-b from-deep-charcoal via-deep-charcoal/70 to-deep-charcoal/85" />
        <div className="relative px-4">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-kerala-green">
            Home · Privacy
          </p>
          <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
            Privacy Policy
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm text-white/75">
            Your privacy matters to us
          </p>
        </div>
      </section>
      <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <div className="prose prose-lg max-w-none">
          <section className="mb-12">
            <h2>1. Information We Collect</h2>
            <p>
              Kerala Explorer Hub collects the following types of information to provide our tourism discovery platform:
            </p>
            <ul>
              <li>
                <strong>Account Information:</strong> When you create an account, we collect your email address, name, and profile picture if you choose to provide one.
              </li>
              <li>
                <strong>Content You Submit:</strong> Stories, comments, suggestions, and any content you post on the platform.
              </li>
              <li>
                <strong>Activity Data:</strong> Destinations you save, stories you like, and your interaction history.
              </li>
              <li>
                <strong>Technical Data:</strong> IP address, browser type, device information, and usage analytics to improve our service.
              </li>
            </ul>
          </section>

          <section className="mb-12">
            <h2>2. How We Use Your Information</h2>
            <p>We use your information to:</p>
            <ul>
              <li>Provide and improve the Kerala Explorer Hub platform</li>
              <li>Enable account functionality and personalized features</li>
              <li>Display and moderate user-submitted content</li>
              <li>Send you notifications about your account and activity</li>
              <li>Analyze usage patterns to improve our service</li>
              <li>Prevent abuse and ensure platform security</li>
            </ul>
          </section>

          <section className="mb-12">
            <h2>3. Data Storage and Security</h2>
            <p>
              We use Firebase for accounts and site content and Supabase for private messaging. We use the following safeguards.
            </p>
            <ul>
              <li>Row-Level Security (RLS) policies to ensure users can only access their own data</li>
              <li>Encrypted connections for all data transfers</li>
              <li>Regular security updates and monitoring</li>
            </ul>
            <p>
              However, no security measure is completely foolproof. We cannot guarantee absolute security against all threats.
            </p>
          </section>

          <section className="mb-12">
            <h2>4. Your Rights</h2>
            <p>You have the right to:</p>
            <ul>
              <li>Access your personal data</li>
              <li>Correct inaccurate information</li>
              <li>Request deletion of your account and associated data</li>
              <li>Export your data</li>
              <li>Opt out of non-essential communications</li>
            </ul>
            <p>
              To exercise these rights, please contact us using the information below.
            </p>
          </section>

          <section className="mb-12">
            <h2>5. Data Retention</h2>
            <p>
              We retain your data for as long as your account is active. When you delete your account:
            </p>
            <ul>
              <li>Your personal profile information is deleted</li>
              <li>Your user-submitted content (stories, comments) may be retained for the purposes of maintaining the platform&apos;s content history</li>
              <li>Administrative and legal records may be retained as required by law</li>
            </ul>
          </section>

          <section className="mb-12">
            <h2>6. Third-Party Services</h2>
            <p>We use the following third-party services:</p>
            <ul>
              <li>
                <strong>Firebase (Google):</strong> Database, authentication, and storage services
              </li>
              <li>
                <strong>Supabase</strong> stores private conversations and chat attachments. Google Drive hosts contributor photos and GitHub hosts administrator artwork.
              </li>
              <li>
                <strong>Unsplash/Picsum:</strong> For placeholder destination images
              </li>
            </ul>
            <p>
              These services have their own privacy policies. We encourage you to review them.
            </p>
          </section>

          <section className="mb-12">
            <h2>7. Children&apos;s Privacy</h2>
            <p>
              Kerala Explorer Hub is not intended for children under 13. We do not knowingly collect personal information from children under 13. If we become aware that we have collected such information, we will delete it promptly.
            </p>
          </section>

          <section className="mb-12">
            <h2>8. Changes to This Policy</h2>
            <p>
              We may update this privacy policy from time to time. We will notify users of significant changes by posting the new policy on our platform and updating the &quot;Last Updated&quot; date.
            </p>
          </section>

          <section>
            <h2>9. Contact Us</h2>
            <p>
              If you have questions about this privacy policy or your personal data, please contact us through the platform or by email.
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
